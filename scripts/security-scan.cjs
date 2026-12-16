// Reports locations and rule names only; never echo a matching secret.
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const rules=[['private-key',/-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],['google-api-key',/AIza[0-9A-Za-z_-]{30,}/],['github-token',/(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/],['google-deployment',/AKfy[A-Za-z0-9_-]{25,}/],['google-file-url',/https:\/\/(?:docs|drive)\.google\.com\/[^\s"']*\/[A-Za-z0-9_-]{25,}/],['embedded-id',/["'](?:scriptId|spreadsheetId|deploymentId|projectId)["']\s*:\s*["'][A-Za-z0-9_-]{25,}["']/],['oauth-secret',/["'](?:refresh_token|client_secret|access_token)["']\s*:\s*["'][^"'\s]{12,}["']/],['role-secret',/[?&]key=[a-f0-9]{8}-[a-f0-9-]{27}/],['local-user-path',/\/Users\/[^/\s]+\//]];
const forbidden=/^(?:\.clasp\.json|\.clasprc.*\.json|\.env(?:\..*)?|appsscript\.json|.*\.(?:xls|xlsx|heic|mov|mp4|pem|key))$/i;
let failures=0;
function check(label,bytes){for(const [rule,re] of rules)if(re.test(bytes.toString('utf8'))){console.error(`${label}: ${rule}`);failures++;}}
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){if(['.git','node_modules','.private','.deploy','backups','exports'].includes(e.name))continue;const file=path.join(dir,e.name);if(e.isSymbolicLink()){console.error(file+': symlink');failures++;continue;}if(e.isDirectory()){walk(file);continue;}if(forbidden.test(e.name)&&!e.name.endsWith('.example.json')&&!e.name.endsWith('.example')){console.error(file+': forbidden file');failures++;}if(/\.json$/i.test(file)&&!['package.json','package-lock.json','.clasp.example.json'].includes(file)&&!/^examples[/\\][^/\\]+\.example\.json$/.test(file)){console.error(file+': unexpected JSON');failures++;}if(/\.(png|jpg|jpeg|heic)$/i.test(file)&&!/^docs[/\\]images[/\\](registration|results|record-sheet)\.png$/.test(file)){console.error(file+': unexpected image');failures++;}if(!/\.(png|jpg|jpeg|woff2?)$/i.test(file))check(file,fs.readFileSync(file));}}
walk('.');
const git=cp.spawnSync('git',['rev-parse','--git-dir'],{encoding:'utf8'});
if(git.status===0){
 // Scan every local blob, including unreachable/dangling objects, without printing contents.
 const list=cp.execFileSync('git',['cat-file','--batch-all-objects','--batch-check=%(objectname) %(objecttype)'],{encoding:'utf8'});
 for(const line of list.trim().split('\n')){const [sha,type]=line.split(' ');if(type==='blob')check('git-object:'+sha.slice(0,12),cp.execFileSync('git',['cat-file','blob',sha],{maxBuffer:30*1024*1024}));}
 console.log('All local Git blob objects inspected.');
}else console.log('No Git history exists in this folder.');
if(failures)process.exit(1);console.log('Automated secret checks passed; manual PII/image review is still required.');
