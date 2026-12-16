const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=fs.readFileSync(require('node:path').join(__dirname,'../Index.html'),'utf8');
const context={TextDecoder,Uint8Array,DataView,Date,console};
vm.createContext(context);
vm.runInContext(html.slice(html.indexOf('async function readMovieDate('),html.indexOf('function localISO(')),context);
const uint=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
const atom=(type,...parts)=>{const body=Buffer.concat(parts);return Buffer.concat([uint(body.length+8),Buffer.from(type,'latin1'),body])};
const file=(...bytes)=>new Blob(bytes);
const expected=Date.parse('2026-11-17T10:15:30+09:00');
const seconds=expected/1000+2082844800;
function header(version){
 const payload=Buffer.alloc(version===1?32:20);payload[0]=version;
 if(version)payload.writeBigUInt64BE(BigInt(seconds),4);else payload.writeUInt32BE(seconds,4);
 return atom('mvhd',payload);
}
const key=Buffer.from('com.apple.quicktime.creationdate');
const keys=atom('keys',uint(0),uint(1),uint(key.length+8),Buffer.from('mdta'),key);
const dateData=text=>atom('data',uint(1),uint(0),Buffer.from(text));
const metadata=(text,flags=true)=>atom('meta',...(flags?[uint(0)]:[]),keys,atom('ilst',atom('\0\0\0\1',dateData(text))));
(async()=>{
 for(const version of [0,1]){
  const result=await context.readMovieDate(file(atom('moov',header(version))));
  assert.equal(result.time,expected);assert.match(result.source,/推定/);
 }
 for(const flags of [true,false]){
  const result=await context.readMovieDate(file(atom('mdat',Buffer.alloc(2048)),atom('moov',header(0),metadata('2026-11-17T10:15:31.123+0900',flags))));
  assert.equal(result.time,expected+1123);assert.equal(result.source,'撮影日時');
 }
 const legacy=atom('meta',uint(0),atom('ilst',atom('©day',dateData('2026-11-17T01:15:30Z'))));
 assert.equal((await context.readMovieDate(file(atom('moov',atom('udta',legacy))))).time,expected);
 assert.equal(await context.readMovieDate(file(atom('moov',atom('mvhd',Buffer.alloc(20))))),null);
 assert.equal(await context.readMovieDate(file(Buffer.from('broken'))),null);
 assert.equal(await context.readMovieDate(file(atom('moov',metadata('2026-11-17T10:15:30')))),null);
 const extended=Buffer.concat([uint(1),Buffer.from('moov'),Buffer.alloc(8),header(1)]);
 extended.writeBigUInt64BE(BigInt(extended.length),8);
 assert.equal((await context.readMovieDate(file(extended))).time,expected);
 console.log('動画日時: 撮影日時優先・時差・小数秒・旧形式・mvhd v0/v1・拡張サイズ・不正/日時なし OK');
})().catch(error=>{console.error(error);process.exitCode=1});
