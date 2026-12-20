const LOG = '記録ログ';
const REGISTRATION = 'チーム登録';
const SETTINGS = '大会設定';
const MODES = ['control','lap','review','results','admin','stopwatch'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('駅伝計時')
    .addItem('大会を初期設定', 'setupTournament')
    .addItem('チーム登録シートを準備', 'setupRegistrationSheets')
    .addItem('公開URLを設定', 'setPublicUrl')
    .addItem('係別URLを表示', 'showLinks')
    .addToUi();
}

function setupTournament() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  const props = PropertiesService.getScriptProperties();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    if (props.getProperty('book') !== book.getId()) {
      const sheet = book.getSheetByName(LOG) || book.insertSheet(LOG);
      if (sheet.getLastRow() > 1) throw new Error('大会用の空のコピーを使うか、コピー側の記録ログを確認してください。');
      sheet.getRange('A1:B1').setValues([['ID','データ']]);
      sheet.setFrozenRows(1);
      props.deleteProperty('publicUrl');
      props.setProperties({book:book.getId(),...Object.fromEntries(MODES.map(role=>[role,Utilities.getUuid()]))});
    }
    setupRegistrationSheets_(book);
  } finally {
    lock.releaseLock();
  }
  ensureRoleKeys_();
  protectTournamentSheets_();
  SpreadsheetApp.getUi().alert('初期設定完了。「係別URLを表示」から「登録・大会設定」を開いて登録してください。');
}

function setPublicUrl() {
  const ui=SpreadsheetApp.getUi();
  const response=ui.prompt('公開URLを設定','実際に開けたウェブアプリのURLを貼り付けてください。',ui.ButtonSet.OK_CANCEL);
  if(response.getSelectedButton()!==ui.Button.OK)return;
  const url=response.getResponseText().trim().split(/[?#]/)[0];
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)){
    ui.alert('script.google.com の /exec URLを貼り付けてください。');return;
  }
  PropertiesService.getScriptProperties().setProperty('publicUrl',url);
}

function showLinks() {
  ensureRoleKeys_();
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('publicUrl') || ScriptApp.getService().getUrl();
  if (!url || !props.getProperty('book')) {
    SpreadsheetApp.getUi().alert('初期設定とウェブアプリのデプロイを先に行ってください。');
    return;
  }
  const body = MODES.map((role,i)=>{
    const href = url+'?mode='+role+'&key='+props.getProperty(role);
    return '<p><label>'+['開始・終了','計時・判別','集計','速報（閲覧専用）','登録・大会設定','大会時計'][i]+'<br><input readonly style="width:100%" value="'+href+'"></label></p>';
  }).join('');
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(body).setWidth(620),'係別URL');
}

function check_(mode,key) {
  if (!MODES.includes(mode)||!key||PropertiesService.getScriptProperties().getProperty(mode)!==key) throw new Error('係別URLを確認してください。');
}

function doGet(e) {
  ensureRoleKeys_();
  const {mode,key} = e?.parameter??{};
  try {check_(mode,key)} catch (_) {return HtmlService.createHtmlOutput('係別URLから開いてください。')}
  const page = HtmlService.createTemplateFromFile('Index');
  page.boot = JSON.stringify({mode,key});
  page.core = browserCore_();
  const output=page.evaluate().setTitle('駅伝計時').addMetaTag('viewport','width=device-width, initial-scale=1');
  if(mode==='results')output.setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
  return output;
}

function sheet_() {
  return SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('book')).getSheetByName(LOG);
}

function events_(sheet) {
  const n = sheet.getLastRow()-1;
  return n>0?sheet.getRange(2,2,n,1).getValues().map(row=>JSON.parse(row[0])):[];
}

function readState(mode,key,after) {
  check_(mode,key);
  const sheet=sheet_();
  const count=Math.max(0,sheet.getLastRow()-1);
  if(mode==='stopwatch'){
    const records=events_(sheet),raw=records.slice(records.findLastIndex(e=>e.kind==='next')+1),start=raw.find(e=>e.kind==='start');
    return {now:Date.now(),clock:{run:start?.id??null,zero:start?.t??null,stop:raw.find(e=>e.kind==='end'&&(!e.run||e.run===start?.id))?.t??null}};
  }
  if(mode==='admin')return {now:Date.now(),registration:readRegistration_(),cursor:0,events:[]};
  if(mode==='results'){
    // スプシの直接編集はログ件数が変わらないため、毎回名簿を読み直す。
    const registration=readRegistration_();
    const data=raceData_(events_(sheet),'',registration.teams,registration.errors);
    return {now:Date.now(),results:resultsData_(data,registration.config)};
  }
  const from=Math.min(count,Math.max(0,Number(after)||0));
  return {now:Date.now(),registration:readRegistration_(),cursor:count,events:count>from?sheet.getRange(from+2,2,count-from,1).getValues().map(row=>JSON.parse(row[0])):[]};
}

function appendEvents(mode,key,items) {
  check_(mode,key);
  if(['results','admin','stopwatch'].includes(mode))throw new Error('このページから計時ログは変更できません。');
  if (!Array.isArray(items)||items.length>100) throw new Error('記録形式が不正です。');
  const allowed = {control:['start','end','next'],lap:['tap','judge','undo','restore','amend','profile'],review:['edit','recordUse','settings','publish']};
  const lock=LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet=sheet_(), old=events_(sheet);
    const ids=new Set(old.map(e=>e.id)), rows=[];
    const byId=new Map(old.map(e=>[e.id,e]));
    let start=null, ended=false;
    for(const e of old){
      if(e.kind==='start'){start=e.id;ended=false}
      if(e.kind==='end'&&start)ended=true;
      if(e.kind==='next'){start=null;ended=false}
    }
    for(const e of items) {
      if(!e||typeof e!=='object'||!/^[a-f0-9-]{36}$/.test(e.id)||!allowed[mode].includes(e.kind)||!Number.isFinite(e.t)||
         typeof e.device!=='string'||e.device.length>40||(e.team!=null&&(!Number.isInteger(e.team)||e.team<1||e.team>999))) throw new Error('記録形式が不正です。');
      if(e.kind==='profile'&&(typeof e.nickname!=='string'||e.nickname.length>20))throw new Error('ハンドルネームは20文字以内です。');
      if(ids.has(e.id))continue;
      if(e.kind==='recordUse'){
        const target=byId.get(e.target);
        if(!target||!['tap','judge'].includes(target.kind)||typeof e.included!=='boolean'||typeof e.run!=='string'||(target.run&&target.run!==e.run))throw new Error('対象の計時・判別記録を選んでください。');
        if(e.rowId!=null){const row=byId.get(e.rowId);if(!row||!['tap','extra'].includes(row.kind)||(row.run&&row.run!==e.run))throw new Error('対応する通過行を確認してください。')}
      }
      if(e.kind==='settings'&&(typeof e.run!=='string'||(e.judgeWindow===undefined&&e.judgeDevice===undefined&&e.tapWindowMs===undefined)||
         (e.judgeWindow!==undefined&&(!Number.isFinite(e.judgeWindow)||e.judgeWindow<=0))||
         (e.judgeDevice!==undefined&&(typeof e.judgeDevice!=='string'||e.judgeDevice.length>40))||
         (e.tapWindowMs!==undefined&&(!Number.isSafeInteger(e.tapWindowMs)||e.tapWindowMs<1))||
         e.deviceRole!==undefined||e.targetDevice!==undefined||e.included!==undefined))throw new Error('許容差は0より大きい秒数で指定してください。除外は対象の記録ごとに行います。');
      if(e.kind==='publish'){
        if(!ended||e.run!==start)throw new Error('終了したレースで最終結果を確定してください。');
        const registration=readRegistration_();
        if(registration.errors.length)throw new Error(registration.errors[0]);
        const result=resultsData_(raceData_([...old,...rows.map(r=>JSON.parse(r[1]))],'',registration.teams));
        e.roster=registration.teams;
        if(!result.teams.length||result.issues.length)throw new Error('要確認の記録を修正してから最終結果を確定してください。');
      }
      if(e.kind==='edit'){
        const patch=e.patch;
        if(patch?.excluded===true)throw new Error('行ではなく端末の集計チェックで除外してください。');
        const target=byId.get(e.target);
        if(!target||!['tap','extra'].includes(target.kind)||(e.run&&target.run&&target.run!==e.run))throw new Error('集計行を選んでください。原本は記録した端末で修正してください。');
        if(typeof e.target!=='string'||!patch||typeof patch!=='object'||Array.isArray(patch)||
           Object.keys(patch).some(k=>!['team','t','confirmed','gap','excluded','judgeId','teamOverride','status','memo'].includes(k))||
           ('status' in patch&&!['暫定','確認','確定'].includes(patch.status))||
           ('memo' in patch&&(typeof patch.memo!=='string'||patch.memo.length>500))||
           ('team' in patch&&patch.team!==null&&(!Number.isInteger(patch.team)||patch.team<1||patch.team>999))||
           ('judgeId' in patch&&patch.judgeId!==null&&typeof patch.judgeId!=='string')||
           ('t' in patch&&patch.t!==null&&!Number.isFinite(patch.t))||
           ['confirmed','gap','excluded','teamOverride'].some(k=>k in patch&&typeof patch[k]!=='boolean'))throw new Error('修正内容が不正です。');
      }
      if(e.kind==='start'&&start||e.kind==='end'&&(!start||ended||e.run&&e.run!==start)||e.kind==='next'&&(!ended||e.run!==start))continue;
      if(['undo','restore','amend'].includes(e.kind)){
        const target=byId.get(e.target);
        if(!target||target.device!==e.device||(target.kind!=='judge'&&(!['undo','restore'].includes(e.kind)||target.kind!=='tap'))||(e.run&&target.run&&e.run!==target.run))throw new Error('修正する記録を確認してください。');
      }
      let startRoster;
      if(e.kind==='start'){
        const registration=readRegistration_();
        if(registration.errors.length||!registration.teams.length)throw new Error(registration.errors[0]||'登録画面に参加チームを入力してください。');
        startRoster=registration.teams;start=e.id;ended=false;
      }
      if(e.kind==='end')ended=true;
      if(e.kind==='next'){start=null;ended=false}
      const saved={...e,receivedAt:Date.now(),...(e.kind==='start'?{roster:startRoster}: {})};
      ids.add(e.id);byId.set(e.id,saved);rows.push([e.id,JSON.stringify(saved)]);
    }
    if(rows.length)sheet.getRange(sheet.getLastRow()+1,1,rows.length,2).setValues(rows);
    SpreadsheetApp.flush();
  } finally {lock.releaseLock()}
}

// 計時端末・集計画面・速報で同じ規則を使用する。
function matchJudges_(rows,judges,windowMs,respectTeam=false){
 const n=rows.length,m=judges.length,skip=windowMs/2;
 const cost=(i,j)=>respectTeam&&rows[i].team!=null&&judges[j].team!=null&&rows[i].team!==judges[j].team?Infinity:Math.abs(rows[i].t-judges[j].t)<=windowMs?Math.abs(rows[i].t-judges[j].t):Infinity;
 const forward=Array.from({length:n+1},()=>new Float64Array(m+1).fill(Infinity));
 forward[0][0]=0;
 for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
  if(i<n)forward[i+1][j]=Math.min(forward[i+1][j],forward[i][j]+skip);
  if(j<m)forward[i][j+1]=Math.min(forward[i][j+1],forward[i][j]+skip);
  if(i<n&&j<m)forward[i+1][j+1]=Math.min(forward[i+1][j+1],forward[i][j]+cost(i,j));
 }
 const back=Array.from({length:n+1},()=>new Float64Array(m+1).fill(Infinity));
 back[n][m]=0;
 for(let i=n;i>=0;i--)for(let j=m;j>=0;j--){
  if(i<n)back[i][j]=Math.min(back[i][j],skip+back[i+1][j]);
  if(j<m)back[i][j]=Math.min(back[i][j],skip+back[i][j+1]);
  if(i<n&&j<m)back[i][j]=Math.min(back[i][j],cost(i,j)+back[i+1][j+1]);
 }
 const matches=new Map(),limit=forward[n][m]+500;
 for(let i=0;i<n;i++){
  const options=[];
  for(let j=0;j<m;j++)if(forward[i][j]+cost(i,j)+back[i+1][j+1]<=limit)options.push(judges[j]);
  const canSkip=Array.from({length:m+1},(_,j)=>forward[i][j]+skip+back[i+1][j]).some(c=>c<=limit);
  matches.set(rows[i].id,{judge:options.length===1&&!canSkip?options[0]:null,ambiguous:options.length>0&&(options.length>1||canSkip)});
 }
 return matches;
}
function raceData_(full,judgeDevice="",sheetRoster=null,registrationErrors=[]){
 const boundary=full.findLastIndex(e=>e.kind==='next');
 const raw=full.slice(boundary+1);
 const start=raw.find(e=>e.kind==='start'), zero=start?.t, run=start?.id;
 const stop=raw.find(e=>e.kind==='end'&&(!e.run||e.run===run))?.t;
 const valid=e=>Number.isFinite(zero)&&(!e.run||e.run===run)&&e.t>=zero&&(!stop||e.t<=stop);
 const removed=new Set();
 for(const e of raw){if(e.kind==='undo')removed.add(e.target);if(e.kind==='restore')removed.delete(e.target)}
 const amendments=new Map(raw.filter(e=>e.kind==='amend').map(e=>[e.target,e.team]));
 const historyAll=raw.filter(e=>['tap','judge'].includes(e.kind)&&Number.isFinite(zero)&&(!e.run||e.run===run)).map(e=>({...e,...(amendments.has(e.id)?{team:amendments.get(e.id)}:{}),cancelled:removed.has(e.id),outsideRace:!valid(e)}));
 const historical=raw.filter(e=>['tap','judge'].includes(e.kind)&&valid(e)&&!removed.has(e.id));
 const settingsEvents=raw.filter(e=>e.kind==='settings'&&e.run===run);
 const settings=settingsEvents.reduce((value,e)=>({...value,...e}),{});
 const arrival=new Map(raw.map((e,i)=>[e.id,i]));
 const excludedRecords=new Set(),recordRows=new Map();
 for(let i=0;i<raw.length;i++){
  const e=raw[i];
  // 旧端末単位設定は、その設定時点までに記録済みの分だけ引き継ぐ。
  if(e.kind==='settings'&&e.run===run&&['tap','judge'].includes(e.deviceRole)&&e.targetDevice){
   for(const record of historical.filter(r=>r.kind===e.deviceRole&&r.device===e.targetDevice&&arrival.get(r.id)<i)){if(e.included)excludedRecords.delete(record.id);else excludedRecords.add(record.id)}
  }
  if(e.kind==='recordUse'&&e.run===run){if(e.included)excludedRecords.delete(e.target);else excludedRecords.add(e.target);if(e.rowId)recordRows.set(e.target,e.rowId)}
 }
 const tapWindowMs=settings.tapWindowMs??3000;
 const allTaps=historical.filter(e=>e.kind==='tap').sort((a,b)=>a.t-b.t);
 const taps=allTaps;
 const judgeDevices=[...new Set(historical.filter(e=>e.kind==='judge').map(e=>e.device))];
 const availableJudges=judgeDevices.filter(d=>historical.some(e=>e.kind==='judge'&&e.device===d&&!excludedRecords.has(e.id)));
 const edits=new Map();
 for(const e of raw.filter(e=>e.kind==='edit'&&(!e.run||e.run===run)))edits.set(e.target,{...edits.get(e.target),...e.patch});
 const explicitTeam=id=>edits.get(id)?.team??null;
 const chosenDevice=settings.judgeDevice??judgeDevice;
 const source=availableJudges.includes(chosenDevice)?chosenDevice:availableJudges[0];
 const judges=historical.filter(e=>e.kind==='judge'&&e.device===source&&!excludedRecords.has(e.id)).map(e=>amendments.has(e.id)?{...e,team:amendments.get(e.id)}:e).sort((a,b)=>a.t-b.t);
 const groups=[];
 for(const t of taps){
  let group=groups.find(g=>t.t-g.taps[0].t<=tapWindowMs&&!g.taps.some(x=>x.device===t.device)&&!g.taps.some(x=>explicitTeam(x.id)!=null&&explicitTeam(t.id)!=null&&explicitTeam(x.id)!==explicitTeam(t.id)));
  if(!group){
   group={id:t.id,taps:[]};groups.push(group);
  }
  group.taps.push(t);
 }
 // グループと原本の位置は維持し、この1件の採否だけを平均に反映する。
 for(const g of groups){
  g.activeTaps=g.taps.filter(t=>!excludedRecords.has(t.id));
  g.originalTime=g.taps.reduce((n,e)=>n+e.t,0)/g.taps.length;
  g.t=g.activeTaps.length?g.activeTaps.reduce((n,e)=>n+e.t,0)/g.activeTaps.length:g.originalTime;
 }
 for(const g of groups){
  g.id=g.taps.reduce((first,tap)=>arrival.get(tap.id)<arrival.get(first.id)?tap:first).id;
  const ids=new Set(g.taps.map(t=>t.id));
  const patch=raw.filter(e=>e.kind==='edit'&&(!e.run||e.run===run)&&ids.has(e.target)).reduce((value,e)=>({...value,...e.patch}),{});
  edits.set(g.id,patch);
 }
 // 除外・取消された判別記録への古い手動対応は、現在の有効端末で照合し直す。
 const judgeIds=new Set(judges.map(e=>e.id));
 for(const [id,patch] of edits){if(patch.judgeId&&patch.judgeId!=='auto'&&!judgeIds.has(patch.judgeId))edits.set(id,{...patch,judgeId:'auto'})}
 let candidates=groups.map(g=>({...g}));
 for(const e of raw.filter(e=>e.kind==='extra'&&valid(e)))candidates.push({...e,taps:[]});
 for(const g of candidates){const t=edits.get(g.id)?.t;if(Number.isFinite(t))g.t=t;g.inactive=g.kind!=='extra'&&!g.activeTaps.length&&!Number.isFinite(t)}
 // A fully excluded duplicate is kept inside a nearby active row for restore,
 // not as an empty competing passage. Never merge two active taps from one device.
 for(const g of candidates.filter(g=>g.inactive&&g.taps.length&&!Object.keys(edits.get(g.id)??{}).length)){
  const nearby=candidates.filter(r=>!r.inactive&&!edits.get(r.id)?.excluded&&Math.abs(r.t-g.t)<=tapWindowMs).sort((a,b)=>Math.abs(a.t-g.t)-Math.abs(b.t-g.t));
  if(nearby.length&&(nearby.length===1||Math.abs(nearby[0].t-g.t)<Math.abs(nearby[1].t-g.t))){nearby[0].taps.push(...g.taps);g.foldedDuplicate=true;}
 }
 candidates=candidates.filter(g=>!g.foldedDuplicate);
 candidates.sort((a,b)=>a.t-b.t);
 const windowMs=(settings?.judgeWindow??10)*1000;
 // Corroborate identification records before matching passages. Primary-device
 // records seed the groups; a second tap from that same device stays separate.
 const allJudges=historical.filter(e=>e.kind==='judge'&&!excludedRecords.has(e.id)).map(e=>amendments.has(e.id)?{...e,team:amendments.get(e.id)}:e);
 const clusters=judges.map(j=>({records:[j]}));
 const centre=g=>{const times=g.records.map(r=>r.t).sort((a,b)=>a-b),n=times.length;return (times[Math.floor((n-1)/2)]+times[Math.floor(n/2)])/2};
 for(const entry of allJudges.filter(e=>e.device!==source).sort((a,b)=>a.t-b.t)){
  if(entry.team==null)continue;
  const choices=clusters.filter(g=>g.records[0].team===entry.team&&!g.records.some(r=>r.device===entry.device)&&Math.max(entry.t,...g.records.map(r=>r.t))-Math.min(entry.t,...g.records.map(r=>r.t))<=windowMs*2&&g.records.some(r=>Math.abs(r.t-entry.t)<=windowMs)).sort((a,b)=>Math.abs(centre(a)-entry.t)-Math.abs(centre(b)-entry.t));
  if(choices.length===1||(choices.length>1&&Math.abs(centre(choices[0])-entry.t)<Math.abs(centre(choices[1])-entry.t)))choices[0].records.push(entry);
  else clusters.push({records:[entry]});
 }
 // Bridge a late primary reading only after other devices corroborate it.
 for(let i=0;i<clusters.length;i++)for(let j=i+1;j<clusters.length;j++){
  const a=clusters[i].records,b=clusters[j].records;
  if(a[0].team==null||a[0].team!==b[0].team||a.some(x=>b.some(y=>x.device===y.device)))continue;
  const times=[...a,...b].map(e=>e.t);
  if(Math.max(...times)-Math.min(...times)<=windowMs*2&&a.some(x=>b.some(y=>Math.abs(x.t-y.t)<=windowMs))){a.push(...b);clusters.splice(j,1);j=i;}
 }
 const useConsensus=!chosenDevice||clusters.some(g=>g.records.length>1);
 const matchingJudges=useConsensus?clusters.map(g=>({...g.records[0],t:centre(g),records:g.records})).sort((a,b)=>a.t-b.t):judges;
 const reserved=new Set(candidates.map(g=>edits.get(g.id)?.judgeId).filter(id=>id&&id!=='auto'));
 const eligible=candidates.filter(g=>{const p=edits.get(g.id)||{};return !g.inactive&&!p.gap&&!p.excluded&&(p.judgeId===undefined||p.judgeId==='auto')});
 const automatic=matchJudges_(eligible,matchingJudges.filter(j=>!reserved.has(j.id)),windowMs);
 const used=new Set();
 const rows=candidates.map(g=>{
  const patch=edits.get(g.id)||{};
  const match=automatic.get(g.id);
  const j=g.inactive||patch.gap||patch.excluded?null:patch.judgeId===null?null:
   patch.judgeId&&patch.judgeId!=='auto'?judges.find(j=>j.id===patch.judgeId):match?.judge;
  if(j)for(const entry of j.records??[j])used.add(entry.id);
  const originalJudge=j?.records?.[0]??j;
  const {team:override,t:ignoredTime,...rest}=patch;
  const team=patch.teamOverride!==false&&override!==undefined?override:g.kind==='extra'?g.team:j?.team??null;
  const status=patch.status??((patch.confirmed??g.confirmed)?'確定':'暫定');
  return {...g,...rest,manualTime:Number.isFinite(patch.t),status,confirmed:status==='確定',memo:patch.memo??'',judgeTime:originalJudge?.t??null,judgeId:originalJudge?.id??null,matchedJudgeIds:(j?.records??(j?[j]:[])).map(e=>e.id),judgeChoice:patch.judgeId??(patch.judgeId===null?'none':'auto'),ambiguous:!!match?.ambiguous,team};
 });
 rows.sort((a,b)=>a.t-b.t);
 const profiles=Object.fromEntries(full.filter(e=>e.kind==='profile').map(e=>[e.device,e.nickname]));
 // 基準端末のその1件が使えない場合だけ、他の有効端末の一致する番号で補う。
 const fallbackMatches=(useConsensus?[]:judgeDevices).filter(d=>d!==source).map(device=>matchJudges_(rows.filter(r=>!r.inactive&&!r.excluded),historical.filter(e=>e.kind==='judge'&&e.device===device&&!excludedRecords.has(e.id)).map(e=>amendments.has(e.id)?{...e,team:amendments.get(e.id)}:e).sort((a,b)=>a.t-b.t),windowMs));
 for(const row of rows){
  const patch=edits.get(row.id)??{};
  if(row.judgeId||row.inactive||row.excluded||row.gap||(patch.teamOverride!==false&&patch.team!==undefined))continue;
  const alternatives=fallbackMatches.map(matches=>matches.get(row.id)?.judge).filter(e=>e&&e.team!=null);
  const teams=new Set(alternatives.map(e=>e.team));
  if(teams.size===1){const record=alternatives[0];row.team=record.team;row.judgeId=record.id;row.judgeTime=record.t;row.ambiguous=false}
  else if(teams.size>1)row.ambiguous=true;
 }
 const displayedJudges=new Set();
 for(const row of rows){row.judgeRecords={};row.judges={}}
 for(const device of judgeDevices){
  const entries=historical.filter(e=>e.kind==='judge'&&e.device===device).map(e=>amendments.has(e.id)?{...e,team:amendments.get(e.id)}:e).sort((a,b)=>a.t-b.t);
  const activeMatches=matchJudges_(rows.filter(r=>!r.inactive&&!r.excluded&&!r.gap),entries.filter(e=>!excludedRecords.has(e.id)),windowMs,true);
  for(const entry of entries){
   const pinned=recordRows.get(entry.id);
   const sameTeam=entry.team==null?[]:rows.filter(r=>!r.inactive&&!r.excluded&&!r.gap&&r.team===entry.team&&Math.abs(r.t-entry.t)<=windowMs);
   const uniqueTeam=sameTeam.length===1?sameTeam[0]:null;
   const row=excludedRecords.has(entry.id)?uniqueTeam??rows.find(r=>pinned&&(r.id===pinned||r.taps.some(t=>t.id===pinned))):rows.find(r=>r.matchedJudgeIds?.includes(entry.id))??rows.find(r=>r.judgeId===entry.id)??uniqueTeam??rows.find(r=>activeMatches.get(r.id)?.judge?.id===entry.id);
   if(!row)continue;
   if(!row.judgeRecords[device])row.judgeRecords[device]=[];
   row.judgeRecords[device].push(entry);row.judges[device]=row.judges[device]??entry;displayedJudges.add(entry.id);
  }
 }
 const unplacedJudges=historical.filter(e=>e.kind==='judge'&&!displayedJudges.has(e.id)).map(e=>amendments.has(e.id)?{...e,team:amendments.get(e.id)}:e);
 const timingNotices=rows.some(r=>r.inactive)?['有効な計時がない行は集計対象外です。']:[];
 const latestPublish=raw.findLastIndex(e=>e.kind==='publish'&&e.run===run);
 const lastChange=raw.findLastIndex(e=>['tap','judge','undo','restore','amend','edit','extra','settings','recordUse'].includes(e.kind)&&(e.kind!=='edit'||Object.keys(e.patch??{}).some(k=>k!=='memo'))&&(!e.run||e.run===run));
 const registered=full.filter(e=>e.kind==='roster').at(-1)?.teams??[];
 const roster=sheetRoster??start?.roster??registered;
 const publishedRoster=raw[latestPublish]?.roster??start?.roster??registered;
 const published=!!stop&&latestPublish>=0&&latestPublish>lastChange&&!registrationErrors.length&&JSON.stringify(publishedRoster)===JSON.stringify(roster);
 return {zero,stop,run,rows,judges,windowMs,published,roster,registrationErrors,profiles,tapWindowMs,excludedRecords:[...excludedRecords],unplacedJudges,timingIssues:[],timingNotices,historyAll,memos:raw.filter(e=>e.kind==='memo'&&e.run===run),judgeDevices,source,history:historical.map(e=>amendments.has(e.id)?{...e,team:amendments.get(e.id)}:e),devices:[...new Set(allTaps.map(t=>t.device))],unmatched:judges.filter(j=>!used.has(j.id))};
}

function validateRoster_(teams) {
  if(!Array.isArray(teams)||teams.length>80||JSON.stringify(teams).length>44000)throw new Error('名簿は80チーム以内で登録してください。');
  const numbers=new Set();
  const text=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
  const category=value=>['男子','女子'].includes(value.gender)&&['一般','スポーツ','OP'].includes(value.division);
  return teams.map(team=>{
    if(!team||!Number.isInteger(team.number)||team.number<1||team.number>999||numbers.has(team.number)||!text(team.name,80)||!category(team)||!Array.isArray(team.runners)||team.runners.length!==5)throw new Error('番号の重複・チーム名・分類・5人の走者を確認してください。');
    numbers.add(team.number);
    const runners=team.runners.map(r=>{
      if(!r||!text(r.name,80)||!category(r))throw new Error('各走者の氏名・性別・区分を確認してください。');
      return {name:r.name.trim(),gender:r.gender,division:r.division};
    });
    if(team.status!=null&&!['通常','棄権','失格','未出走'].includes(team.status))throw new Error('出場状態を確認してください。');
    return {number:team.number,name:team.name.trim(),gender:team.gender,division:team.division,runners,...(team.genderMode?{genderMode:team.genderMode}:{}),...(team.status?{status:team.status}:{})};
  });
}

function resultsData_(data,config=null) {
  config=config??{name:"学内駅伝",date:"",opRanked:true};
  const category=t=>t.gender&&t.division?t.gender+'・'+t.division:'未登録';
  const registered=new Map((data.roster??[]).map(t=>[t.number,t]));
  const passes=new Map();
  let unknown=0,invalid=0;
  for(const row of data.rows){
    if(row.excluded||row.inactive)continue;
    if(!row.team){unknown++;continue}
    const list=passes.get(row.team)??[];list.push(row);passes.set(row.team,list);
  }
  const numbers=new Set([...registered.keys(),...passes.keys()]);
  const individuals=[],teams=[],issues=[...(data.registrationErrors??[]),...(data.timingIssues??[])];
  if(unknown)issues.push('番号未割当 '+unknown+'件');
  for(const number of numbers){
    const team=registered.get(number),list=passes.get(number)??[];
    const runners=team?.runners??[],entryStatus=team?.status??'通常';
    if(!team&&list.length)issues.push('未登録チーム '+number);
    if(list.length>5)issues.push('通過が6件以上：'+number);
    let previous=data.zero,chainConfirmed=true;
    const splits=[];
    for(let leg=0;leg<Math.min(5,list.length);leg++){
      const row=list[leg],elapsed=Math.round(row.t-data.zero)-Math.round(previous-data.zero),runner=runners[leg];
      const valid=Number.isFinite(elapsed)&&elapsed>0&&row.t>=data.zero&&previous>=data.zero&&(!data.stop||row.t<=data.stop);
      if(!valid)invalid++;
      chainConfirmed=chainConfirmed&&!!row.confirmed;
      splits.push(valid?elapsed:null);
      individuals.push({teamNumber:number,teamName:team?.name??'未登録',leg:leg+1,name:runner?.name??'未登録',gender:runner?.gender??'',division:runner?.division??'',category:category(runner??{}),time:valid?elapsed:null,status:entryStatus,rankEligible:!['失格','未出走'].includes(entryStatus)&&(config.opRanked!==false||runner?.division!=='OP'),confirmed:leg===0?!!row.confirmed:!!row.confirmed&&!!list[leg-1].confirmed});
      previous=row.t;
    }
    const count=Math.min(5,list.length);
    const validTeam=splits.every(Number.isFinite);
    const total=count&&validTeam?Math.round(list[count-1].t-data.zero):null;
    teams.push({status:entryStatus,rankEligible:entryStatus==='通常'&&(config.opRanked!==false||team?.division!=='OP'),number,name:team?.name??'未登録',gender:team?.gender??'',division:team?.division??'',category:category(team??{}),count,time:total,splits,confirmed:count>0&&chainConfirmed,runners:runners.map(r=>r.name),runnerGenders:runners.map(r=>r.gender),complete:count===5&&validTeam});
  }
  if(invalid)issues.push('時刻の要確認 '+invalid+'件');
  if(data.unmatched.length)issues.push('未対応の番号 '+data.unmatched.length+'件');
  return {run:data.run??null,zero:data.zero??null,stop:data.stop??null,published:!!data.published,tournament:{name:config.name||'学内駅伝',date:config.date||'',opRanked:config.opRanked!==false,distance:config.distance||''},teams,individuals,issues};
}

function rankedResults_(results,category,kind) {
  const rows=(kind==='individual'?results.individuals:results.teams).filter(r=>!category||category==='総合'||(typeof category==='object'?(!category.gender||r.gender===category.gender)&&(!category.division||r.division===category.division):r.category===category)).map(r=>({...r}));
  const eligible=row=>row.rankEligible!==false&&(kind==='individual'?Number.isFinite(row.time)&&row.time>0:row.count>0&&Number.isFinite(row.time)&&row.time>0&&(!results.stop||row.complete));
  rows.sort((a,b)=>Number(eligible(b))-Number(eligible(a))||(kind==='individual'?(a.time??Infinity)-(b.time??Infinity):b.count-a.count||(a.time??Infinity)-(b.time??Infinity))||((a.number??a.teamNumber)-(b.number??b.teamNumber)));
  let previous=null,rank=0,position=0;
  return rows.map(row=>{
    const ok=eligible(row),key=kind==='individual'?row.time:row.count+':'+row.time;
    if(ok){position++;if(key!==previous){rank=position;previous=key}}
    return {...row,rank:ok?rank:null};
  });
}

function browserCore_() {
  return [matchJudges_,raceData_,resultsData_,rankedResults_].map(fn=>fn.toString()).join('\n');
}

function ensureRoleKeys_() {
  const props=PropertiesService.getScriptProperties();
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{for(const mode of MODES)if(!props.getProperty(mode))props.setProperty(mode,Utilities.getUuid())}
  finally{lock.releaseLock()}
}

function getResultsUrl(mode,key) {
  check_(mode,key);
  if(mode!=='review')throw new Error('集計ページから取得してください。');
  ensureRoleKeys_();
  const props=PropertiesService.getScriptProperties(),url=props.getProperty('publicUrl')||ScriptApp.getService().getUrl();
  return url?url+'?mode=results&key='+encodeURIComponent(props.getProperty('results')):'';
}

function registrationHeaders_() {
  return ['番号','チーム名','性別','区分','1走氏名','2走氏名','3走氏名','4走氏名','5走氏名',...Array.from({length:5},(_,i)=>[(i+1)+'走性別（任意）',(i+1)+'走区分（任意）']).flat()];
}

function setupRegistrationSheets() {
  const book=SpreadsheetApp.getActiveSpreadsheet();
  if(PropertiesService.getScriptProperties().getProperty('book')!==book.getId())throw new Error('「大会を初期設定」を先に実行してください。');
  const lock=LockService.getScriptLock();lock.waitLock(10000);
  try{setupRegistrationSheets_(book)}finally{lock.releaseLock()}
  SpreadsheetApp.getUi().alert('「登録・大会設定」のURLから入力してください。「大会設定」のチーム数と判別ボタンは自動でそろいます。');
}

function setupRegistrationSheets_(book) {
  let sheet=book.getSheetByName(REGISTRATION);
  if(!sheet){
    sheet=book.insertSheet(REGISTRATION);
    const headers=registrationHeaders_();
    sheet.getRange(1,1,1,headers.length).setValues([headers]).setBackground('#1c3177').setFontColor('white');
    sheet.setFrozenRows(1);sheet.setColumnWidth(1,65);sheet.setColumnWidth(2,180);sheet.setColumnWidths(3,17,120);
    const rows=Math.max(1,sheet.getMaxRows()-1);
    const gender=SpreadsheetApp.newDataValidation().requireValueInList(['男子','女子'],true).setAllowInvalid(false).build();
    const division=SpreadsheetApp.newDataValidation().requireValueInList(['一般','スポーツ','OP'],true).setAllowInvalid(false).build();
    for(const col of [3,10,12,14,16,18])sheet.getRange(2,col,rows,1).setDataValidation(gender);
    for(const col of [4,11,13,15,17,19])sheet.getRange(2,col,rows,1).setDataValidation(division);
    sheet.getRange('J1:S1').setNote('空欄ならチームの性別・区分を引き継ぎます。個人だけ異なる場合に指定してください。');
    sheet.getRange('A1').setNote('1チーム1行。番号は1〜999で重複不可。空行は数えません。');
    // 旧画面で登録済みの名簿は、新しいシートの作成時だけ引き継ぐ。
    const log=book.getSheetByName(LOG);
    const legacy=log?events_(log).filter(e=>e.kind==='roster').at(-1)?.teams??[]:[];
    if(legacy.length){
      const teams=validateRoster_(legacy);
      sheet.getRange(2,1,teams.length,19).setValues(teams.map(t=>[t.number,t.name,t.gender,t.division,...t.runners.map(r=>r.name),...t.runners.flatMap(r=>[r.gender===t.gender?'':r.gender,r.division===t.division?'':r.division])]));
    }
  }
  let settings=book.getSheetByName(SETTINGS);
  if(!settings){
    settings=book.insertSheet(SETTINGS);
    settings.getRange('A1:B1').setValues([['項目','値']]).setBackground('#1c3177').setFontColor('white');
    settings.getRange('A2').setValue('チーム数（自動）');
    settings.getRange('B2').setFormula('=COUNTIF(\''+REGISTRATION+'\'!A2:A,"<>")').setNote('チーム登録の番号の入力行数です。チームの追加・削除で自動更新します。');
    settings.setFrozenRows(1);settings.setColumnWidth(1,200);settings.setColumnWidth(2,140);
  }
}

function readRegistration_() {
  const book=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('book'));
  const sheet=book.getSheetByName(REGISTRATION);
  if(!sheet)return {teams:[],teamCount:0,errors:['スプシで「駅伝計時 → チーム登録シートを準備」を実行してください。'],configured:false};
  try{
    if(sheet.getRange(1,1).getValues()[0][0]==='No.ｶｰﾄﾞ')return readWebRegistration_(book,sheet);
    const headers=registrationHeaders_();
    const actual=sheet.getRange(1,1,1,19).getValues()[0];
    if(headers.some((text,i)=>actual[i]!==text))throw new Error('チーム登録シートの見出し・列の順番を確認してください。');
    const n=Math.max(0,sheet.getLastRow()-1);
    if(n>1000)throw new Error('チーム登録シートの入力範囲は1001行目までにしてください。');
    const rows=n?sheet.getRange(2,1,n,19).getValues():[];
    const teams=[];
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(row.every(value=>String(value??'').trim()===''))continue;
      const text=index=>String(row[index]??'').trim();
      const team={number:Number(text(0)),name:text(1),gender:text(2),division:text(3),runners:Array.from({length:5},(_,leg)=>({name:text(4+leg),gender:text(9+leg*2)||text(2),division:text(10+leg*2)||text(3)}))};
      try{validateRoster_([team])}catch(error){throw new Error('チーム登録 '+(i+2)+'行目：'+error.message)}
      teams.push(team);
    }
    const valid=validateRoster_(teams);
    try{const text=JSON.stringify(valid);if(typeof CacheService!=='undefined'&&text.length<30000)CacheService.getScriptCache().put('registration-last-valid:'+book.getId(),text,21600)}catch(_){}
    return {teams:valid,teamCount:valid.length,errors:[],configured:true,config:tournamentConfig_(),revision:registrationRevision_()};
  }catch(error){
    let previous=[];
    try{const text=typeof CacheService!=='undefined'?CacheService.getScriptCache().get('registration-last-valid:'+book.getId()):null;if(text)previous=validateRoster_(JSON.parse(text))}catch(_){}
    return {teams:previous,teamCount:previous.length,errors:[error.message],configured:true,config:tournamentConfig_(),revision:registrationRevision_()};
  }
}

function defaultTournament_(){return {name:'学内駅伝',date:'',opRanked:true,distance:'',bands:[{min:1,max:99,division:'一般'},{min:100,max:199,division:'OP'},{min:200,max:299,division:'スポーツ'}]};}
function tournamentConfig_(){
 const text=PropertiesService.getScriptProperties().getProperty('tournamentConfig');
 return text?validateTournament_(JSON.parse(text)):defaultTournament_();
}
function registrationRevision_(){return Number(PropertiesService.getScriptProperties().getProperty('registrationRevision')||0);}
function validateTournament_(value){
 if(!value||typeof value.name!=='string'||!value.name.trim()||value.name.length>100||typeof value.date!=='string'||(value.date!==''&&(!/^\d{4}-\d{2}-\d{2}$/.test(value.date)||!Number.isFinite(Date.parse(value.date))||new Date(value.date).toISOString().slice(0,10)!==value.date))||typeof value.opRanked!=='boolean'||!Array.isArray(value.bands)||!value.bands.length||value.bands.length>20)throw new Error('大会名・開催日・番号帯を確認してください。');
 const bands=value.bands.map(b=>{
  if(!b||!Number.isInteger(b.min)||!Number.isInteger(b.max)||b.min<1||b.max>999||b.min>b.max||!['一般','OP','スポーツ'].includes(b.division))throw new Error('番号帯は1〜999、区分は一般・OP・スポーツで指定してください。');
  return {min:b.min,max:b.max,division:b.division};
 }).sort((a,b)=>a.min-b.min);
 for(let i=1;i<bands.length;i++)if(bands[i].min<=bands[i-1].max)throw new Error('番号帯が重なっています。');
 if(value.distance!=null&&(typeof value.distance!=='string'||value.distance.length>30))throw new Error('距離は30文字以内で入力してください。');
 return {name:value.name.trim(),date:value.date,opRanked:value.opRanked,distance:value.distance||'',bands};
}
function webHeaders_(){return ['No.ｶｰﾄﾞ','チーム名','1区','2区','3区','4区','5区','チーム性別','出場状態'];}
function normalizeWebTeams_(rows,config){
 if(!Array.isArray(rows)||rows.length>80)throw new Error('80チーム以内で登録してください。');
 const teams=rows.map((row,i)=>{
  if(!row||!Array.isArray(row.names)||row.names.length!==5)throw new Error((i+1)+'行目：5人の走者を入力してください。');
  const number=Number(row.number),band=config.bands.find(b=>b.min<=number&&number<=b.max);
  if(!band)throw new Error((i+1)+'行目：番号 '+number+' に対応する区分を設定してください。');
  const runners=row.names.map(name=>{
   if(typeof name!=='string')throw new Error((i+1)+'行目：氏名を確認してください。');
   return {name:name.replace(/[●⚫⬤•∙⦁⏺◉*＊][\ufe0e\ufe0f]?/g,'').trim(),gender:/[●⚫⬤•∙⦁⏺◉*＊]/.test(name)?'女子':'男子',division:band.division};
  });
  const gender=row.gender|| (runners.every(r=>r.gender==='女子')?'女子':'男子');
  return {number,name:row.name,gender,division:band.division,runners,genderMode:row.gender?'fixed':'auto',status:row.status||'通常'};
 });
 return validateRoster_(teams);
}
function webRows_(teams){return teams.map(t=>({number:t.number,name:t.name,names:t.runners.map(r=>r.name+(r.gender==='女子'?'*':'')),gender:t.genderMode==='auto'?'':t.gender,status:t.status||'通常'}));}
function readWebRegistration_(book,sheet){
 const count=Math.max(0,sheet.getLastRow()-1);
 if(count>1000)throw new Error('名簿の入力行数を確認してください。');
 const rows=count?sheet.getRange(2,1,count,9).getValues():[];
 const config=tournamentConfig_();
 const teams=normalizeWebTeams_(rows.filter(r=>r.some(v=>String(v??'').trim()!=='')).map(r=>({number:r[0],name:r[1],names:r.slice(2,7),gender:r[7],status:r[8]})),config);
 return {teams,teamCount:teams.length,config,revision:registrationRevision_(),errors:[],configured:true};
}
function readAdministration(mode,key){
 check_(mode,key);if(mode!=='admin')throw new Error('登録・大会設定のURLから操作してください。');
 const data=readRegistration_();
 return {...data,rows:webRows_(data.teams),config:data.config??tournamentConfig_(),revision:registrationRevision_()};
}
function saveAdministration(mode,key,payload){
 check_(mode,key);if(mode!=='admin')throw new Error('登録・大会設定のURLから操作してください。');
 const config=validateTournament_(payload?.config),teams=normalizeWebTeams_(payload?.rows,config);
 const props=PropertiesService.getScriptProperties(),lock=LockService.getScriptLock();lock.waitLock(10000);
 try{
  if(payload.revision!==registrationRevision_())throw new Error('別の画面で登録が更新されました。再読み込みして確認してください。');
  const book=SpreadsheetApp.openById(props.getProperty('book'));
  let sheet=book.getSheetByName(REGISTRATION);
  const current=readRegistration_();
  const race=raceData_(events_(book.getSheetByName(LOG)),'',current.teams);
  const used=new Set(race.rows.map(r=>r.team).filter(Boolean));
  if(current.teams.some(t=>used.has(t.number)&&!teams.some(n=>n.number===t.number)))throw new Error('記録があるチームの番号変更・削除はできません。棄権・失格・未出走は状態で指定してください。');
  const oldRows=sheet?sheet.getRange(1,1,Math.max(1,sheet.getLastRow()),Math.max(19,9)).getValues():null;
  const oldSettingsSheet=book.getSheetByName(SETTINGS),oldSettings=oldSettingsSheet?oldSettingsSheet.getRange('A3:B5').getValues():null;
  const oldConfig=props.getProperty('tournamentConfig'),oldRevision=registrationRevision_();
  // 現行形式を上書きする前に、旧名簿全体を一度だけ退避する。
  if(sheet&&sheet.getRange(1,1).getValues()[0][0]!=='No.ｶｰﾄﾞ'&&!book.getSheetByName('旧チーム登録（控え）'))sheet.copyTo(book).setName('旧チーム登録（控え）');
  if(!sheet)sheet=book.insertSheet(REGISTRATION);
  const values=[webHeaders_(),...teams.map(t=>[t.number,t.name,...t.runners.map(r=>r.name+(r.gender==='女子'?'*':'')),t.genderMode==='auto'?'':t.gender,t.status])];
  try{
   // 氏名・チーム名を数式として評価させない。
   sheet.getRange(1,1,sheet.getMaxRows(),sheet.getMaxColumns()).clearDataValidations();sheet.clearContents();sheet.getRange(1,1,values.length,9).setNumberFormat('@').setValues(values.map(row=>row.map(v=>typeof v==='string'&&/^[=+\-@]/.test(v)?"'"+v:v)));
   sheet.setFrozenRows(1);sheet.getRange(1,1,1,9).setBackground('#1c3177').setFontColor('white');sheet.setColumnWidths(1,9,130);
   props.setProperty('tournamentConfig',JSON.stringify(config));props.setProperty('registrationRevision',String(oldRevision+1));
   let settings=book.getSheetByName(SETTINGS);if(!settings)settings=book.insertSheet(SETTINGS);
   settings.getRange('A3:B5').setValues([['大会名',config.name],['開催日',config.date],['設定JSON',JSON.stringify(config)]]);
   protectTournamentSheets_();SpreadsheetApp.flush();
  }catch(error){
   sheet.clearContents();if(oldRows)sheet.getRange(1,1,oldRows.length,oldRows[0].length).setValues(oldRows);
   if(oldSettings&&oldSettingsSheet)oldSettingsSheet.getRange('A3:B5').setValues(oldSettings);
   if(oldConfig)props.setProperty('tournamentConfig',oldConfig);else props.deleteProperty('tournamentConfig');props.setProperty('registrationRevision',String(oldRevision));
   throw error;
  }
  return {teams,teamCount:teams.length,rows:webRows_(teams),config,revision:oldRevision+1,errors:[],configured:true};
 }finally{lock.releaseLock()}
}
function protectTournamentSheets_(){
 const book=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('book'));
 for(const sheet of book.getSheets()){
  const existing=sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET).find(p=>p.getDescription()==='駅伝計時：サイトから管理');
  const protection=existing||sheet.protect().setDescription('駅伝計時：サイトから管理');
  protection.setWarningOnly(false);
  const me=Session.getEffectiveUser();protection.addEditor(me);protection.removeEditors(protection.getEditors().filter(u=>u.getEmail()!==me.getEmail()));
  if(protection.canDomainEdit())protection.setDomainEdit(false);
 }
}
