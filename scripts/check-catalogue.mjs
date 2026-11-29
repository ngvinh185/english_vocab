import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWorkspace,memoryStorage} from '../dist/core/workspace.js';
const data=JSON.parse(await readFile(new URL('../dist/data/catalogue.json',import.meta.url),'utf8'));
const workspace=createWorkspace({storage:memoryStorage()});
await workspace.savePlan({track:'LR',target_score:900,current_score:0,daily_minutes:20,exam_date:new Date(Date.now()+90*86400000).toISOString().slice(0,10)});
const deck=await workspace.ensureCourseCatalogue(data.entries);
const added=(await workspace.listEntries(deck.id)).length;
assert.equal(added,data.entries.length,'Every published word/sense can be preloaded');
await workspace.ensureCourseCatalogue(data.entries);
assert.equal((await workspace.listEntries(deck.id)).length,added,'Reopening the course preserves entries');
const status=await workspace.catalogueProgress(data.entries);
assert.deepEqual([status.total,status.saved,status.started,status.known],[data.entries.length,data.entries.length,0,0]);
const saved=await workspace.listEntries();
for(const entry of data.entries){const row=saved.find(row=>row.catalogue_id===entry.id);assert.equal(row.example,entry.example);assert.equal(row.translation,entry.translation);assert.deepEqual(row.patterns,entry.patterns);}
console.log(`Verified ${added} catalogue entries through saving, retry and progress; no cloud data changed.`);
