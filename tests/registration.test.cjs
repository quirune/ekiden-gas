const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const source=fs.readFileSync(path.join(__dirname,'../Code.gs'),'utf8');
class Sheet{
 constructor(){this.rows=[];this.formulas={}}
 getMaxRows(){return 1000}
 getLastRow(){let n=this.rows.length;while(n&&!this.rows[n-1]?.some(v=>v!==''&&v!=null))n--;return n}
 getRange(row,col,height=1,width=1){
  if(typeof row==='string'){
   const index=letters=>[...letters].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0);
   const match=/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/.exec(row);if(!match)throw Error(row);
   width=match[3]?index(match[3])-index(match[1])+1:1;height=match[4]?Number(match[4])-Number(match[2])+1:1;col=index(match[1]);row=Number(match[2]);
  }
  const sheet=this;
  const range={getValues:()=>Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>sheet.rows[row+i-1]?.[col+j-1]??'')),setValues(values){values.forEach((cells,i)=>cells.forEach((value,j)=>{sheet.rows[row+i-1]??=[];sheet.rows[row+i-1][col+j-1]=value}));return range},setValue(value){return range.setValues([[value]])},setFormula(formula){sheet.formulas[row+':'+col]=formula;return range.setValue(formula)},setBackground(){return range},setFontColor(){return range},setNote(){return range},setDataValidation(){return range}};return range;
 }
 setFrozenRows(){}setColumnWidth(){}setColumnWidths(){}
}
const sheets=new Map(),book={getId:()=> 'book',getSheetByName:name=>sheets.get(name)??null,insertSheet:name=>{if(sheets.has(name))throw Error('既存シート');const sheet=new Sheet();sheets.set(name,sheet);return sheet}};
const log=book.insertSheet('記録ログ');log.getRange('A1:B1').setValues([['ID','データ']]);
const props={book:'book',control:'control',lap:'lap',review:'review',results:'public'};
const cache=new Map();
const context=vm.createContext({Date,SpreadsheetApp:{getActiveSpreadsheet:()=>book,openById:()=>book,flush(){},getUi:()=>({alert(){}}),newDataValidation(){const builder={requireValueInList(){return builder},setAllowInvalid(){return builder},build(){return {}}};return builder}},PropertiesService:{getScriptProperties:()=>({getProperty:key=>props[key]})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},CacheService:{getScriptCache:()=>({get:key=>cache.get(key),put:(key,value)=>cache.set(key,value)})}});
vm.runInContext(source,context);
const team=(number,name='チーム'+number)=>({number,name,gender:'男子',division:'一般',runners:Array.from({length:5},(_,i)=>({name:'走者'+number+'-'+i,gender:'男子',division:'一般'}))});
const legacy=team(1);legacy.runners[1].gender='女子';legacy.runners[1].division='OP';
log.getRange(2,1,1,2).setValues([['legacy',JSON.stringify({kind:'roster',teams:[legacy]})]]);
context.setupRegistrationSheets();
const registration=sheets.get('チーム登録'),settings=sheets.get('大会設定');
assert.ok(registration&&settings);assert.equal(log.getLastRow(),2);
assert.equal(context.readRegistration_().teams[0].runners[1].gender,'女子');
assert.equal(context.readRegistration_().teams[0].runners[1].division,'OP');
assert.match(settings.formulas['2:2'],/COUNTIF.*チーム登録.*A2:A/);
const pack=t=>[t.number,t.name,t.gender,t.division,...t.runners.map(r=>r.name),...t.runners.flatMap(r=>[r.gender===t.gender?'':r.gender,r.division===t.division?'':r.division])];
registration.getRange(2,1,1,19).setValues([pack(team(1))]);
registration.getRange(4,1,1,19).setValues([pack(team(7))]);
registration.getRange(5,1,1,19).setValues([pack(team(30))]);
let state=context.readRegistration_();assert.equal(state.teamCount,3);assert.deepEqual(Array.from(state.teams,t=>t.number),[1,7,30]);
const before=JSON.stringify(registration.rows);context.setupRegistrationSheets();assert.equal(JSON.stringify(registration.rows),before,'再実行で登録を上書きしない');
// ログが増えていなくてもスプシの修正が開始前の速報へ反映される。
let response=context.readState('results','public',0);assert.equal(response.results.teams[0].name,'チーム1');
registration.getRange('B2').setValue('登録を修正');
response=context.readState('results','public',0);assert.equal(response.results.teams[0].name,'登録を修正');
assert.equal(context.readState('lap','lap',0).registration.teamCount,3);
// 開始時の控えを残しつつ、表示はスプシの最新版を使う。
const uuid=n=>String(n).padStart(8,'0')+'-1111-4111-8111-111111111111';
const start={kind:'start',id:uuid(1),device:'start',t:1000,roster:[team(999)]};
context.appendEvents('control','control',[start]);
let entries=context.events_(log),started=entries.find(e=>e.id===start.id);
assert.deepEqual(Array.from(started.roster,t=>t.number),[1,7,30]);
registration.getRange('B2').setValue('競技中の変更');
response=context.readState('results','public',0);assert.equal(response.results.teams[0].name,'競技中の変更','競技中も反映');
context.appendEvents('lap','lap',[{id:uuid(10),kind:'tap',device:'a',run:start.id,t:1500},{id:uuid(11),kind:'judge',device:'j',run:start.id,team:1,t:1501}]);
registration.getRange('C2').setValue('女子');registration.getRange('D2').setValue('スポーツ');registration.getRange('E2').setValue('新しい走者名');
response=context.readState('results','public',0);assert.equal(response.results.teams[0].category,'女子・スポーツ');assert.equal(response.results.individuals[0].name,'新しい走者名');assert.equal(response.results.individuals[0].category,'女子・スポーツ');assert.equal(response.results.individuals[0].time,500);
context.appendEvents('control','control',[{id:uuid(20),kind:'end',device:'start',run:start.id,t:2000}]);
context.appendEvents('review','review',[{id:uuid(21),kind:'publish',device:'pc',run:start.id,t:2001}]);
assert.equal(context.readState('results','public',0).results.published,true);
registration.getRange('B2').setValue('確定後の変更');
assert.equal(context.readState('results','public',0).results.published,false,'直接編集で最終確定を解除');
context.appendEvents('review','review',[{id:uuid(22),kind:'publish',device:'pc',run:start.id,t:2002}]);
assert.equal(context.readState('results','public',0).results.published,true,'最新の名簿で再確定');

context.appendEvents('control','control',[{id:uuid(2),kind:'end',device:'start',run:start.id,t:2000},{id:uuid(3),kind:'next',device:'start',run:start.id,t:2100}]);
response=context.readState('results','public',0);assert.equal(response.results.teams[0].name,'確定後の変更');
// 重複・未入力・分類不正は行を示し、誤った名簿ではスタートしない。
registration.getRange('A4').setValue(1);
assert.ok(context.readRegistration_().errors.length);
const count=log.getLastRow();assert.throws(()=>context.appendEvents('control','control',[{...start,id:uuid(4)}]));assert.equal(log.getLastRow(),count);
registration.getRange('A4').setValue(7);registration.getRange('F4').setValue('');
assert.match(context.readRegistration_().errors[0],/4行目/);
registration.getRange('F4').setValue('二走');registration.getRange('D4').setValue('部門外');assert.match(context.readRegistration_().errors[0],/4行目/);
registration.getRange('D4').setValue('OP');assert.equal(context.readRegistration_().teamCount,3);
// ウェブ画面から新しい名簿を登録する経路は停止している。
assert.throws(()=>context.appendEvents('review','review',[{id:uuid(5),kind:'roster',device:'pc',t:0,teams:[team(99)]}]));
console.log('スプシ登録: シート作成・旧名簿移行・再実行保護・件数自動取得・不連続番号・直接編集の反映・競技中の氏名/分類反映・確定解除と再確定・入力検証 OK');
