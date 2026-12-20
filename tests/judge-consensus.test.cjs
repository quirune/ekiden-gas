const assert=require('node:assert/strict'),{createClient}=require('./client-harness.cjs');
(async()=>{
 const records=[{id:'run',kind:'start',t:0,roster:[]},{id:'settings',kind:'settings',run:'run',tapWindowMs:300,judgeGroupWindow:1,judgeWindow:0.1},
 {id:'t1',kind:'tap',device:'timer',t:10000,run:'run'},{id:'t2',kind:'tap',device:'timer-b',t:10200,run:'run'},
 {id:'j1',kind:'judge',device:'judge',team:31,t:9800,run:'run'},{id:'j2',kind:'judge',device:'judge-b',team:31,t:10400,run:'run'}];
 const app=createClient({records});await app.flush();
 assert.equal(app.run('race().rows.length'),1);assert.equal(app.run('race().rows[0].t'),10100);assert.equal(app.run('race().rows[0].judgeTime'),10100,'判別平均を照合に使う');assert.equal(app.run('race().rows[0].team'),31,'原本同士の差ではなく平均同士の差を使う');assert.equal(app.run('Object.values(race().rows[0].judgeRecords).flat().length'),2);assert.equal(app.run('race().unplacedJudges.length'),0);
 app.records.push({id:'off',kind:'recordUse',run:'run',target:'j2',included:false});await app.run('sync()');assert.equal(app.run('race().judges[0].t'),9800);assert.equal(app.run('race().rows[0].team'),null,'除外後の平均が許容差外なら未対応');
 app.records.push({id:'wider',kind:'settings',run:'run',judgeWindow:1});await app.run('sync()');assert.equal(app.run('race().rows[0].team'),31);
 const matches=app.run("matchJudges_([{id:'first',t:10000},{id:'second',t:11000}],[{id:'one',t:10600},{id:'two',t:10900}],1000)");assert.equal(matches.get('first').judge.id,'one','近い方に飛ばさず早い順');assert.equal(matches.get('second').judge.id,'two');
 const skipped=app.run("matchJudges_([{id:'first',t:10000},{id:'second',t:30000}],[{id:'old',t:1000},{id:'one',t:10500},{id:'late',t:50000}],1000)");assert.equal(skipped.get('first').judge.id,'one');assert.equal(skipped.get('second').judge,null);
 const groups=app.run("raceData_([{id:'r',kind:'start',t:0},{kind:'judge',id:'a',device:'same',team:11,t:10000},{kind:'judge',id:'b',device:'second',team:11,t:20000},{kind:'judge',id:'c',device:'third',team:11,t:20001}])");assert.equal(groups.judges.length,2);assert.equal(groups.judges[0].records.length,2,'境界以内を含む');assert.equal(groups.judges[1].records.length,1,'指定幅を超える同番号は次の候補');
 const regroup=app.run("raceData_([{id:'r',kind:'start',t:0},{id:'x',kind:'tap',device:'same',t:10000},{id:'y',kind:'tap',device:'same',t:12000},{id:'z',kind:'tap',device:'second',t:14000},{kind:'recordUse',target:'x',included:false,run:'r'}])");assert.equal(regroup.rows.length,1);assert.equal(regroup.rows[0].t,13000,'除外された先頭は有効記録のグループ分割に使わない');
 const repeated=app.run("raceData_([{kind:'start',id:'r',t:0},{kind:'judge',id:'j-a',device:'same',team:7,t:10000},{kind:'judge',id:'j-b',device:'same',team:7,t:10100}])");assert.equal(repeated.judges.length,2,'判別も同端末の有効2件を分ける');
 console.log('指定秒グループ: 別端末を統合・両平均の許容差・除外再平均・早い順照合・遠い記録のスキップ・境界 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
