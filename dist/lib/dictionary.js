// Word lookup for the chatbot and the context modal.
// Vietnamese meaning, example and translation come from the LexiLane catalogue; IPA, part of speech,
// English definitions and examples come from the free dictionaryapi.dev (no key; only the word is sent).
const POS_VI={noun:'danh từ',verb:'động từ',adjective:'tính từ',adverb:'trạng từ',pronoun:'đại từ',preposition:'giới từ',
  conjunction:'liên từ',interjection:'thán từ',determiner:'từ hạn định',n:'danh từ',v:'động từ',adj:'tính từ',adv:'trạng từ',prep:'giới từ'};
export const posLabel=pos=>POS_VI[String(pos||'').trim().toLowerCase().replace(/\.$/,'')]||String(pos||'').trim();
const fold=text=>String(text||'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').replace(/\s+/g,' ').trim();

/** "nghĩa của deadline là gì?" -> {word:'deadline'}; "hạn chót" -> {vi:'hạn chót'} */
export function extractQuery(text){
  const value=String(text||'').trim();
  if(!/[^\x20-\x7E]/.test(value))return {word:value.replace(/[?!.]+$/,'').trim()};
  // longest run of whitespace-separated pure-ASCII tokens: "nghĩa của take over là gì" -> "take over"
  const runs=value.replace(/[?!.,]/g,' ').split(/\s+/).reduce((all,token)=>{if(/^[A-Za-z][A-Za-z'’-]*$/.test(token))all.at(-1).push(token);else all.push([]);return all;},[[]]).map(run=>run.join(' ')).filter(Boolean);
  return runs.length?{word:runs.sort((a,b)=>b.length-a.length)[0]}:{vi:value.replace(/[?!.]+$/,'').trim()};
}

const byMeaning=(text,entries)=>{const q=fold(text);return q.length<2?[]:entries.filter(entry=>fold(entry.meaning).includes(q)).slice(0,8).map(({word,meaning,pos})=>({word,meaning,pos}));};

export async function lookupWord(text,entries=[],fetcher=fetch){
  const {word,vi}=extractQuery(text);
  if(vi)return {query:vi,matches:byMeaning(vi,entries)};
  if(!word||word.length>60)return {query:word,error:'Hãy gõ một từ hoặc cụm từ tiếng Anh.'};
  const key=fold(word);
  const vietnamese=entries.filter(entry=>fold(entry.word)===key).map(({meaning,pos,ipa,example,translation,topic,level})=>({meaning,pos,ipa,example,translation,topic,level}));
  let api=null,offline=false;
  try{const response=await fetcher('https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word),{signal:AbortSignal.timeout(10000)});if(response.ok)api=await response.json();}
  catch{offline=true;}
  const first=Array.isArray(api)?api:[];
  const definitions=first.flatMap(item=>(item.meanings||[]).flatMap(m=>(m.definitions||[]).slice(0,2).map(d=>({pos:m.partOfSpeech,definition:d.definition,example:d.example||''})))).slice(0,6);
  const ipa=first.map(item=>item.phonetic||(item.phonetics||[]).find(p=>p.text)?.text).find(Boolean)||vietnamese.find(v=>v.ipa)?.ipa||'';
  const pos=[...new Set([...first.flatMap(item=>(item.meanings||[]).map(m=>posLabel(m.partOfSpeech))),...vietnamese.map(v=>posLabel(v.pos)).filter(Boolean)])];
  // nothing found for an ASCII query: it may be Vietnamese typed without accents ("han chot")
  const matches=!vietnamese.length&&!definitions.length?byMeaning(word,entries):[];
  return {query:word,word:first[0]?.word||word,ipa,pos,vietnamese,definitions,offline,matches};
}
