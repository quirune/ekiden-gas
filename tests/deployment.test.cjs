const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),script=fs.readFileSync(path.join(root,'scripts/deploy.cjs'),'utf8');
async function scenario(options={}){
 const sha='a'.repeat(40),id='AK'+'fy'+'d'.repeat(35);let calls=[],net=0,updated=false;const logs=[];
 const files=[{name:'Code',type:'SERVER_JS',source:'old-code'},{name:'Index',type:'HTML',source:'old-html'},{name:'appsscript',type:'JSON',source:'{"runtimeVersion":"V8","timeZone":"Asia/Tokyo"}'}];
 const env={GAS_SCRIPT_ID:'s'.repeat(35),GAS_DEPLOYMENT_ID:id,CLASP_AUTH_JSON:JSON.stringify({tokens:{default:{client_id:'synthetic-client',client_secret:'synthetic-secret',refresh_token:'synthetic-refresh'}}}),APPROVED_COMMIT:sha,GITHUB_REF:options.ref||'refs/heads/main',DEPLOY_CONFIRM:'DEPLOY'};
 const fakeCp={execFileSync:()=>sha,spawnSync:(command,args,config)=>{calls.push(args);if(args.includes('update-deployment'))updated=true;assert.ok(!config.cwd.includes(root));return {status:0}}};
 const data=()=>updated?files.map(f=>f.name==='Code'?{...f,source:fs.readFileSync(path.join(root,'Code.gs'),'utf8')}:f.name==='Index'?{...f,source:fs.readFileSync(path.join(root,'Index.html'),'utf8')}:f):files;
 const context={__dirname:path.join(root,'scripts'),require:n=>n==='node:child_process'?fakeCp:require(n),process:{env,execPath:process.execPath,exitCode:0},console:{log:m=>logs.push(m),error:m=>logs.push(m)},URLSearchParams,fetch:async url=>{
  net++;let value;
  if(url.includes('oauth2'))value={access_token:'synthetic-access'};
  else if(url.includes('/deployments/'))value={deploymentId:id,deploymentConfig:{versionNumber:updated?2:1},entryPoints:[{entryPointType:'WEB_APP'}]};
  else value={files:!url.includes('versionNumber')&&options.unpublished?[...files,{name:'Extra',type:'SERVER_JS',source:'x'}]:data()};
  return {ok:true,json:async()=>value};
 }};
 await vm.runInNewContext(script,context);return {calls,net,logs,code:context.process.exitCode,id};
}
(async()=>{
 let r=await scenario();assert.equal(r.code,0);assert.equal(r.calls.length,2);assert.ok(r.calls[1].includes(r.id));assert.ok(!r.calls.some(args=>args.includes('create-deployment')));assert.ok(!r.logs.join('').includes(r.id));
 r=await scenario({unpublished:true});assert.equal(r.code,1);assert.equal(r.calls.length,0);assert.match(r.logs.join(''),/unpublished/);
 r=await scenario({ref:'refs/heads/untrusted'});assert.equal(r.code,1);assert.equal(r.net,0);
 console.log('Deployment: existing ID update, unchanged manifest staging, private output, unpublished edits/ref guards.');
})().catch(e=>{console.error(e);process.exitCode=1});
