import test from 'node:test';
import assert from 'node:assert/strict';
import { extractQuery, lookupWord } from '../dist/lib/dictionary.js';

const entries=[{word:'Deadline',meaning:'hạn chót',pos:'n',ipa:'/ˈdedlaɪn/',example:'The deadline is Friday.',translation:'Hạn chót là thứ Sáu.'},
  {word:'resolve',meaning:'giải quyết',pos:'v'}];
const api=[{word:'deadline',phonetic:'/ˈdɛdˌlaɪn/',meanings:[{partOfSpeech:'noun',definitions:[{definition:'A time limit.',example:'We met the deadline.'}]}]}];
const ok=body=>async()=>({ok:true,json:async()=>body});

test('hiểu câu hỏi tiếng Việt có chứa từ tiếng Anh, hoặc tra ngược nghĩa tiếng Việt', () => {
  assert.deepEqual(extractQuery('nghĩa của deadline là gì?'),{word:'deadline'});
  assert.deepEqual(extractQuery('take over'),{word:'take over'});
  assert.deepEqual(extractQuery('hạn chót'),{vi:'hạn chót'});
});

test('gộp nghĩa tiếng Việt và câu ví dụ từ kho với phiên âm, từ loại, định nghĩa từ API', async () => {
  const r=await lookupWord('deadline',entries,ok(api));
  assert.equal(r.ipa,'/ˈdɛdˌlaɪn/');
  assert.deepEqual(r.pos,['danh từ']);
  assert.equal(r.vietnamese[0].meaning,'hạn chót');
  assert.equal(r.vietnamese[0].example,'The deadline is Friday.');
  assert.deepEqual(r.definitions,[{pos:'noun',definition:'A time limit.',example:'We met the deadline.'}]);
});

test('mất mạng hoặc API không có từ vẫn trả nghĩa trong kho', async () => {
  const r=await lookupWord('resolve',entries,async()=>{throw new Error('offline');});
  assert.equal(r.offline,true);
  assert.equal(r.vietnamese[0].meaning,'giải quyết');
  assert.deepEqual(r.pos,['động từ']);
  const missing=await lookupWord('zzzz',entries,async()=>({ok:false}));
  assert.deepEqual([missing.vietnamese.length,missing.definitions.length],[0,0]);
});

test('tra ngược tiếng Việt không gọi API', async () => {
  const r=await lookupWord('hạn chót',entries,()=>{throw new Error('should not fetch');});
  assert.deepEqual((await lookupWord('han chot',entries,async()=>({ok:false}))).matches.map(m=>m.word),['Deadline']);
  assert.deepEqual(r.matches.map(m=>m.word),['Deadline']);
});
