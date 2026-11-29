import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorkspace, memoryStorage} from '../dist/core/workspace.js';

const catalogue=JSON.parse(await readFile(new URL('../data/prep/catalogue.unreviewed.json',import.meta.url),'utf8'));
const workspace=createWorkspace({storage:memoryStorage()});
const deck=await workspace.createDeck({name:'PREP import verification'});
let imported=0;
for(let batch=1;imported<catalogue.length;batch++){
  const text=await readFile(new URL(`../data/prep/vocabulary.batch-${batch}.csv`,import.meta.url),'utf8');
  const rows=await workspace.previewImport({deckId:deck.id,text,format:'csv'});
  assert.ok(rows.length>0&&rows.length<=500);
  assert.ok(rows.every(row=>row.valid&&!row.duplicate));
  assert.ok(rows.every(row=>row.tags.includes('unreviewed')&&row.context.includes('https://prepedu.com/')));
  imported+=(await workspace.importEntries(deck.id,rows)).length;
}
assert.equal(imported,catalogue.length);
const saved=await workspace.listEntries(deck.id);
assert.deepEqual(saved.map(e=>[e.word,e.meaning,e.ipa,e.pos]),catalogue.map(e=>[e.word,e.meaning,e.ipa,e.pos]));
console.log(`Verified ${imported} sourced entries through the app import interface; no cloud data changed.`);
