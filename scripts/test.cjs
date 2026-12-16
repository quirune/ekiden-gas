const {readdirSync}=require('node:fs');const {spawnSync}=require('node:child_process');
for(const file of readdirSync('tests').filter(f=>f.endsWith('.test.cjs')).sort()){
 const r=spawnSync(process.execPath,['tests/'+file],{encoding:'utf8'});
 if(r.status!==0){process.stderr.write(r.stdout+r.stderr);process.exit(1)}
 console.log('PASS '+file);
}
