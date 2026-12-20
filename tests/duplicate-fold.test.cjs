const assert=require('node:assert/strict'),{createClient}=require('./client-harness.cjs');
(async()=>{
 const records=[{id:'run',kind:'start',t:0,roster:[]},...['a','b','c'].map((device,i)=>({kind:'judge',id:'j'+i,device,team:21,t:20000+i*100,run:'run'})),{id:'tap1',kind:'tap',device:'clock',t:20300,run:'run'},{id:'tap2',kind:'tap',device:'clock',t:20430,run:'run'}];
 const app=createClient({records});await app.flush();assert.equal(app.run('race().rows.length'),1,'同じ端末の2回も指定幅以内ならまとめる');assert.equal(app.run('race().rows[0].t'),20365);
 app.records.push({id:'off',kind:'recordUse',run:'run',target:'tap2',rowId:'tap2',included:false});await app.run('sync()');
 assert.equal(app.run('race().rows.length'),1);assert.equal(app.run('race().rows[0].team'),21);assert.equal(app.run('race().rows[0].taps.length'),2);assert.equal(app.run('race().rows[0].activeTaps.length'),1);assert.equal(app.run('race().rows[0].t'),20300);assert.equal(app.run('race().unplacedJudges.length'),0);
 app.records.push({id:'on',kind:'recordUse',run:'run',target:'tap2',rowId:'tap1',included:true});await app.run('sync()');assert.equal(app.run('race().rows.length'),1,'復帰した記録も同じグループに戻す');assert.equal(app.run('race().rows[0].t'),20365);
 console.log('重複計時: 同端末も指定幅内で統合・除外後は再平均・平均不変・判別再照合・復帰 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
