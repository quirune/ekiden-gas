const assert=require('node:assert/strict'),{createClient}=require('./client-harness.cjs');
(async()=>{
 const records=[{id:'run',kind:'start',t:0,roster:[]}];
 const raw=(id,device,team,seconds)=>{const e={id,device,team,t:seconds*1000,kind:'judge',run:'run'};records.push(e);return id};
 // Synthetic late/early taps with adjacent runners and duplicate identifications.
 [26.84,37.375,43.78,47.945,53.175,54.262].forEach((seconds,i)=>records.push({id:'p'+i,kind:'tap',device:'clock',t:seconds*1000,run:'run'}));
 raw('a1','a',11,24.188);raw('a2','a',12,38.105);raw('a3','a',13,45.720);raw('a4','a',14,51.672);
 raw('b1','b',11,24.204);raw('b2','b',12,37.493);raw('b3','b',13,47.144);raw('b5','b',15,53.877);
 raw('c1','c',11,26.955);raw('duplicate','c',11,31.834);raw('c2','c',12,36.603);raw('c3','c',13,44.243);raw('c4','c',14,47.720);raw('c5','c',15,51.951);raw('c6','c',16,53.427);
 raw('d1','d',11,36.613);raw('d2','d',12,38.569);raw('d3','d',13,49.101);raw('d5','d',15,53.372);
 for(const target of ['duplicate','a4','b5','d3'])records.push({id:'off-'+target,kind:'recordUse',run:'run',target,included:false});
 const app=createClient({records});await app.flush();
 assert.deepEqual(Array.from(app.run('race().rows'),r=>r.team),[11,12,13,14,15,16]);
 for(const [id,index] of [['a3',2],['b3',2],['d3',2],['a4',3],['b5',4],['duplicate',0]])assert.equal(app.run(`race().rows.findIndex(r=>Object.values(r.judgeRecords).flat().some(e=>e.id===${JSON.stringify(id)}))`),index);
 assert.equal(app.run('race().unplacedJudges.length'),0);assert.equal(app.run('race().rows[0].judgeRecords.c.length'),2,'除外した重複も同じセルに残す');
 assert.equal(app.run("race().rows[0].judgeTime"),24188,'原本の判別時刻を平均時刻で上書きしない');
 assert.equal(app.run('race().rows[2].t'),43780,'判別によって計時を変更しない');
 const orphan=createClient({records:records.filter(e=>e.kind!=='tap')});await orphan.flush();assert.ok(orphan.run("unplacedJudgeRows(race()).find(r=>r.team===11).judgeRecords.c.some(e=>e.id==='duplicate')"),'計時がない場合も除外重複を同じ表示セルへ戻す');
 // A legacy source selection must not disable agreement from other devices.
 app.records.push({id:'choose-source',kind:'settings',run:'run',judgeDevice:'c'});await app.run('sync()');assert.equal(app.run('race().source'),'c');assert.deepEqual(Array.from(app.run('race().rows'),r=>r.team),[11,12,13,14,15,16]);
 for(const judgeDevice of ['a','b','c','d']){app.records.push({id:'source-'+judgeDevice,kind:'settings',run:'run',judgeDevice});await app.run('sync()');assert.deepEqual(Array.from(app.run('race().rows'),r=>r.team),[11,12,13,14,15,16],judgeDevice+'を基準にしても一致');}
 console.log('判別照合: 多端末の時差・隣接走者・除外原本の同セル復帰・原本時刻/計時保持・明示基準端末 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
