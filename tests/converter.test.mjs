import test from 'node:test';
import assert from 'node:assert/strict';
import {convert,examples,MAX_BYTES} from '../dist/converter.js';
const config=(s)=>JSON.stringify({mcpServers:{test:s}});
const output=(r)=>JSON.parse(r.output).mcpServers.test;
test('safe Windows npx wrapper is unwrapped and home path mapped',()=>{const r=convert(config({command:'cmd',args:['/c','npx','-y','package','C:\\Users\\Alice\\Documents']}),{username:'bob'});assert.equal(output(r).command,'npx');assert.deepEqual(output(r).args,['-y','package','/Users/bob/Documents']);});
test('complex shell commands remain unchanged and require review',()=>{const r=convert(config({command:'cmd.exe',args:['/c','npx','x','&&','evil']}));assert.equal(output(r).command,'cmd.exe');assert.ok(r.review);});
test('quoted single-string shell command is not guessed',()=>{const r=convert(config({command:'cmd',args:['/c','npx -y package']}));assert.equal(output(r).command,'cmd');assert.ok(r.review);});
test('credential redaction excludes variable references and never leaks into report',()=>{const r=convert(config({command:'node',env:{API_KEY:'secret123',TOKEN:'${input:token}',HOME:'C:\\Users\\A'}}));assert.equal(output(r).env.API_KEY,'REPLACE_LOCALLY');assert.equal(output(r).env.TOKEN,'${input:token}');assert.equal(output(r).env.HOME,'/Users/alex');assert.ok(!JSON.stringify(r.changes).includes('secret123'));});
test('explicit secret preservation emits a warning',()=>{const r=convert(config({command:'node',env:{TOKEN:'secret'}}),{redact:false});assert.equal(output(r).env.TOKEN,'secret');assert.ok(r.review);});
test('unknown executables, drives and UNC paths stay reviewable',()=>{const r=convert(config({command:'thing.exe',args:['D:\\data','\\\\host\\share']}));assert.equal(output(r).command,'thing.exe');assert.deepEqual(output(r).args,['D:\\data','\\\\host\\share']);assert.ok(r.issues.filter(i=>i.level==='review').length>=3);});
test('VS Code transport and server map are generated',()=>{const r=convert(config({command:'node',args:['x.js']}),{format:'servers'});const d=JSON.parse(r.output);assert.equal(d.servers.test.type,'stdio');assert.equal(d.mcpServers,undefined);});
test('VS Code-only fields survive switching format but get a warning',()=>{const r=convert(JSON.stringify({servers:{test:{command:'node',type:'stdio',sandboxEnabled:true}},sandbox:{network:{allowedDomains:[]}}}),{format:'mcpServers'});assert.ok(r.review);assert.deepEqual(JSON.parse(r.output).sandbox,{network:{allowedDomains:[]}});});
test('Windows to Linux and Linux to Windows home paths',()=>{assert.equal(output(convert(config({command:'node',args:['C:\\Users\\A\\x']}),{target:'linux',username:'b'})).args[0],'/home/b/x');assert.equal(output(convert(config({command:'node',args:['/home/a/x']}),{source:'linux',target:'windows',username:'b'})).args[0],'C:\\Users\\b\\x');});
test('generic JSON keeps unrelated strings and URLs unchanged',()=>{const r=convert(JSON.stringify({path:'C:\\Users\\A\\projects',text:'some \\ random text',url:'https://example.com/path'}),{mode:'json'});const d=JSON.parse(r.output);assert.equal(d.path,'/Users/alex/projects');assert.equal(d.text,'some \\ random text');assert.equal(d.url,'https://example.com/path');});
test('appdata mappings are explicitly estimates',()=>{const r=convert(examples.json,{mode:'json'});assert.ok(r.review);assert.match(JSON.parse(r.output).cacheDir,/Library\/Application Support/);});
test('reject malformed, ambiguous and unsafe schemas',()=>{for(const text of ['[]','{"mcpServers":{},"servers":{}}','{"mcpServers":{"x":{"command":"node","args":"bad"}}}','{"__proto__":{},"mcpServers":{}}'])assert.throws(()=>convert(text));});
test('reject oversized and deep payloads',()=>{assert.throws(()=>convert(' '.repeat(MAX_BYTES+1)));assert.throws(()=>convert(JSON.stringify({x:JSON.parse('['.repeat(42)+'0'+']'.repeat(42))}),{mode:'json'}));});
test('same OS preserves paths; invalid target usernames fail',()=>{const r=convert(config({command:'node',args:['C:\\Users\\A\\x']}),{target:'windows'});assert.equal(output(r).args[0],'C:\\Users\\A\\x');assert.throws(()=>convert(examples.mcp,{username:'../x'}));});
test('HTML content is treated as data, not markup',()=>{const r=convert(config({command:'node',args:['<script>alert(1)</script>']}));assert.equal(output(r).args[0],'<script>alert(1)</script>');});
test('invalid URL transport rejected, HTTP endpoint flagged',()=>{assert.throws(()=>convert(config({url:'javascript:alert(1)'})));assert.ok(convert(config({url:'http://example.com/mcp'})).review);});
test('secret-bearing endpoint query strings are redacted',()=>{const r=convert(config({url:'https://example.com/mcp?api_key=hidden'}));assert.equal(output(r).url,'REPLACE_LOCALLY');assert.ok(r.review);});
test('Windows path lists are preserved for manual migration',()=>{const r=convert(config({command:'node',env:{PATH:'C:\\Users\\A\\bin;C:\\Windows'}}));assert.equal(output(r).env.PATH,'C:\\Users\\A\\bin;C:\\Windows');assert.ok(r.review);});
test('Unix system paths need review on a different OS',()=>{const r=convert(config({command:'/opt/tool',args:['/mnt/share']}),{source:'linux',target:'macos'});assert.equal(output(r).command,'/opt/tool');assert.ok(r.review);});
test('duplicate and escaped duplicate keys are rejected',()=>{for(const text of ['{"path":"first","path":"second"}','{"x":{"apiKey":"a","api\\u004bey":"b"}}','{"x":[{"a":1,"a":2}]}']) assert.throws(()=>convert(text,{mode:'json'}),/Duplicate/);});
test('JSON overflow numbers are rejected instead of serialized to null',()=>{assert.throws(()=>convert('{"value":1e999}',{mode:'json'}),/finite/);});
test('server names that resemble credentials do not destroy server objects',()=>{const r=convert(JSON.stringify({mcpServers:{'token-service':{command:'node',env:{TOKEN:'synthetic'}}}}));const s=JSON.parse(r.output).mcpServers['token-service'];assert.equal(s.command,'node');assert.equal(s.env.TOKEN,'REPLACE_LOCALLY');});
test('cmd variable expansion, quoting, caret and grouping require manual review',()=>{for(const arg of ['%SECRET%','!VALUE!','file^name','"quoted"','(group)']){const r=convert(config({command:'cmd',args:['/c','npx','pkg',arg]}));assert.equal(output(r).command,'cmd');assert.ok(r.review);}});
test('Windows forward-slash home paths are supported',()=>{const r=convert(config({command:'node',args:['C:/Users/Alex/projects/file.js']}));assert.equal(output(r).args[0],'/Users/alex/projects/file.js');});
test('appdata prefix lookalikes are not rewritten',()=>{const r=convert(config({command:'node',args:['/Users/a/Library/Application SupportBackup','/Users/a/.configuration']}),{source:'macos',target:'linux'});assert.deepEqual(output(r).args,['/home/alex/Library/Application SupportBackup','/home/alex/.configuration']);});
test('ambiguous command/url and incompatible transport schemas fail',()=>{for(const s of [{command:'node',url:'https://example.com'},{url:'https://example.com',type:'stdio'},{command:'node',type:'http'},{command:'node',cwd:42},{url:'https://example.com',headers:{Authorization:7}}])assert.throws(()=>convert(config(s)));});
test('unknown transport values are preserved for review',()=>{const r=convert(config({url:'https://example.com',type:'future-transport'}));assert.equal(output(r).type,'future-transport');assert.ok(r.review);});
test('null, numbers, booleans and nested data survive generic conversion',()=>{const r=convert('{"a":[],"b":{},"c":[null,false,0,-1.2e3,"x\\\"y"],"d":true}',{mode:'json'});assert.deepEqual(JSON.parse(r.output),{a:[],b:{},c:[null,false,0,-1200,'x"y'],d:true});});
test('node and server budgets are enforced',()=>{assert.throws(()=>convert(JSON.stringify({x:Array(20001).fill(0)}),{mode:'json'}),/large/);assert.throws(()=>convert(JSON.stringify({mcpServers:Object.fromEntries(Array.from({length:101},(_,i)=>['s'+i,{command:'node'}]))})),/100/);});
test('redaction applies to headers, URI credentials and private keys',()=>{const r=convert(config({url:'https://user:pass@example.com',headers:{Authorization:'Bearer synthetic'},note:'-----BEGIN RSA PRIVATE KEY-----'}));const d=output(r);assert.equal(d.url,'REPLACE_LOCALLY');assert.equal(d.headers.Authorization,'REPLACE_LOCALLY');assert.equal(d.note,'REPLACE_LOCALLY');});
test('all platform pairs produce parseable output without mutating input',()=>{for(const source of ['windows','macos','linux'])for(const target of ['windows','macos','linux']){const input=config({command:'node',args:['server.js'],custom:{flag:true}});const r=convert(input,{source,target});assert.deepEqual(output(r).custom,{flag:true});assert.deepEqual(JSON.parse(input).mcpServers.test.args,['server.js']);}});
test('VS Code password prompt flags remain boolean',()=>{const r=convert(JSON.stringify({servers:{test:{command:'node',env:{TOKEN:'${input:token}'}}},inputs:[{id:'token',type:'promptString',password:true}]}),{format:'preserve'});assert.equal(JSON.parse(r.output).inputs[0].password,true);});
test('Windows restricted filenames require review',()=>{const r=convert(config({command:'node',args:['/home/a/CON.txt','/home/a/file:name']}),{source:'linux',target:'windows'});assert.ok(r.issues.some(i=>i.message.includes('restricted on Windows')));});

test('reject integers and underflow instead of silently changing generic configuration data',()=>{
 for(const text of ['{"id":9007199254740993}','{"n":1e-400}']) assert.throws(()=>convert(text,{mode:'json'}),/precision/);
 assert.throws(()=>convert({}),/JSON text/);
});
test('secret flag input redaction preserves flag syntax and references',()=>{
 const r=convert(config({command:'node',args:['server.js','--api-key','synthetic-secret-value','--token=synthetic-token','--password=${input:password}']}));
 assert.deepEqual(output(r).args,['server.js','--api-key','REPLACE_LOCALLY','--token=REPLACE_LOCALLY','--password=${input:password}']);
 assert.ok(r.review);
 assert.doesNotMatch(JSON.stringify(r),/synthetic-secret-value|synthetic-token/);
});
test('encoded URL query secret and URL username are redacted',()=>{
 for(const url of ['https://example.com?%61pi_key=synthetic','https://user@example.com/mcp']) assert.equal(output(convert(config({url}))).url,'REPLACE_LOCALLY');
});
test('complex shell args and absolute launcher are retained, except recognized credentials',()=>{
 const r=convert(config({command:'C:\\Users\\A\\cmd.exe',args:['/c','npx','C:\\Users\\A\\folder','&&','echo','--token=synthetic-value']}));
 assert.deepEqual(output(r),{command:'C:\\Users\\A\\cmd.exe',args:['/c','npx','C:\\Users\\A\\folder','&&','echo','--token=REPLACE_LOCALLY']});
 assert.ok(r.review);
 const bash=convert(config({command:'bash',args:['/home/alex/file','-c','echo hi']}),{source:'linux',target:'windows'});
 assert.deepEqual(output(bash).args,['/home/alex/file','-c','echo hi']);assert.ok(bash.review);
});
test('path lists and drive-relative paths are not silently migrated',()=>{
 for(const [source,target,path] of [['linux','windows','/home/alex/bin:/usr/bin'],['windows','macos','C:/Users/A/bin;D:/bin'],['windows','macos','D:relative'],['windows','linux','//host/share']]){
  const r=convert(config({command:'node',env:{PATH:path}}),{source,target});
  assert.equal(output(r).env.PATH,path);assert.ok(r.review);
 }
});
test('uppercase simple cmd runtime converts consistently',()=>{
 const r=convert(config({command:'CMD.EXE',args:['/C','NPX.CMD','pkg','C:\\Users\\A\\folder']}));
 assert.equal(output(r).command,'npx');assert.equal(output(r).args[1],'/Users/alex/folder');
});
