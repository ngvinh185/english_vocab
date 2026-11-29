import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
async function files(dir){const entries=await readdir(path.join(root,dir),{withFileTypes:true});const groups=await Promise.all(entries.map(entry=>entry.isDirectory()?files(path.join(dir,entry.name)):[path.join(dir,entry.name)]));return groups.flat();}
for(const file of [...await files('dist'),...await files('scripts')].filter(file=>/\.m?js$/.test(file))){const result=spawnSync(process.execPath,['--check',file],{cwd:root,encoding:'utf8'});if(result.status!==0){process.stderr.write(result.stderr||result.error?.message||'Syntax check failed');process.exit(1);}}
const result=spawnSync(process.execPath,['--test','tests/workspace.test.mjs'],{cwd:root,stdio:'inherit'});
if(result.status!==0)process.exit(result.status||1);
const rendered=spawnSync(process.execPath,['scripts/render-smoke.mjs'],{cwd:root,stdio:'inherit'});
if(rendered.status!==0)process.exit(rendered.status||1);
console.log('JavaScript syntax checks passed.');
