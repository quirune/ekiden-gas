const assert=require('node:assert/strict');const {createClient}=require('./client-harness.cjs');
const teams=['男子','女子'].flatMap((gender,g)=>['一般','OP','スポーツ'].map((division,d)=>({number:g*3+d+1,name:gender+division,gender,division,runners:Array.from({length:5},(_,i)=>({name:gender+i,gender,division}))})));
const records=[{id:'run',kind:'start',t:1000,roster:teams},...teams.map(t=>({id:'p'+t.number,kind:'extra',team:t.number,run:'run',t:10000+t.number*1000,confirmed:true}))];
(async()=>{for(const mode of ['review','results']){
 const app=createClient({mode,records});await app.flush();const n=app.elements,count=()=>n.get('rankTable').children[1].children.length;
 assert.equal(count(),6);n.get('rankGender').value='男子';n.get('rankGender').onchange();assert.equal(count(),3);assert.equal(n.get('rankTitle').textContent,'男子・全区分 チーム');
 n.get('rankCategories').value='一般';n.get('rankCategories').onchange();assert.equal(count(),1);n.get('rankGender').value='';n.get('rankGender').onchange();assert.equal(count(),2);
 n.get('individualRanks').onclick();assert.equal(count(),2);n.get('rankCategories').value='';n.get('rankCategories').onchange();assert.equal(count(),6);
 n.get('rankGender').value='女子';n.get('rankGender').onchange();assert.equal(count(),3);assert.equal(n.get('rankTable').children[1].children[0].children[0].textContent,1);
 if(mode==='review'){assert.equal(app.run('preparePrint()'),true);assert.ok(n.get('printArea').children[1].textContent.includes('女子・全区分'));assert.equal(n.get('printArea').children[0].children[2].children.length,3);}
}console.log('男女×区分: 男子全区分・女子全区分・男女合計一般・個人/チーム・再順位・印刷反映 OK');})().catch(e=>{console.error(e);process.exitCode=1});
