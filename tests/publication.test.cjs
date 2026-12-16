const assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process'),os=require('node:os'),path=require('node:path');
const root=path.resolve(__dirname,'..');
// A removed secret must still be detected in Git objects without echoing its value.
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'ekiden-scan-test-'));try{
 const git=args=>cp.execFileSync('git',args,{cwd:temp,stdio:'pipe'});
 git(['init','-q']);const secret='AK'+'fy'+'x'.repeat(35);fs.writeFileSync(path.join(temp,'fixture.txt'),secret);git(['add','.']);git(['-c','user.name=Test','-c','user.email=test@example.invalid','commit','-qm','synthetic fixture']);fs.writeFileSync(path.join(temp,'fixture.txt'),'removed');
 const scan=cp.spawnSync(process.execPath,[path.join(root,'scripts/security-scan.cjs')],{cwd:temp,encoding:'utf8'});assert.notEqual(scan.status,0);assert.match(scan.stderr,/git-object:/);assert.ok(!scan.stderr.includes(secret));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
console.log('Publication: removed history secret detected without echo.');
