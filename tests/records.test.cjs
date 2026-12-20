const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=readFileSync(require('node:path').join(__dirname,'../Index.html'),'utf8');
const code=html.slice(html.indexOf('function race('),html.indexOf('function table('));
function race(events){
 const context={archive:null,all:()=>events,judgeDevice:'',registration:{teams:null}};
 vm.createContext(context);
 vm.runInContext(readFileSync(require('node:path').join(__dirname,'../Code.gs'),'utf8'),context);
 return vm.runInContext(code+';race()',context);
}
const start={id:'run',kind:'start',t:1000};
const tap=(id,device,t)=>({id,device,t,kind:'tap',run:'run'});
const judge=(id,team,t)=>({id,team,t,device:'judge',kind:'judge',run:'run'});
let result=race([start,tap('a1','a',2000),tap('a2','a',2100),tap('b1','b',2200),tap('b2','b',2300)]);
assert.deepEqual(Array.from(result.rows,r=>Array.from(r.taps,t=>t.id)),[['a1','b1'],['a2','b2']]);
assert.deepEqual(Array.from(result.rows,r=>r.t),[2100,2200]);
result=race([start,tap('a1','a',2000),tap('b1','b',5001)]);
assert.equal(result.rows.length,2);
const entries=[start,{kind:'settings',run:'run',tapWindowMs:500},tap('a1','a',2000),tap('a2','a',4000),judge('j1',1,2100),judge('j2',2,3100),judge('j3',3,4100),{kind:'extra',id:'extra',t:3000,team:2,run:'run'}];
result=race(entries);
assert.deepEqual(Array.from(result.rows,r=>r.team),[1,2,3]);
assert.equal(result.unmatched.length,0);
result=race([...entries,{kind:'amend',target:'j3',team:7},{kind:'undo',target:'j1'}]);
assert.equal(result.history.find(e=>e.id==='j3').t,4100);
assert.equal(result.history.find(e=>e.id==='j3').team,7);
assert.ok(!result.history.some(e=>e.id==='j1'));
result=race([...entries,{kind:'end',t:5000,run:'run'},{kind:'next'},{kind:'start',id:'run2',t:6000},tap('late','a',4500)]);
assert.equal(result.run,'run2');
assert.equal(result.rows.length,0);
// Apps Script側の再送を、同じIDで繰り返しても原本は1件。
let stored=[];
const sheet={getLastRow:()=>stored.length+1,getRange:(row,col,count)=>({getValues:()=>stored.slice(row-2,row-2+count).map(r=>[r[1]]),setValues:rows=>stored.push(...rows)})};
const server={SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:key=>key==='lap'?'secret':'book'})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}};
vm.createContext(server);
vm.runInContext(readFileSync(require('node:path').join(__dirname,'../Code.gs'),'utf8'),server);
const event={...tap('11111111-1111-4111-8111-111111111111','a',2000)};
server.appendEvents('lap','secret',[event]);
server.appendEvents('lap','secret',[event]);
assert.equal(stored.length,1);
console.log('通過の組合せ・3秒境界・映像追加・番号修正と取消・次レース・重複再送: OK');
// 番号修正でも入力時刻を保持し、メモは順位用の行に混ぜない。
result=race([start,tap('a1','a',2000),judge('j1',1,1700),{kind:'amend',target:'j1',team:9},{id:'memo',kind:'memo',run:'run',t:6000,text:'9番を動画確認'}]);
assert.equal(result.rows[0].judgeTime,1700);
assert.equal(result.rows[0].team,9);
assert.equal(result.memos.length,1);
assert.equal(result.rows.length,1);
server.PropertiesService.getScriptProperties=()=>({getProperty:key=>key==='review'?'secret':'book'});
const memo={id:'22222222-2222-4222-8222-222222222222',kind:'memo',device:'pc',run:'run',t:3000,text:'確認',receivedAt:1};
assert.throws(()=>server.appendEvents('review','secret',[memo]));
console.log('番号入力時刻の保持・旧メモの保存互換・メモ送信API停止: OK');
// 途中の番号を押し漏らしても、離れた後続の番号は自分の通過へ対応する。
const missing=[start,tap('p1','a',20000),tap('p2','a',40000),tap('p3','a',60000),judge('n1',1,18000),judge('n3',3,62000)];
result=race(missing);
assert.deepEqual(Array.from(result.rows,r=>r.team),[1,null,3]);
// 一斉通過でも設定幅で分かれた計時へ早い順に割り当てる。
const close=[start,{kind:'settings',run:'run',tapWindowMs:50},tap('p1','a',20000),tap('p2','a',20100),tap('p3','a',60000),judge('n1',1,20050),judge('n3',3,60000)];
result=race(close);
assert.deepEqual(Array.from(result.rows,r=>r.team),[1,null,3]);
assert.ok(result.rows.every(r=>!r.ambiguous));
assert.equal(result.unmatched.length,0);
// 選択して手動対応すると、その番号を他の行では使わない。
result=race([...close,{kind:'edit',target:'p2',patch:{judgeId:'n1',teamOverride:false}}]);
assert.deepEqual(Array.from(result.rows,r=>r.team),[null,1,3]);
// 時間幅外の番号は原本を残し、未対応として扱う。
result=race([start,tap('p','a',20000),judge('far',9,40000)]);
assert.equal(result.rows[0].team,null);
assert.equal(result.unmatched.length,1);
result=race([start,tap('p','a',20000),judge('far',9,40000),{kind:'settings',run:'run',judgeWindow:30}]);
assert.equal(result.rows[0].team,9);
// 映像時刻の修正と手動の番号確定を優先する。
result=race([...missing,{kind:'edit',target:'p2',patch:{t:41000,team:7,confirmed:true}}]);
assert.equal(result.rows[1].team,7);
assert.equal(result.rows[1].t,41000);
assert.equal(result.rows[1].confirmed,true);
console.log('押し漏れ・早い順照合・後続の復帰・手動対応・時間幅・映像修正: OK');
