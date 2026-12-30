import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
const cli=fileURLToPath(new URL('../bin/portbridge.js',import.meta.url));
const base=['--source','windows','--target','linux','--username','reader'];
function fixture(t,data){
 const dir=mkdtempSync(join(tmpdir(),'portbridge-test-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const input=join(dir,'input.json'), output=join(dir,'output.json');
 writeFileSync(input,typeof data==='string'?data:JSON.stringify(data));
 return {input,output,run:(...args)=>spawnSync(process.execPath,[cli,'--input',input,...base,...args],{encoding:'utf8',timeout:10000})};
}
test('CLI dry run is read-only; explicit export is correct and never overwrites',t=>{
 const f=fixture(t,{mcpServers:{files:{command:'node',args:['C:\\Users\\A\\project']}}});
 const dry=f.run();assert.equal(dry.status,0);assert.equal(dry.stdout,'');assert.match(dry.stderr,/Dry run complete/);assert.ok(!existsSync(f.output));
 const exported=f.run('--output',f.output);assert.equal(exported.status,0);assert.equal(exported.stdout,'');
 const output=readFileSync(f.output,'utf8');assert.equal(JSON.parse(output).mcpServers.files.args[0],'/home/reader/project');
 const repeated=f.run('--output',f.output);assert.equal(repeated.status,1);assert.match(repeated.stderr,/already exists/);assert.equal(readFileSync(f.output,'utf8'),output);
});
test('CLI review gate blocks stdout and file, and acknowledgement permits only explicit redacted output',t=>{
 const secret='test-only-sensitive-value';
 const f=fixture(t,{mcpServers:{test:{command:'node',env:{TOKEN:secret}}}});
 const rejected=f.run('--output',f.output);assert.equal(rejected.status,2);assert.ok(!existsSync(f.output));assert.doesNotMatch(rejected.stderr,new RegExp(secret));
 const rejectedStdout=f.run('--stdout');assert.equal(rejectedStdout.status,2);assert.equal(rejectedStdout.stdout,'');
 const ok=f.run('--allow-review','--stdout');assert.equal(ok.status,0);assert.equal(JSON.parse(ok.stdout).mcpServers.test.env.TOKEN,'REPLACE_LOCALLY');assert.doesNotMatch(ok.stderr,new RegExp(secret));
 const required=f.run('--no-redact','--stdout');assert.equal(required.status,2);assert.equal(required.stdout,'');
 const preserved=f.run('--no-redact','--allow-review','--stdout');assert.equal(preserved.status,0);assert.equal(JSON.parse(preserved.stdout).mcpServers.test.env.TOKEN,secret);assert.doesNotMatch(preserved.stderr,new RegExp(secret));
});
test('CLI malformed or oversized input fails closed, not logging raw input',t=>{
 const f=fixture(t,'{"sensitive!":broken}');
 const r=f.run('--stdout');assert.equal(r.status,1);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/sensitive!/);
 writeFileSync(f.input,' '.repeat(256*1024+1));assert.equal(f.run('--stdout').status,1);
 writeFileSync(f.input,Buffer.from([0xff,0xff]));assert.equal(f.run('--stdout').status,1);
});
test('loopback host serves only static assets with security headers, no API or other files',async t=>{
 const server=spawn(process.execPath,[fileURLToPath(new URL('../bin/serve.js',import.meta.url))],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});
 t.after(()=>server.kill());
 const ready=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Server exited before listening.');})]);
 const url=String(ready[0]).trim().split(' ').pop();
 assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/);
 const page=await fetch(url);
 assert.equal(page.status,200);assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.equal(page.headers.get('x-content-type-options'),'nosniff');assert.equal(page.headers.get('cache-control'),'no-store');
 assert.match(await page.text(),/Portbridge/);
 assert.equal((await fetch(url+'/converter.js')).status,200);
 assert.equal((await fetch(url+'/README.md')).status,404);
 assert.equal((await fetch(url+'/api',{method:'POST',body:'test'})).status,405);
 assert.equal((await fetch(url+'/',{method:'HEAD'})).status,200);
});
