const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../Code.gs'),'utf8');
const store={book:'book',admin:'admin',review:'review',results:'results',control:'control',lap:'lap'},sheets=new Map();let failProtection=false,protectedCount=0;
class Sheet{
 constructor(name){this.name=name;this.rows=[];this.protections=[];}
 getDataRange(){return {clearDataValidations(){}}}getName(){return this.name}getLastRow(){return this.rows.length}getMaxRows(){return 1000}getMaxColumns(){return 26}
 getRange(r,c,h=1,w=1){
  if(typeof r==='string'){const m=/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(r),col=t=>[...t].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);w=m[3]?col(m[3])-col(m[1])+1:1;h=m[4]?Number(m[4])-Number(m[2])+1:1;c=col(m[1]);r=Number(m[2]);}
  const q={clearDataValidations:()=>{assert.equal(r,1);assert.equal(c,1);assert.equal(h,1000);assert.equal(w,26);return q},getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>this.rows[r+i-1]?.[c+j-1]??'')),setValues:values=>{values.forEach((row,i)=>row.forEach((v,j)=>{this.rows[r+i-1]??=[];this.rows[r+i-1][c+j-1]=typeof v==='string'&&v.startsWith("'")?v.slice(1):v}));return q},setValue:v=>q.setValues([[v]]),setNumberFormat:()=>q,setBackground:()=>q,setFontColor:()=>q};return q;
 }
 clearContents(){this.rows=[];return this}setFrozenRows(){}setColumnWidths(){}
 copyTo(){const sheet=new Sheet('copy');sheet.rows=JSON.parse(JSON.stringify(this.rows));return {setName:name=>{sheet.name=name;sheets.set(name,sheet);return sheet}}}
 getProtections(){return this.protections}
 protect(){if(failProtection)throw Error('保護失敗');protectedCount++;const p={getDescription:()=> '駅伝計時：サイトから管理',setDescription:()=>p,setWarningOnly(){},addEditor(){},removeEditors(){},getEditors:()=>[],canDomainEdit:()=>false};this.protections.push(p);return p;}
}
const book={getId:()=> 'book',getSheetByName:n=>sheets.get(n)||null,insertSheet:n=>{const s=new Sheet(n);sheets.set(n,s);return s},getSheets:()=>[...sheets.values()]};
const log=book.insertSheet('記録ログ');log.rows=[['ID','データ']];
const settings=book.insertSheet('大会設定');settings.rows=[['項目','値'],['チーム数',0]];
const context=vm.createContext({console,Date,PropertiesService:{getScriptProperties:()=>({getProperty:k=>store[k]??null,setProperty:(k,v)=>store[k]=v,deleteProperty:k=>delete store[k]})},SpreadsheetApp:{openById:()=>book,flush(){},ProtectionType:{SHEET:'sheet'}},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},Session:{getEffectiveUser:()=>({getEmail:()=> 'owner@test'})}});
vm.runInContext(source,context);
const config=context.defaultTournament_();
const row=(number=1)=>({number,name:'チーム'+number,names:['一郎','次郎','三郎','四郎','五郎'],gender:'',status:'通常'});
for(const mark of ['●','⚫','⬤','•','∙','*','＊']){
 const r=row();r.names=r.names.map(n=>n+mark);const t=context.normalizeWebTeams_([r],config)[0];assert.equal(t.gender,'女子');assert.equal(t.runners[0].name,'一郎');
}
let mixed=row();mixed.names[0]='一郎●';assert.equal(context.normalizeWebTeams_([mixed],config)[0].gender,'男子');mixed.gender='女子';assert.equal(context.normalizeWebTeams_([mixed],config)[0].gender,'女子');
const foreign=row();foreign.names[0]='アン・リー';assert.equal(context.normalizeWebTeams_([foreign],config)[0].runners[0].name,'アン・リー');assert.equal(context.normalizeWebTeams_([foreign],config)[0].runners[0].gender,'男子');
assert.deepEqual(Array.from(context.normalizeWebTeams_([row(1),row(100),row(200)],config),t=>t.division),['一般','OP','スポーツ']);
assert.throws(()=>context.normalizeWebTeams_([row(300)],config));assert.throws(()=>context.normalizeWebTeams_([row(1),row(1)],config));assert.throws(()=>context.validateTournament_({...config,bands:[{min:1,max:100,division:'一般'},{min:100,max:200,division:'OP'}]}));
assert.throws(()=>context.saveAdministration('review','review',{revision:0,rows:[],config}));
const legacy=book.insertSheet('チーム登録');legacy.rows=[context.registrationHeaders_(),[1,'旧チーム','男子','一般','旧1','旧2','旧3','旧4','旧5',...Array(10).fill('')]];
let saved=context.saveAdministration('admin','admin',{revision:0,rows:[row(1),row(101)],config});assert.ok(sheets.has('旧チーム登録（控え）'));assert.equal(sheets.get('旧チーム登録（控え）').rows[1][1],'旧チーム');assert.equal(saved.revision,1);assert.equal(saved.teamCount,2);assert.ok(protectedCount>=3);
assert.equal(context.readAdministration('admin','admin').rows[0].gender,'');assert.equal(context.readRegistration_().teams[1].division,'OP');assert.equal(sheets.get('チーム登録').rows[0][0],'No.ｶｰﾄﾞ');
assert.throws(()=>context.saveAdministration('admin','admin',{revision:0,rows:[],config}),/更新/);
const next={...config,name:'大会2',bands:[{min:1,max:999,division:'スポーツ'}]};saved=context.saveAdministration('admin','admin',{revision:1,rows:[row(1),row(101)],config:next});assert.equal(context.readRegistration_().teams[1].division,'スポーツ');
const id='00000001-1111-4111-8111-111111111111';log.rows.push([id,JSON.stringify({id,kind:'start',t:1000,roster:saved.teams})],['x',JSON.stringify({id:'x',kind:'extra',t:2000,team:1,run:id})]);
assert.throws(()=>context.saveAdministration('admin','admin',{revision:2,rows:[row(101)],config:next}),/記録がある/);
const dq={...row(1),status:'失格'};context.saveAdministration('admin','admin',{revision:2,rows:[dq,row(101)],config:next});
assert.equal(context.readState('results','results',0).results.teams.find(t=>t.number===1).rankEligible,false);
assert.throws(()=>context.appendEvents('admin','admin',[]));assert.equal(typeof context.getRoleLinks,'undefined');
// 保護に失敗した保存は登録・設定・版番号を元に戻す。
for(const s of sheets.values())s.protections=[];failProtection=true;const before=JSON.stringify(context.readRegistration_().teams);assert.throws(()=>context.saveAdministration('admin','admin',{revision:3,rows:[{...row(1),name:'変更'},row(101)],config}),/保護失敗/);assert.equal(context.registrationRevision_(),3);assert.equal(JSON.stringify(context.readRegistration_().teams),before);
console.log('管理API: 印7種・番号帯・男女/状態・権限・競合・保護・保存ロールバック・記録チーム削除防止 OK');
