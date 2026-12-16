const assert=require('node:assert/strict');const {createClient}=require('./client-harness.cjs');
(async()=>{
 const app=createClient({mode:'admin'});await app.flush();const n=app.elements;
 assert.equal(n.get('saveAdmin').disabled,false);assert.equal(n.get('divisionBands').value,'1\t99\t一般\n100\t199\tOP\n200\t299\tスポーツ');
 n.get('rosterPaste').value='No.ｶｰﾄﾞ\tチーム名\t1区\t2区\t3区\t4区\t5区\n101\t女子チーム\t一*\t二●\t三⚫️\t四⬤\t五＊';n.get('applyPaste').onclick();assert.equal(app.run('adminDraft.length'),1);assert.equal(app.run('adminDirty'),true);
 await n.get('saveAdmin').onclick();assert.equal(app.registration.teams[0].division,'OP');assert.equal(app.registration.teams[0].gender,'女子');assert.equal(app.registration.teams[0].runners[2].name,'三');assert.equal(app.run('adminDirty'),false);
 assert.equal(n.has('home'),false);assert.equal(n.has('roleLinks'),false);
 // 成績表は現在の分類を使い、氏名・個人記録・累計を含む。
 const team=app.registration.teams[0],records=[{kind:'start',id:'run',t:1000,roster:[team]},...Array.from({length:5},(_,i)=>({kind:'extra',id:'p'+i,team:101,run:'run',t:11000+i*10000,confirmed:true}))];
 const review=createClient({records});await review.flush();assert.equal(review.run('preparePrint()'),true);
 const print=review.elements.get('printArea');assert.ok(print.children.length>=2);const sheet=print.children[0];assert.equal(sheet.children[0].children.length,13);assert.equal(sheet.children[2].children.length,3);assert.equal(sheet.children[2].children[1].children[1].textContent,'0:10.000');
 assert.equal(review.run("resultCategory='男子・一般';preparePrint()"),true);assert.equal(print.children[0].children.length,2);
 console.log('登録UI: 7列貼付・黒丸/星・保存・メインにリンクなし・分類別成績表 OK');
})().catch(e=>{console.error(e);process.exitCode=1});
