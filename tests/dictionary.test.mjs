import test from 'node:test';
import assert from 'node:assert/strict';
import { extractQuery, lookupWord, parseViWiktionary } from '../dist/lib/dictionary.js';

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

const WIKI=`{{-eng-}}
{{-pron-}}
* IPA: {{IPA-old|/.ˌlɑɪn/}}
{{-noun-}}
'''deadline'''  /.ˌlɑɪn/
# [[đường|Đường]] [[giới hạn]] [[không]] [[được]] [[vượt qua]].
# [[hạn|Hạn]] [[cuối cùng]] (trả tiền, rút quân... ); [[thời hạn]] [[cuối cùng]].
#: ''to meet a '''deadline''''' — kịp thời hạn
# {{term|từ Mỹ, nghĩa Mỹ}} [[đường|Đường]] [[giới hạn]] [[trong]] [[sân]] [[nhà tù]].
{{-ref-}}
{{R:FVDP}}
{{-fra-}}
{{-noun-}}
# không phải tiếng Anh`;

test('lấy nghĩa tiếng Việt từ Wiktionary, chỉ phần tiếng Anh, bỏ câu ví dụ và phiên âm', () => {
  assert.deepEqual(parseViWiktionary(WIKI),[
    {pos:'danh từ',meaning:'Đường giới hạn không được vượt qua'},
    {pos:'danh từ',meaning:'Hạn cuối cùng (trả tiền, rút quân...); thời hạn cuối cùng'},
    {pos:'danh từ',meaning:'(từ Mỹ, nghĩa Mỹ) Đường giới hạn trong sân nhà tù'}
  ]);
});

test('từ chưa có trong kho: nghĩa từ Wiktionary, phiên âm và ví dụ vẫn từ dictionaryapi', async () => {
  const fetcher=async url=>({ok:true,json:async()=>url.includes('wiktionary')?{parse:{wikitext:WIKI}}:api});
  const r=await lookupWord('deadline',[],fetcher);
  assert.equal(r.ipa,'/ˈdɛdˌlaɪn/');
  assert.equal(r.wiktionary.length,3);
  assert.equal(r.definitions[0].example,'We met the deadline.');
  const known=await lookupWord('deadline',entries,async url=>{assert.ok(!url.includes('wiktionary'));return {ok:true,json:async()=>api};});
  assert.deepEqual(known.wiktionary,[]);
});

test('a catalogue word is shown before the dictionary answers', async () => {
  let release;const slow=()=>new Promise(resolve=>{release=()=>resolve({ok:true,json:async()=>api});});
  const partials=[];
  const done=lookupWord('deadline',entries,slow,result=>partials.push(result));
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(partials.length,1);
  assert.equal(partials[0].vietnamese[0].meaning,'hạn chót');
  assert.equal(partials[0].pending,true);
  release();
  const full=await done;
  assert.equal(full.definitions[0].definition,'A time limit.');
  assert.ok(!full.pending);
});

test('looking up the same word again does not call the dictionary again', async () => {
  let calls=0;const counting=async()=>{calls++;return {ok:true,json:async()=>api};};
  await lookupWord('deadline',entries,counting);
  const again=await lookupWord('Deadline',entries,counting);
  assert.equal(calls,1);
  assert.equal(again.definitions[0].definition,'A time limit.');
});

test('a failed request is retried on the next lookup', async () => {
  let calls=0;const flaky=async()=>{calls++;if(calls===1)throw new Error('offline');return {ok:true,json:async()=>api};};
  assert.equal((await lookupWord('deadline',entries,flaky)).offline,true);
  assert.equal((await lookupWord('deadline',entries,flaky)).offline,false);
});
