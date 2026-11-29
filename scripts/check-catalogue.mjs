import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorkspace,memoryStorage} from '../dist/core/workspace.js';
const data=JSON.parse(await readFile(new URL('../dist/data/catalogue.json',import.meta.url),'utf8'));
const workspace=createWorkspace({storage:memoryStorage()});
const deck=await workspace.createDeck({name:'Catalogue integration check'});
let added=0;
for(let i=0;i<data.entries.length;i+=500)added+=(await workspace.addCatalogueEntries(deck.id,data.entries.slice(i,i+500))).added.length;
assert.equal(added,data.entries.length,'Every published word/sense can be saved');
const repeated=await workspace.addCatalogueEntries(deck.id,data.entries.slice(0,500));
assert.equal(repeated.added.length,0,'Re-importing a course preserves entries');
const status=await workspace.catalogueProgress(data.entries);
assert.deepEqual([status.total,status.saved,status.started,status.known],[data.entries.length,data.entries.length,0,0]);
const saved=await workspace.listEntries();
for(const entry of data.entries){const row=saved.find(row=>row.catalogue_id===entry.id);assert.equal(row.example,entry.example);assert.equal(row.translation,entry.translation);assert.deepEqual(row.patterns,entry.patterns);}
console.log(`Verified ${added} catalogue entries through saving, retry and progress; no cloud data changed.`);
