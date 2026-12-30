#!/usr/bin/env node
import { open, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { convert, MAX_BYTES } from '../dist/converter.js';

const usage = `Portbridge — local MCP / JSON migration

Usage:
  portbridge --input config.json --source windows --target macos --username alex
  portbridge --input config.json --source windows --target linux --username alex --output migrated.json --allow-review

Options:
  --input FILE      Input JSON file (max 256 KB)
  --source OS       windows | macos | linux
  --target OS       windows | macos | linux
  --username NAME   Destination account (letters, numbers, . _ -)
  --mode TYPE       mcp (default) | json
  --format FORMAT   preserve (default) | mcpServers | servers
  --output FILE     Create NEW file; never overwrites
  --stdout          Explicitly print converted JSON to standard output
  --allow-review    Acknowledge unresolved items before exporting
  --no-redact       Preserve likely secrets; requires --allow-review for export
  --help            Print help

Default: dry-run summary only, no config output.
Exit codes: 0 success, 1 input/error, 2 review needed.
`;

async function main() {
  const { values: v } = parseArgs({ options: {
    input: {type:'string'}, source:{type:'string'}, target:{type:'string'}, username:{type:'string'},
    mode:{type:'string',default:'mcp'}, format:{type:'string',default:'preserve'},
    output:{type:'string'}, stdout:{type:'boolean'}, 'allow-review':{type:'boolean'},
    'no-redact':{type:'boolean'}, help:{type:'boolean'}
  }});
  if(v.help){process.stdout.write(usage);return;}
  if(!v.input||!v.source||!v.target||!v.username) throw Error('Provide --input, --source, --target and --username (see --help).');
  if(v.output&&v.stdout) throw Error('Choose --output or --stdout, not both.');
  if(v.mode==='json'&&v.format!=='preserve') throw Error('Generic JSON mode supports only the preserve format.');
  const file=await open(v.input,'r');
  let input;
  try{
    const stat=await file.stat();
    if(!stat.isFile()||stat.size>MAX_BYTES) throw Error('Use a regular JSON file no larger than 256 KB.');
    const data=Buffer.alloc(MAX_BYTES+1);
    let offset=0;
    while(offset<data.length){
      const {bytesRead}=await file.read(data,offset,data.length-offset,offset);
      if(!bytesRead) break;
      offset+=bytesRead;
    }
    if(offset>MAX_BYTES) throw Error('Configuration exceeds the 256 KB limit.');
    input=new TextDecoder('utf-8',{fatal:true}).decode(data.subarray(0,offset));
  }finally{await file.close();}
  const r=convert(input,{source:v.source,target:v.target,username:v.username,mode:v.mode,format:v.format,redact:!v['no-redact']});
  const review=r.review||v['no-redact'];
  // Do not log paths, config content, or validation details containing input.
  process.stderr.write(`Portbridge: ${r.servers} servers, ${r.changes.length} changes, ${r.issues.filter(i=>i.level==='review').length} review items.\n`);
  for(const message of new Set([...r.changes,...r.issues].map(item=>item.message))) process.stderr.write(`- ${message}\n`);
  if(review&&!v['allow-review']){
    process.stderr.write('Review needed. Inspect the file with the browser converter before using --allow-review. No file written.\n');
    process.exitCode=2;return;
  }
  if(v.output) await writeFile(v.output,r.output+'\n',{flag:'wx',mode:0o600});
  else if(v.stdout) process.stdout.write(r.output+'\n');
  else process.stderr.write('Dry run complete. Use --output NEW_FILE or --stdout to export.\n');
}
main().catch(error=>{
  const known = /^(Provide --input|Choose --output|Generic JSON mode|Use a regular|Configuration exceeds)/.test(error.message);
  const io = error.code==='EEXIST'?'Output file already exists; choose a new filename.':error.code==='ENOENT'?'Input or output directory does not exist.':null;
  process.stderr.write('Portbridge: '+(io||(known?error.message:'Cannot process configuration; check options, file access, encoding and JSON. Use the browser converter for detailed validation.'))+'\n');
  process.exitCode=1;
});
