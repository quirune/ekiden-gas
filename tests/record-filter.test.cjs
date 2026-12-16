const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {createClient}=require('./client-harness.cjs');
const source=fs.readFileSync(path.join(__dirname,'../Code.gs'),'utf8');const ctx=vm.createContext({Date});vm.runInContext(source,ctx);
const start={kind:'start',id:'run',t:1000};
const tap=(id,device,t)=>({kind:'tap',id,device,t,run:'run'});
const judge=(id,device,team,t)=>({kind:'judge',id,device,team,t,run:'run'});
const use=(target,included,rowId)=>({kind:'recordUse',run:'run',target,included,...(rowId?{rowId}:{})});
const records=[start,tap('a1','a',10000),tap('b1','b',10200),tap('a2','a',30000),tap('b2','b',30200),judge('j1','j',1,10100),judge('j2','j',2,30100)];
let data=ctx.raceData_([...records,use('a1',false,'a1')]);
assert.equal(data.rows[0].t,10200);assert.equal(data.rows[1].t,30100);assert.equal(data.rows[0].id,'a1');assert.equal(data.history.length,6);assert.equal(data.rows[0].taps.length,2);
assert.deepEqual(Array.from(data.excludedRecords),['a1']);
data=ctx.raceData_([...records,use('a1',false,'a1'),tap('a3','a',50000)]);assert.equal(data.rows[2].activeTaps.length,1,'同じ端末の次の記録は除外しない');
data=ctx.raceData_([...records,use('a1',false,'a1'),use('a1',true,'a1')]);assert.equal(data.rows[0].t,10100);
// 一行の全計時を外しても原本と復帰操作用の行を残し、順位には使わない。
data=ctx.raceData_([...records,use('a1',false,'a1'),use('b1',false,'a1')]);assert.equal(data.rows[0].inactive,true);assert.equal(data.rows.length,2);assert.equal(ctx.resultsData_(data).teams.find(t=>t.number===1),undefined);
data=ctx.raceData_([...records,use('a1',false,'a1'),use('b1',false,'a1'),{kind:'edit',target:'a1',run:'run',patch:{t:10500,team:1,teamOverride:true}}]);assert.equal(data.rows[0].inactive,false);assert.equal(data.rows[0].t,10500);
// 判別もその1件だけ除外し、元のセルに残す。
data=ctx.raceData_([...records,use('j1',false,'a1')]);assert.equal(data.rows[0].team,null);assert.equal(data.rows[1].team,2);assert.equal(data.rows[0].judgeRecords.j[0].id,'j1');
data=ctx.raceData_([...records,use('j1',false,'a1'),use('j1',true,'a1')]);assert.equal(data.rows[0].team,1);
// 基準端末の1件だけを外した場合、別端末の一致する記録で補える。
const multiple=[...records,judge('b-j1','j-b',1,10100),judge('b-j2','j-b',2,30100)];
data=ctx.raceData_([...multiple,use('j1',false,'a1')]);assert.equal(data.rows[0].team,1);assert.equal(data.rows[0].judgeId,'b-j1');assert.equal(data.rows[1].team,2);
data=ctx.raceData_([...multiple,use('j1',false,'a1'),use('b-j1',false,'a1')]);assert.equal(data.rows[0].team,null);
// 対応しない判別も独立表示用に返し、そこから除外・復帰できる。
data=ctx.raceData_([...records,judge('far','j',9,70000),use('far',false)]);assert.ok(data.unplacedJudges.some(j=>j.id==='far'));
// 初期値3秒。3秒を超える幅も指定可能。
const offset=[start,tap('a','a',10000),tap('b','b',14000)];assert.equal(ctx.raceData_(offset).rows.length,2);
data=ctx.raceData_([...offset,{kind:'settings',run:'run',tapWindowMs:5000}]);assert.equal(data.rows.length,1);assert.equal(data.rows[0].t,12000);
data=ctx.raceData_([...records,{kind:'settings',run:'run',tapWindowMs:100}]);assert.equal(data.rows.length,4);
assert.equal(ctx.raceData_(records).tapWindowMs,3000);
// 同一端末の2回をまとめず、既に別チームに訂正した通過もまとめない。
data=ctx.raceData_([start,tap('a','a',10000),tap('a2','a',11000),tap('b','b',12000),tap('b2','b',13000)]);assert.equal(data.rows.length,2);
// 記録の除外・復帰で最終確定を解除。
assert.equal(ctx.raceData_([...records,{kind:'end',run:'run',t:80000},{kind:'publish',run:'run'},use('a1',false,'a1')]).published,false);
(async()=>{
 const app=createClient({records:[...records]});await app.flush();const n=app.elements;
 const header=n.get('timeline').children[0].children[0];assert.equal(header.children[5].children.length,0,'見出しの端末全体チェックは撤去');
 const input=n.get('timeline').children[1].children[0].children[5].children[0].children[0];assert.equal(input.dataset.record,'a1');input.checked=false;input.onchange();await app.flush();
 assert.equal(app.run('race().rows[0].t'),10200);assert.equal(app.run('race().rows[1].t'),30100);
 const restore=n.get('timeline').children[1].children[0].children[5].children[0].children[0];assert.equal(restore.checked,false);restore.checked=true;restore.onchange();await app.flush();assert.equal(app.run('race().rows[0].t'),10100);
 n.get('tapWindow').value='5';n.get('timingTolerance').onsubmit({preventDefault(){}});await app.flush();assert.equal(app.run('race().tapWindowMs'),5000);
 // 手入力値を空欄にすると有効な記録の平均へ戻せる。
 app.run("commitCell('a1','t','11.500')");await app.flush();assert.equal(app.run('race().rows[0].manualTime'),true);
 app.run("commitCell('a1','t','')");await app.flush();assert.equal(app.run('race().rows[0].t'),10100);assert.equal(app.run('race().rows[0].manualTime'),false);
 const orphan=createClient({records:[...records,judge('far','j',9,70000)]});await orphan.flush();orphan.elements.get('timelineToggle').open=false;orphan.elements.get('timelineToggle').ontoggle();assert.ok(orphan.elements.get('timeline').children[1].children.some(row=>row.dataset.id==='judgeOnly:far'));
 console.log('1件ごとの採否: 平均再計算・同端末の他記録を保持・復帰・判別セル保持・孤立記録・手入力解除・3秒超の調節 OK');
 const uuid=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
 const seeded=[{...start,id:uuid(1)},tap(uuid(2),'a',10000),judge(uuid(3),'j',1,10000)].map(e=>({...e,run:uuid(1)}));
 const stored=seeded.map(e=>[e.id,JSON.stringify(e)]),sheet={getLastRow:()=>stored.length+1,getRange:(r,c,n)=>({getValues:()=>stored.slice(r-2,r-2+n).map(v=>[v[1]]),setValues:rows=>stored.push(...rows)})};
 const server=vm.createContext({Date,SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},PropertiesService:{getScriptProperties:()=>({getProperty:k=>({review:'secret',lap:'lap',book:'book'})[k]})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}});vm.runInContext(source,server);
 const e={id:uuid(4),kind:'recordUse',device:'pc',run:uuid(1),target:uuid(2),rowId:uuid(2),included:false,t:11000};server.appendEvents('review','secret',[e]);server.appendEvents('review','secret',[e]);assert.equal(stored.length,4);assert.equal(JSON.parse(stored[1][1]).t,10000);
 server.appendEvents('review','secret',[{...e,id:uuid(5),target:uuid(3)}]);
 server.appendEvents('review','secret',[{id:uuid(6),kind:'settings',device:'pc',run:uuid(1),t:11000,tapWindowMs:5000}]);
 assert.throws(()=>server.appendEvents('review','secret',[{...e,id:uuid(7),included:'false'}]));assert.throws(()=>server.appendEvents('lap','lap',[{...e,id:uuid(8)}]));
 assert.throws(()=>server.appendEvents('review','secret',[{...e,id:uuid(9),target:uuid(999)}]));
 assert.throws(()=>server.appendEvents('review','secret',[{id:uuid(10),kind:'settings',device:'pc',run:uuid(1),t:11000,tapWindowMs:0}]));
 console.log('記録採否API: 原本不変・再送重複なし・型/対象/権限の検査・許容差5秒の保存 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
