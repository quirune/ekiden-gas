// Run only after tests/security checks. Never print credentials, IDs or clasp output.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');let work;
const fail=message=>{throw Error(message)};
const stable=files=>JSON.stringify(files.map(({name,type,source})=>({name,type,source})).sort((a,b)=>a.name.localeCompare(b.name)));
async function main(){
 const {GAS_SCRIPT_ID:scriptId,GAS_DEPLOYMENT_ID:deploymentId,CLASP_AUTH_JSON:rawAuth,APPROVED_COMMIT:approved}=process.env;
 if(!scriptId||!deploymentId||!rawAuth)fail('Missing production environment secrets.');
 if(!/^[A-Za-z0-9_-]+$/.test(scriptId)||!/^AKfy[A-Za-z0-9_-]+$/.test(deploymentId))fail('Invalid target IDs.');
 const sha=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 if(approved!==sha||process.env.GITHUB_REF!=='refs/heads/main'||process.env.DEPLOY_CONFIRM!=='DEPLOY')fail('Only the explicitly approved main commit may deploy.');
 const auth=JSON.parse(rawAuth),credentials=auth.tokens?.default;
 if(!credentials?.client_id||!credentials.client_secret||!credentials.refresh_token)fail('Use clasp v3 default-user credentials from a dedicated OAuth client.');
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:credentials.client_id,client_secret:credentials.client_secret,refresh_token:credentials.refresh_token,grant_type:'refresh_token'})});
 if(!response.ok)fail('Google authorization failed; renew the protected environment secret.');
 const {access_token:token}=await response.json();if(!token)fail('Google returned no token.');
 const api=async suffix=>{const r=await fetch('https://script.googleapis.com/v1/projects/'+scriptId+suffix,{headers:{Authorization:'Bearer '+token}});if(!r.ok)fail('GAS preflight failed (HTTP '+r.status+').');return r.json()};
 const deployment=await api('/deployments/'+deploymentId);
 if(deployment.deploymentId!==deploymentId||!deployment.deploymentConfig?.versionNumber||!deployment.entryPoints?.some(e=>e.entryPointType==='WEB_APP'))fail('Target must be an existing versioned web-app deployment in this project.');
 const version=deployment.deploymentConfig.versionNumber;
 const [head,live]=await Promise.all([api('/content'),api('/content?versionNumber='+version)]);
 if(stable(head.files)!==stable(live.files))fail('Remote GAS contains unpublished edits. Review them before deployment.');
 const expected=['Code:SERVER_JS','Index:HTML','appsscript:JSON'];
 if(JSON.stringify(head.files.map(f=>f.name+':'+f.type).sort())!==JSON.stringify(expected.sort()))fail('Unexpected remote files. Reconcile the project inventory before pushing.');
 const manifest=JSON.parse(head.files.find(f=>f.name==='appsscript').source);
 if(manifest.runtimeVersion!=='V8')fail('The existing manifest must use V8.');
 work=fs.mkdtempSync(path.join(os.tmpdir(),'ekiden-deploy-'));fs.chmodSync(work,0o700);
 const homedir=path.join(work,'home'),project=path.join(work,'project');fs.mkdirSync(homedir);fs.mkdirSync(project);
 fs.writeFileSync(path.join(homedir,'.clasprc.json'),rawAuth,{mode:0o600});
 fs.writeFileSync(path.join(project,'.clasp.json'),JSON.stringify({scriptId,rootDir:'.'}),{mode:0o600});
 fs.writeFileSync(path.join(project,'appsscript.json'),JSON.stringify(manifest,null,2));
 for(const file of ['Code.gs','Index.html','.claspignore'])fs.copyFileSync(path.join(root,file),path.join(project,file));
 // Private runner-local rollback snapshot; no workflow artifact or logs.
 fs.writeFileSync(path.join(work,'previous.json'),JSON.stringify({version,files:live.files}),{mode:0o600});
 const clasp=path.join(root,'node_modules/@google/clasp/build/src/index.js');
 const run=args=>{const result=cp.spawnSync(process.execPath,[clasp,...args],{cwd:project,env:{...process.env,HOME:homedir,DEBUG:'',NODE_DEBUG:''},encoding:'utf8',timeout:120000,maxBuffer:5*1024*1024});if(result.status!==0)fail('clasp operation failed; output suppressed to protect IDs and credentials. Inspect Google deployment status privately.');};
 run(['push','--force']);
 run(['update-deployment',deploymentId,'--description','GitHub '+sha.slice(0,12)]);
 const updated=await api('/deployments/'+deploymentId);
 if(updated.deploymentId!==deploymentId||updated.deploymentConfig?.versionNumber===version)fail('Deployment verification failed.');
 const newContent=await api('/content?versionNumber='+updated.deploymentConfig.versionNumber);
 for(const [name,file] of [['Code','Code.gs'],['Index','Index.html']])if(newContent.files.find(f=>f.name===name)?.source!==fs.readFileSync(path.join(root,file),'utf8'))fail('Deployed content verification failed.');
 console.log('Existing deployment updated and content verified. Previous version: '+version+'. Public URL unchanged.');
}
main().catch(e=>{console.error(e instanceof SyntaxError?'Invalid protected configuration JSON.':e.message);process.exitCode=1}).finally(()=>{if(work)fs.rmSync(work,{recursive:true,force:true})});
