const assert=require('node:assert/strict'),{createClient}=require('./client-harness.cjs');
(async()=>{
 const team={number:1,name:'サンプル',gender:'男子',division:'一般',runners:Array.from({length:5},(_,i)=>({name:'走者'+i,gender:'男子',division:'一般'}))};
 const records=[{id:'r',kind:'start',t:1000,roster:[team]},{id:'p1',kind:'extra',team:1,run:'r',t:11000,confirmed:true}];
 const app=createClient({mode:'results',records,storageBlocked:true});await app.flush();assert.equal(app.run('liveResults.teams[0].count'),1,'保存領域が使えない埋込でも速報を表示');
 app.run('lastResultUpdate=123456');app.setReadFailures(1);await app.run('sync()');assert.equal(app.run('lastResultUpdate'),123456);assert.equal(app.run('liveResults.teams[0].count'),1);assert.ok(app.elements.get('resultsUpdate').textContent.includes('更新に失敗'));
 app.records.push({id:'p2',kind:'extra',team:1,run:'r',t:22000,confirmed:true});await app.run('sync()');assert.equal(app.run('liveResults.teams[0].count'),2);assert.ok(!app.elements.get('resultsUpdate').textContent.includes('失敗'));assert.ok(app.run('lastResultUpdate')>123456);
 const firstFailure=createClient({mode:'results',storageBlocked:true,readFailures:1});await firstFailure.flush();assert.ok(firstFailure.elements.get('resultsUpdate').textContent.includes('更新に失敗'));await firstFailure.run('sync()');assert.equal(firstFailure.run('ready'),true);
 console.log('速報更新: 保存制限下の起動・通信失敗表示・最終成功時刻維持・再取得復帰・初回失敗後の復帰 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
