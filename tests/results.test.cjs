const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../Code.gs'),'utf8');
const core=vm.createContext({Date});vm.runInContext(source,core);
const sexes=['男子','女子'],divisions=['一般','スポーツ','OP'];
const teams=sexes.flatMap(gender=>divisions.map(division=>({number:sexes.indexOf(gender)*3+divisions.indexOf(division)+1,name:gender+division,gender,division,runners:Array.from({length:5},(_,i)=>({name:gender+division+'走者'+(i+1),gender,division}))})));
const valid=core.validateRoster_(teams);assert.equal(valid.length,6);
assert.throws(()=>core.validateRoster_([...teams,teams[0]]));
assert.throws(()=>core.validateRoster_([{...teams[0],runners:[]}])) ;
assert.throws(()=>core.validateRoster_([{...teams[0],division:'その他'}]));
const start={id:'run',kind:'start',t:1000,roster:teams};
function row(team,leg,t){return {kind:'extra',id:'t'+team+'-'+leg,team,run:'run',t,confirmed:true}}
let log=[{kind:'roster',teams},start];
for(const team of teams)for(let leg=1;leg<=5;leg++)log.push(row(team.number,leg,1000+(10000+team.number*1000)*leg));
let data=core.raceData_(log),results=core.resultsData_(data);
assert.equal(results.teams.length,6);assert.equal(results.individuals.length,30);
for(const t of teams){
 const category=t.gender+'・'+t.division;
 assert.equal(core.rankedResults_(results,category,'team').length,1);
 assert.equal(core.rankedResults_(results,category,'individual').length,5);
}
assert.equal(core.rankedResults_(results,'総合','team').length,6);
assert.equal(core.rankedResults_(results,'総合','individual').length,30);
assert.equal(core.rankedResults_(results,'男子・一般','individual')[4].rank,1,'同じタイムは同順位');
assert.ok(results.individuals.every(r=>r.time===10000+r.teamNumber*1000));
// 通過時刻の訂正は、その走者と次走者の差分へ反映する。
results=core.resultsData_(core.raceData_([...log,{kind:'edit',run:'run',target:'t1-2',patch:{t:24000,confirmed:true}}]));
assert.equal(results.individuals.find(r=>r.teamNumber===1&&r.leg===2).time,12000);
assert.equal(results.individuals.find(r=>r.teamNumber===1&&r.leg===3).time,10000);
// 個人分類はチーム分類から独立できる。
const mixed=JSON.parse(JSON.stringify(teams));mixed[0].runners[0].gender='女子';mixed[0].runners[0].division='OP';
results=core.resultsData_(core.raceData_([{...start,roster:mixed},row(1,1,12000)]));
assert.equal(results.teams.find(t=>t.number===1).category,'男子・一般');
assert.equal(results.individuals[0].category,'女子・OP');
// 最終結果では完走だけにチーム順位。個人は走り終えた走者を掲載。
const partial=[start,row(1,1,12000),row(2,1,13000),row(2,2,25000)];
results=core.resultsData_(core.raceData_(partial));
assert.equal(core.rankedResults_(results,'総合','team')[0].number,2);
assert.equal(core.rankedResults_(results,'総合','team')[0].rank,1);
results=core.resultsData_(core.raceData_([...partial,{kind:'end',run:'run',t:100000}]));
assert.ok(core.rankedResults_(results,'総合','team').every(t=>t.rank===null));
assert.equal(results.individuals.length,3);
// 次年度・次レース用の名簿を変更しても開始時の名簿を維持する。
results=core.resultsData_(core.raceData_([...log,{kind:'roster',teams:mixed.map(t=>({...t,name:'次のレース'}))}]));
assert.equal(results.teams.find(t=>t.number===1).name,'男子一般');
results=core.resultsData_(core.raceData_([...log,{kind:'next'},{kind:'roster',teams:mixed},{id:'run2',kind:'start',t:200000,roster:mixed}]));
assert.equal(results.individuals.length,0);
// 確定は記録の訂正・遅延到着で解除され、メモでは解除されない。
const ended=[...log,{kind:'end',run:'run',t:200000},{kind:'publish',run:'run'}];
assert.equal(core.raceData_(ended).published,true);
assert.equal(core.raceData_([...ended,{kind:'memo',run:'run',text:'保存'}]).published,true);
assert.equal(core.raceData_([...ended,{kind:'edit',run:'run',target:'t1-1',patch:{t:13000}}]).published,false);
// 生記録・メモ・端末IDを公開用結果には含めない。
results=core.resultsData_(core.raceData_([...ended,{kind:'memo',run:'run',text:'秘密のメモ',device:'secret-device'}]));
assert.ok(!JSON.stringify(results).includes('秘密のメモ'));
assert.ok(!JSON.stringify(results).includes('secret-device'));
// 旧端末選択設定があっても全端末を早い順に照合する。
const a={kind:'tap',id:'tap',device:'clock',run:'run',t:12000};
const judges=[{kind:'judge',id:'ja',device:'judge-a',team:1,run:'run',t:12000},{kind:'judge',id:'jb',device:'judge-b',team:2,run:'run',t:12000}];
data=core.raceData_([start,a,...judges,{kind:'settings',run:'run',judgeDevice:'judge-b'},{kind:'settings',run:'run',judgeWindow:5}]);
assert.equal(data.rows[0].team,1);assert.equal(data.windowMs,5000);
// 速報キーは読取専用。書込APIは空バッチでも拒否する。
let stored=[];
const sheet={getLastRow:()=>stored.length+1,getRange:(row,col,count)=>({getValues:()=>stored.slice(row-2,row-2+count).map(r=>[r[1]]),setValues:rows=>stored.push(...rows)})};
const props={getProperty:key=>({book:'book',results:'public',review:'private',control:'control'})[key]};
const server=vm.createContext({Date,SpreadsheetApp:{openById:()=>({getSheetByName:name=>name==='記録ログ'?sheet:{getLastRow:()=>teams.length+1,getRange:(row,col,count)=>({getValues:()=>row===1?[server.registrationHeaders_()]:teams.map(t=>[t.number,t.name,t.gender,t.division,...t.runners.map(r=>r.name),...t.runners.flatMap(()=>['',''])])})}}),flush(){}},PropertiesService:{getScriptProperties:()=>props},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}});
vm.runInContext(source,server);
assert.throws(()=>server.appendEvents('results','public',[]));
const uuid=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
const registration={id:uuid(1),device:'pc',kind:'roster',t:0,teams};
stored.push([registration.id,JSON.stringify(registration)]);
assert.throws(()=>server.appendEvents('review','private',[registration]),'画面からの名簿登録は不可');
server.appendEvents('control','control',[{id:uuid(2),device:'start',kind:'start',t:1000,roster:[]}]);
assert.equal(JSON.parse(stored[1][1]).roster.length,6,'サーバー側の名簿を開始時に固定');
const response=server.readState('results','public',0);
assert.equal(response.results.teams.length,6);assert.equal(response.events,undefined);assert.equal(response.cursor,undefined);
assert.throws(()=>server.appendEvents('review','private',[{id:uuid(3),device:'pc',kind:'publish',run:uuid(2),t:2000}]));
console.log('ランキング: 6分類＋総合・個人30人・同順位・タイム修正・名簿固定・未完走・確定解除・公開APIの閲覧専用 OK');

// 不正な累計タイムをチーム順位へ混ぜない。
const bad=core.resultsData_(core.raceData_([start,row(1,1,1000)]));
assert.equal(bad.teams[0].time,null);
assert.equal(core.rankedResults_(bad,'総合','team')[0].rank,null);
assert.ok(bad.issues.length);
// 端末平均が小数msでも、区間タイムの和は累計と一致する。
const fractional=core.resultsData_(core.raceData_([{...start,t:1000.5},row(1,1,11001.25),row(1,2,22001.75)]));
const rt=fractional.teams.find(t=>t.number===1);
assert.equal(rt.splits.reduce((a,b)=>a+b,0),rt.time);
// 無効な名簿はログを増やさず拒否する。
const before=stored.length;
assert.throws(()=>server.appendEvents('review','private',[{...registration,id:uuid(4),teams:[teams[0],teams[0]]}]));
assert.equal(stored.length,before);
