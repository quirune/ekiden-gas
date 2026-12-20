const assert=require('node:assert/strict'),{createClient}=require('./client-harness.cjs');
(async()=>{
 const start={id:'run',kind:'start',t:1000,roster:[]};
 const judge=(id,device,team,t)=>({id,device,team,t,kind:'judge',run:'run'});
 const records=[start,judge('a','a',6,625188),judge('b','b',6,625204),judge('c','c',6,627950),judge('d','c',6,632830),{id:'off',kind:'recordUse',run:'run',target:'d',included:false}];
 const app=createClient({records});await app.flush();let rows=app.run('unplacedJudgeRows(race())');assert.equal(Object.keys(rows[0].judgeRecords).length,3);assert.equal(app.run('race().rows.length'),0,'判別だけで架空の通過を生成しない');
 const separate=app.run("unplacedJudgeRows({...race(),unplacedJudges:[{id:'1',device:'a',team:32,t:1000},{id:'2',device:'b',team:4,t:1100},{id:'3',device:'b',team:32,t:12000}]})");assert.equal(separate.length,3,'別番号・時間幅外は別行');
 // Excluded duplicate must not consume a match and push a later team's reading away.
 const logs=[start,{kind:'extra',id:'p',team:1,run:'run',t:10000},judge('bad','a',9,9900),judge('good','a',1,10100),{kind:'recordUse',id:'off2',run:'run',target:'bad',included:false}];
 const timed=createClient({records:logs});await timed.flush();assert.equal(timed.run("race().rows[0].judgeRecords.a[0].id"),'good');assert.equal(timed.run("race().excludedRecords.includes('bad')"),true);
 console.log('判別表示: 同番号の端末間統合・別番号/同端末/時間幅の分離・除外後の再照合・架空通過なし OK');
})().catch(e=>{console.error(e);process.exitCode=1});
