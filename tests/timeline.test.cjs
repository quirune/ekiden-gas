const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../Index.html'),'utf8');
// メディアの読込完了・再生通知を制御し、時刻移動と候補切替を検証する。
class Element {
 constructor(){this.children=[];this.style={};this.attrs={};this.dataset={};this.value='';this.clientWidth=1000;this.hidden=false;this.currentTime=0;this.duration=8;this.readyState=1;this.classList={add(){},toggle(){}}}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(k,v){this.attrs[k]=v}
 removeAttribute(k){delete this.attrs[k]}
 add(option){this.append(option)}
 pause(){this.paused=true}
 load(){}
 setPointerCapture(){}
 getBoundingClientRect(){return {left:0,width:this.clientWidth}}
 reportValidity(){return true}
}
const elements=new Map([...html.matchAll(/id="([^"]+)"/g)].map(m=>[m[1],new Element()]));
elements.get('clockZoom').value='all';
const storage=new Map();
const z=1000000;
const records=[{id:'run',kind:'start',t:z},{id:'p1',kind:'tap',device:'aaaaaa',run:'run',t:z+35000},{id:'j1',kind:'judge',device:'bbbbbb',team:7,run:'run',t:z+35000},{id:'m1',kind:'memo',text:'確認',run:'run',t:z+42000},{id:'end',kind:'end',run:'run',t:z+180000}];
const context={console,alert(){},confirm:()=>true,Date,TextDecoder,Uint8Array,DataView,URL,Blob,crypto:require('node:crypto').webcrypto,setTimeout,clearTimeout,setInterval(){},queueMicrotask,
 document:{getElementById:id=>{if(!elements.has(id))throw Error('不明な要素 '+id);return elements.get(id)},createElement:()=>new Element(),querySelectorAll:()=>[],activeElement:null},
 window:{addEventListener(){}},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},Option:function(text,value){const node=new Element();node.textContent=text;node.value=value;return node},
 google:{script:{get run(){let success;const rpc={withSuccessHandler(f){success=f;return rpc},withFailureHandler(){return rpc},readState(mode,key,cursor){queueMicrotask(()=>success({now:Date.now(),cursor:records.length,events:records.slice(cursor)}))},appendEvents(){queueMicrotask(()=>success())}};return rpc}}}
};
vm.createContext(context);
const code=html.match(/<script>([\s\S]*)<\/script>/)[1].replace('<?!= boot ?>','{"mode":"review","key":"test"}').replace('<?!= core ?>',vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../Code.gs'),'utf8')+'\nbrowserCore_()'));
vm.runInContext(code,context);
const run=code=>vm.runInContext(code,context);
(async()=>{
 await new Promise(setImmediate);
 assert.equal(elements.get('clockLanes').children.length,6);
 const lanes=elements.get('clockLanes').children;
 assert.equal(lanes[1].textContent,'計時');
 assert.equal(lanes[2].children[0].textContent,'AAAAAA');
 assert.equal(lanes[3].textContent,'判別');
 assert.equal(lanes[4].children[0].textContent,'BBBBBB');
 assert.match(lanes[2].className,/timing/);
 assert.match(lanes[4].className,/judging/);
 assert.equal(elements.get('recordTable').hidden,false);
 run(`movies=[{file:{name:'A'},url:'a',start:${z+30000},duration:8},{file:{name:'B'},url:'b',start:${z+34000},duration:8},{file:{name:'日時なし'},url:'c',start:null,duration:8}];setPlayhead(${z+35000})`);
 elements.get('video').onloadedmetadata();
 assert.equal(elements.has('nearVideos'),false);
 assert.equal(run('active.file.name'),'A');
 assert.equal(elements.get('video').currentTime,5);
 assert.equal(elements.get('nowTime').textContent,'0:35.00');
 // 別カメラに切り替えても同じレース時刻のまま。
 elements.get('movie').value='1';elements.get('movie').onchange();
 elements.get('video').onloadedmetadata();
 assert.equal(run('active.file.name'),'B');
 assert.equal(run('playhead'),z+35000);
 assert.equal(elements.get('video').currentTime,1);
 // 動画の再生に追従。
 elements.get('video').currentTime=2.5;
 elements.get('video').ontimeupdate();
 assert.equal(run('playhead'),z+36500);
 // 撮影範囲外では候補を空にし、古い映像で確定できない。
 run(`setPlayhead(${z+90000})`);
 assert.equal(elements.has('nearVideos'),false);
 assert.equal(elements.get('video').hidden,false);
 assert.equal(elements.has('extra'),false);
 // 表の通過行選択から時間軸と動画へ復帰。
 run("choose('p1')");
 elements.get('video').onloadedmetadata();
 assert.equal(run('playhead'),z+35000);
 assert.equal(elements.get('video').hidden,false);
 assert.ok(elements.get('videoPosition').textContent.includes('35.000'));
 elements.get('timelineToggle').open=false;elements.get('timelineToggle').ontoggle();
 assert.equal(elements.get('recordTable').hidden,false);
 assert.equal(elements.get('raceClock').hidden,true);
 elements.get('timelineToggle').open=true;elements.get('timelineToggle').ontoggle();
 assert.equal(elements.get('raceClock').hidden,false);
 assert.equal(run('selected'),'p1');
 // スライダー・ズームとポインタ移動。
 elements.get('raceSeek').value='120';elements.get('raceSeek').oninput();
 assert.equal(run('playhead'),z+120000);
 elements.get('clockZoom').value='60';elements.get('clockZoom').onchange();
 assert.equal(run('clockView.end-clockView.start'),60000);
 elements.get('ruler').onpointerdown({target:{closest:()=>null},button:0,pointerId:1,clientX:538});
 elements.get('ruler').onpointerup();
 assert.equal(run('playhead'),z+120000);
 // 読込中の動画から別時刻へ移った後、古い読込完了で巻き戻らない。
 run(`loadMovie(0,${z+35000});setPlayhead(${z+90000})`);
 elements.get('video').onloadedmetadata();
 assert.equal(run('playhead'),z+90000);
 run(`events.push({id:'j2',kind:'judge',device:'cccccc',team:8,run:'run',t:${z+36000}});render()`);
 assert.ok(elements.get('clockLanes').children.some(lane=>lane.children[0]?.textContent==='CCCCCC'));
 // 新レースで選択と再生位置が前レースから持ち越されない。
 run(`events.push({kind:'next'},{kind:'start',id:'run2',t:${z+200000}});render()`);
 assert.equal(run('selected'),null);
 assert.equal(run('playhead'),z+200000);
 assert.equal(elements.get('video').hidden,false);
 console.log('タイムライン: 初期描画・動画候補・同時刻切替・再生追従・範囲外・表切替・ズーム・ドラッグ・読込競合・次レース OK');
})().catch(error=>{console.error(error);process.exitCode=1});
