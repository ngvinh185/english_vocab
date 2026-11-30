import { planSpeech } from './speech.js';
export const escape =value => String(value ?? '').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
export const e=escape;
const paths={mail:'M3 5h18v14H3z M3 6l9 7 9-7',lock:'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',home:'M3 10 12 3l9 7v10H3z M9 20v-7h6v7',book:'M3 4h6a4 4 0 0 1 3 2 4 4 0 0 1 3-2h6v16h-6a4 4 0 0 0-3 1 4 4 0 0 0-3-1H3z M12 6v15',route:'M5 6a2 2 0 1 0 0 .1 M19 18a2 2 0 1 0 0 .1 M7 6h8a4 4 0 0 1 0 8H9a4 4 0 0 0 0 4h8',cards:'M8 3h13v16H8z M4 6H2v15h14v-1',spark:'m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z',chart:'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',clock:'M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',arrow:'M4 12h15 M14 6l6 6-6 6',plus:'M12 5v14 M5 12h14',upload:'M12 16V3 M7 8l5-5 5 5 M4 14v7h16v-7',file:'M14 2H4v20h16V8z M14 2v6h6 M8 13h8 M8 17h5',search:'M21 21l-6-6 M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',sound:'M3 9h4l5-5v16l-5-5H3z M16 8a6 6 0 0 1 0 8 M19 5a10 10 0 0 1 0 14',check:'m5 12 4 4L19 6',close:'m6 6 12 12 M6 18 18 6',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M9 3h6l1 4 4 1v7l-4 1-1 5H9l-1-5-4-1V8l4-1z',users:'M8 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M1 21v-3a6 6 0 0 1 12 0v3 M17 4a4 4 0 0 1 0 8 M17 15a6 6 0 0 1 6 6',flag:'M5 22V3h14l-3 5 3 5H5',moon:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11',sun:'M12 3v2 M12 19v2 M3 12h2 M19 12h2 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',chevron:'m9 5 7 7-7 7',logout:'M9 4H3v16h6 M10 12h11 M17 8l4 4-4 4',mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3 M8 22h8',pen:'m15 3 6 6-12 12H3v-6z M12 6l6 6',trash:'M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',download:'M12 3v13 M7 11l5 5 5-5 M4 18v3h16v-3',menu:'M3 6h18 M3 12h18 M3 18h18',play:'m8 4 13 8-13 8z',target:'M20 12a8 8 0 1 1-8-8 M16 12a4 4 0 1 1-4-4 M12 12l9-9 M16 3h5v5'};
export const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.spark}"/></svg>`;
export const button=(label,action,cls='primary',extra='')=>`<button class="btn ${cls}" data-action="${action}" ${extra}>${label}</button>`;
export const empty=(title,text,action='')=>`<div class="empty"><div class="empty-icon">${icon('book')}</div><h3>${e(title)}</h3><p>${e(text)}</p>${action}</div>`;
export const label=(text,input)=>`<label class="field"><span>${e(text)}</span>${input}</label>`;
export function videoExamples(word){
  const text=String(word||'').trim().replace(/\s*\((?:phr\s*v|phrasal\s*verb|n|v|adj|adv|prep|noun|verb)\.?\)\s*$/i,'');if(!text)return '';
  const query=encodeURIComponent(text).replace(/'/g,'%27');
  return `<section class='video-examples'><a class='btn outline' href='https://youglish.com/pronounce/${query}/english' target='_blank' rel='noopener noreferrer'>${icon('play')}Tìm ví dụ video ${icon('arrow')}</a><p class='muted small'>Mở YouGlish để tìm video có phụ đề chứa từ / cụm này. Kết quả do YouGlish cung cấp, có thể chưa có video phù hợp.</p></section>`;
}
export function speak(text,rate=0.88) {
  if(!('speechSynthesis'in window))throw new Error('Trình duyệt này chưa hỗ trợ đọc.');
  speechSynthesis.cancel();
  const voices=speechSynthesis.getVoices();
  // Chrome loads its voice list after the page; wait once instead of falling back to a robotic default.
  if(!voices.length){speechSynthesis.addEventListener('voiceschanged',()=>speak(text,rate),{once:true});return;}
  for(const step of planSpeech(text,voices)){const utterance=new SpeechSynthesisUtterance(step.text);utterance.lang=step.voice?.lang||'en-US';utterance.rate=rate;if(step.voice)utterance.voice=step.voice;speechSynthesis.speak(utterance);}
}
export function download(content,name,type='text/csv;charset=utf-8') {const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export const safeCell=value=>{const text=String(value??'');return '"'+(/^[=+@\-\t\r]/.test(text)?"'"+text:text).replaceAll('"','""')+'"';};
export const dateLabel=value=>new Date(value).toLocaleDateString('vi-VN',{day:'numeric',month:'short'});
