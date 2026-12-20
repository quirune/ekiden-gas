const assert=require('node:assert/strict'),{createClient}=require('./client-harness.cjs');
(async()=>{
 const records=[{id:'run',kind:'start',t:0,roster:[]},...['a','b','c'].map((device,i)=>({kind:'judge',id:'j'+i,device,team:21,t:20000+i*100,run:'run'})),{id:'tap1',kind:'tap',device:'clock',t:20300,run:'run'},{id:'tap2',kind:'tap',device:'clock',t:20430,run:'run'}];
 const app=createClient({records});await app.flush();assert.equal(app.run('race().rows.length'),2,'同じ端末の有効2件は別グループ');
 app.records.push({id:'off',kind:'recordUse',run:'run',target:'tap2',rowId:'tap2',included:false});await app.run('sync()');
 assert.equal(app.run('race().rows.length'),1);assert.equal(app.run('race().rows[0].team'),21);assert.equal(app.run('race().rows[0].taps.length'),2);assert.equal(app.run('race().rows[0].activeTaps.length'),1);assert.equal(app.run('race().rows[0].t'),20300);assert.equal(app.run('race().unplacedJudges.length'),0);
 app.records.push({id:'on',kind:'recordUse',run:'run',target:'tap2',rowId:'tap1',included:true});await app.run('sync()');assert.equal(app.run('race().rows.length'),2,'復帰した同端末の記録は別グループ');
 console.log('重複計時: 1端末1有効記録・除外後は同セル・平均不変・判別再照合・復帰後は別行 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
