// A file:// preview for visual QA when localhost is unavailable. Production stays modular.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
const root=new URL('../',import.meta.url),nonce=randomBytes(18).toString('base64');
const modules=['core/workspace.js','config.js','content.js','lib/ui.js','lib/cloud.js','catalogue.js','catalogue-view.js','views.js','app.js'];
const source=(await Promise.all(modules.map(async file=>(await readFile(new URL('dist/'+file,root),'utf8')).replace(/^import .+?;\r?\n/gm,'').replace(/^export /gm,'')))).join('\n;\n');
let html=await readFile(new URL('dist/index.html',root),'utf8');
const css=await readFile(new URL('dist/styles.css',root),'utf8');
html=html.replace("script-src 'self'",`script-src 'self' 'nonce-${nonce}'`)
  .replace('<link rel="stylesheet" href="./styles.css">',()=>`<style>${css}</style>`)
  .replace('<script type="module" src="./app.js"></script>',()=>`<script type="module" nonce="${nonce}">${source.replaceAll('</script','<\\/script')}</script>`)
  .replace(/  <link rel="(?:icon|manifest)"[^>]+>\r?\n/g,'');
await mkdir(new URL('.local/',root),{recursive:true});
await writeFile(new URL('.local/preview.html',root),html);
await writeFile(new URL('.local/preview-check.mjs',root),source);
console.log('Created .local/preview.html');
