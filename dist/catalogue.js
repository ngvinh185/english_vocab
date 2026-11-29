export const TARGET_LEVELS=[350,550,750,900];
export const levelLabel=level=>level===900?'900+':String(level);
export function targetLevel(score=550){return TARGET_LEVELS.find(level=>level>=Number(score))||900;}
export function courseEntries(entries,level=550){return entries.filter(entry=>entry.level<=targetLevel(level));}
export function catalogueMatches(entry,{query='',topic='',part=''}={}){
  return (!topic||entry.topic===topic)&&(!part||(entry.parts||[]).includes(Number(part)))&&
    [entry.word,entry.meaning,...(entry.collocations||[])].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}
let loading;
export function loadCatalogue(){
  return loading ||= fetch('./data/catalogue.json').then(response=>{if(!response.ok)throw new Error('Chưa tải được kho từ. Thử tải lại trang.');return response.json();})
    .then(data=>{if(!Array.isArray(data.entries)||data.entries.some(e=>!e.id||!e.word||!e.meaning||e.reviewStatus!=='source'&&(!e.example||!e.translation)||!TARGET_LEVELS.includes(e.level)))throw new Error('Kho từ chưa sẵn sàng.');return data;})
    .catch(error=>{loading=null;throw error;});
}
