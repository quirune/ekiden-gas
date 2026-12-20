const assert=require('node:assert/strict'),{createClient}=require('./client-harness.cjs');
(async()=>{
 const records=[{id:'r',kind:'start',t:0,roster:[]},{kind:'tap',id:'a',device:'timer-a',run:'r',t:30000},{kind:'tap',id:'b',device:'timer-b',run:'r',t:30200},{kind:'judge',id:'j',device:'judge',run:'r',team:11,t:30100},{kind:'tap',id:'excluded-tap',device:'timer-a',run:'r',t:42000},{kind:'judge',id:'excluded-unknown',device:'judge',run:'r',team:null,t:45000},{kind:'tap',id:'later',device:'timer-a',run:'r',t:120000},{kind:'recordUse',id:'off-tap',run:'r',target:'excluded-tap',included:false},{kind:'recordUse',id:'off-unknown',run:'r',target:'excluded-unknown',included:false}];
 const app=createClient({records});await app.flush();
 assert.equal(app.run('race().rows.length'),3,'内部の原本行は消さない');
 assert.equal(app.run('displayPassageRows(race()).length'),2,'除外だけの2行を上へ収納');
 assert.equal(app.run("displayPassageRows(race())[0].taps.some(e=>e.id==='excluded-tap')"),true);
 assert.equal(app.run("displayPassageRows(race())[0].judgeRecords.judge.some(e=>e.id==='excluded-unknown')"),true);
 assert.equal(app.run('race().rows[0].t'),30100,'表示の収納で平均を変えない');assert.equal(app.run('race().rows[0].taps.length'),2,'表示の配列で原本側を変更しない');
 assert.equal(app.elements.get('timeline').children[1].children.length,2);
 app.records.push({id:'back',kind:'recordUse',run:'r',target:'excluded-tap',included:true});await app.run('sync()');assert.equal(app.run('displayPassageRows(race()).length'),3,'復帰すれば有効な行を再表示');
 // A leading excluded record has no previous row; keep it accessible.
 assert.equal(app.run("displayPassageRows({...race(),rows:[],unplacedJudges:[{id:'x',device:'j',team:null,t:1}],excludedRecords:['x']}).length"),1);
 console.log('除外表示: 時間幅外の計時/不明判別も直前行へ収納・平均/原本不変・復帰・先頭行保持 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
