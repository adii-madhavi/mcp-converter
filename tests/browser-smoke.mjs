import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const candidates=[process.env.CHROME_PATH,'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe','C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe','/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'];
const executable=candidates.find(p=>p&&existsSync(p));
if(!executable) throw Error('Set CHROME_PATH to a Chromium browser executable.');
const temp=await mkdtemp(join(tmpdir(),'portbridge-browser-'));
const server=spawn(process.execPath,[fileURLToPath(new URL('../bin/serve.js',import.meta.url))],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});
let chrome,ws;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function poll(fn){
 for(let i=0;i<80;i++){try{const x=await fn();if(x)return x;}catch{}await delay(100);}
 throw Error('Timed out waiting for browser.');
}
try {
 const [ready]=await once(server.stdout,'data');
 const page=String(ready).trim().split(' ').pop();
 chrome=spawn(executable,['--headless','--disable-gpu','--disable-background-networking','--disable-first-run-ui','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+temp,page],{stdio:'ignore',windowsHide:true});
 const port=await poll(async()=>Number((await readFile(join(temp,'DevToolsActivePort'),'utf8')).split('\n')[0]));
 const target=await poll(async()=>{const list=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();return list.find(x=>x.type==='page'&&x.url.startsWith(page));});
 ws=new WebSocket(target.webSocketDebuggerUrl);
 await once(ws,'open');
 let id=0;
 const waiting=new Map(), errors=[];
 ws.addEventListener('message',event=>{
  const m=JSON.parse(event.data);
  if(m.id&&waiting.has(m.id)){const [resolve,reject]=waiting.get(m.id);waiting.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result);}
  if(m.method==='Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text);
 });
 function cdp(method,params={}){
  return new Promise((resolve,reject)=>{const n=++id;waiting.set(n,[resolve,reject]);ws.send(JSON.stringify({id:n,method,params}));});
 }
 async function evaluate(expression){
  const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails) throw Error(r.exceptionDetails.text);
  return r.result.value;
 }
 await cdp('Runtime.enable');
 await poll(()=>evaluate("document.readyState==='complete' && !!document.getElementById('convert')"));
 await evaluate("document.getElementById('example').click();document.getElementById('convert').click()");
 const result=await evaluate("({out:JSON.parse(document.getElementById('output').value),disabled:document.getElementById('download').disabled,report:document.getElementById('report').hidden})");
 assert.equal(result.out.mcpServers.filesystem.command,'npx');
 assert.equal(result.out.mcpServers['local-tools'].env.API_KEY,'REPLACE_LOCALLY');
 assert.equal(result.disabled,true);assert.equal(result.report,false);
 await evaluate("document.getElementById('review').click()");
 assert.equal(await evaluate("document.getElementById('download').disabled"),false);
 await cdp('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:temp});
 await evaluate("document.getElementById('report-download').click();document.getElementById('download').click()");
 const migration=await poll(async()=>JSON.parse(await readFile(join(temp,'portbridge-macos.json'),'utf8')));
 const report=await poll(async()=>JSON.parse(await readFile(join(temp,'portbridge-review.json'),'utf8')));
 assert.equal(migration.mcpServers.filesystem.command,'npx');assert.equal(report.reviewNeeded,true);
 assert.ok(!('output' in report));assert.ok(!JSON.stringify(report).includes('example-secret-replace-me'));
 await evaluate("document.getElementById('username').value='changed';document.getElementById('username').dispatchEvent(new Event('input'));");
 assert.deepEqual(await evaluate("({out:document.getElementById('output').value,disabled:document.getElementById('download').disabled})"),{out:'',disabled:true});
 await evaluate("document.getElementById('input').value='{\"x\":1,\"x\":2}';document.getElementById('convert').click()");
 assert.match(await evaluate("document.getElementById('error').textContent"),/Duplicate/);
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
 assert.equal(await evaluate("document.documentElement.scrollWidth<=window.innerWidth"),true);
 await cdp('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 assert.equal(await evaluate("document.documentElement.scrollWidth<=window.innerWidth"),true);
 assert.deepEqual(errors,[]);
 console.log('Browser smoke: sample, credential redaction, review gate, both downloads, invalidation, validation, mobile/desktop layout and exception check passed.');
}finally{
 if(ws) ws.close();
 if(chrome){chrome.kill();await Promise.race([once(chrome,'exit'),delay(1500)]);}
 server.kill();
 await rm(temp,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{console.error('Temporary synthetic-browser profile remains in OS temp.');});
}
