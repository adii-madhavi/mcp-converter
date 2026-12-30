import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port=Number(process.env.PORT||4173);
if(!Number.isInteger(port)||(port<1024&&port!==0)||port>65535) throw Error('PORT must be 0 or between 1024 and 65535.');
const assets=new Map([
  ['/', ['index.html','text/html; charset=utf-8']],
  ['/index.html',['index.html','text/html; charset=utf-8']],
  ['/styles.css',['styles.css','text/css; charset=utf-8']],
  ['/app.js',['app.js','text/javascript; charset=utf-8']],
  ['/converter.js',['converter.js','text/javascript; charset=utf-8']]
]);
const headers={
 'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
 'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Cache-Control':'no-store',
 'Permissions-Policy':'camera=(), microphone=(), geolocation=()'
};
const server=createServer(async(req,res)=>{
 const asset=assets.get(req.url);
 if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{...headers,Allow:'GET, HEAD'});res.end();return;}
 if(!asset){res.writeHead(404,headers);res.end();return;}
 try{
  const body=await readFile(new URL('../dist/'+asset[0],import.meta.url));
  res.writeHead(200,{...headers,'Content-Type':asset[1],'Content-Length':body.length});
  res.end(req.method==='HEAD'?undefined:body);
 }catch{res.writeHead(500,headers);res.end();}
});
server.listen(port,'127.0.0.1',()=>console.log('Portbridge: http://127.0.0.1:'+server.address().port));
