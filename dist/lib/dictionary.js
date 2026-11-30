// Word lookup for the chatbot and the context modal.
// Vietnamese meaning: the LexiLane catalogue first, else Vietnamese Wiktionary (vi.wiktionary.org, CC BY-SA; meanings only).
// IPA, part of speech, English definitions and examples: the free dictionaryapi.dev. No keys; only the word is sent.
const POS_VI={noun:'danh từ',verb:'động từ',adjective:'tính từ',adverb:'trạng từ',pronoun:'đại từ',preposition:'giới từ',
  conjunction:'liên từ',interjection:'thán từ',determiner:'từ hạn định',n:'danh từ',v:'động từ',adj:'tính từ',adv:'trạng từ',prep:'giới từ',
  'noun phrase':'cụm danh từ','verb phrase':'cụm động từ','phrasal verb':'cụm động từ','phrase':'cụm từ','prepositional phrase':'cụm giới từ','adverb phrase':'cụm trạng từ'};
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

const WIKI_POS={noun:'danh từ',verb:'động từ','tr-verb':'ngoại động từ','intr-verb':'nội động từ',adj:'tính từ',adv:'trạng từ',
  prep:'giới từ',conj:'liên từ',pronoun:'đại từ',intj:'thán từ',phrase:'cụm từ',idiom:'thành ngữ',abbr:'viết tắt'};
// 3-letter section headers that are not language codes
const WIKI_SECTIONS=new Set(['adj','adv','ref','syn','ant','rel','drv','der','see']);
const cleanWiki=text=>text.replace(/\{\{term\|([^}|]+)\}\}/g,'($1)').replace(/\{\{[^}]*\}\}/g,'').replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g,'$1')
  .replace(/'{2,}/g,'').replace(/<[^>]+>/g,'').replace(/\s+([,.;)])/g,'$1').replace(/\(\s+/g,'(').replace(/^[\s,.;]+|[\s,;]+$/g,'').replace(/([^.])\.$/,'$1').replace(/\s+/g,' ').trim();

/** Vietnamese Wiktionary wikitext -> [{pos, meaning}] from the English ({{-eng-}}) section only; examples are ignored. */
export function parseViWiktionary(wikitext){
  const out=[];let inEnglish=false,pos='';
  for(const line of String(wikitext||'').split('\n')){
    const header=line.trim().match(/^\{\{-([a-z-]+)-\}\}$/);
    if(header){
      const name=header[1];
      if(name==='eng'){inEnglish=true;continue;}
      if(inEnglish&&/^[a-z]{3}$/.test(name)&&!WIKI_SECTIONS.has(name))break; // next language
      if(name in WIKI_POS)pos=WIKI_POS[name];
      continue;
    }
    if(inEnglish&&/^#(?![:*#])/.test(line)){const meaning=cleanWiki(line.slice(1));if(meaning)out.push({pos,meaning});}
  }
  return out.slice(0,8);
}

const byMeaning=(text,entries)=>{const q=fold(text);return q.length<2?[]:entries.filter(entry=>fold(entry.meaning).includes(q)).slice(0,8).map(({word,meaning,pos})=>({word,meaning,pos}));};
const getJson=async(fetcher,url)=>{const response=await fetcher(url,{signal:AbortSignal.timeout(10000)});return response.ok?response.json():null;};
// One cache per fetcher: repeat lookups skip the network; failed requests are dropped so they retry.
// shortcut: grows for the whole page session, add a size cap if lookups ever reach the thousands.
const caches=new WeakMap();
const cachedJson=(fetcher,url)=>{let cache=caches.get(fetcher);if(!cache)caches.set(fetcher,cache=new Map());if(!cache.has(url))cache.set(url,getJson(fetcher,url).catch(error=>{cache.delete(url);throw error;}));return cache.get(url);};

export async function lookupWord(text,entries=[],fetcher=fetch,onPartial=()=>{}){
  const {word,vi}=extractQuery(text);
  if(vi)return {query:vi,matches:byMeaning(vi,entries)};
  if(!word||word.length>60)return {query:word,error:'Hãy gõ một từ hoặc cụm từ tiếng Anh.'};
  const key=fold(word);
  const vietnamese=entries.filter(entry=>fold(entry.word)===key).map(({meaning,pos,ipa,example,translation,topic,level})=>({meaning,pos,ipa,example,translation,topic,level}));
  // The catalogue already has the meaning: show it now, add IPA and English definitions when the API answers.
  if(vietnamese.length)onPartial({query:word,word,ipa:vietnamese.find(v=>v.ipa)?.ipa||'',pos:[...new Set(vietnamese.map(v=>posLabel(v.pos)).filter(Boolean))],vietnamese,wiktionary:[],definitions:[],offline:false,matches:[],pending:true});
  const [api,wiki]=await Promise.allSettled([
    cachedJson(fetcher,'https://api.dictionaryapi.dev/api/v2/entries/en/'+encodeURIComponent(word.toLowerCase())),
    vietnamese.length?null:cachedJson(fetcher,'https://vi.wiktionary.org/w/api.php?action=parse&prop=wikitext&format=json&formatversion=2&redirects=1&origin=*&page='+encodeURIComponent(word.toLowerCase()))
  ]);
  const offline=api.status==='rejected';
  const first=Array.isArray(api.value)?api.value:[];
  const wiktionary=vietnamese.length?[]:parseViWiktionary(wiki.value?.parse?.wikitext);
  const definitions=first.flatMap(item=>(item.meanings||[]).flatMap(m=>(m.definitions||[]).slice(0,2).map(d=>({pos:m.partOfSpeech,definition:d.definition,example:d.example||''})))).slice(0,6);
  const ipa=first.map(item=>item.phonetic||(item.phonetics||[]).find(p=>p.text)?.text).find(Boolean)||vietnamese.find(v=>v.ipa)?.ipa||'';
  const pos=[...new Set([...first.flatMap(item=>(item.meanings||[]).map(m=>posLabel(m.partOfSpeech))),...vietnamese.map(v=>posLabel(v.pos)).filter(Boolean)])];
  // nothing found for an ASCII query: it may be Vietnamese typed without accents ("han chot")
  const matches=!vietnamese.length&&!definitions.length&&!wiktionary.length?byMeaning(word,entries):[];
  return {query:word,word:first[0]?.word||word,ipa,pos,vietnamese,wiktionary,definitions,offline,matches};
}
