import { CONFIG } from '../config.js';

const loaded = new Map();
export function loadScript(url, globalName) {
  if (globalThis[globalName]) return Promise.resolve(globalThis[globalName]);
  if (!loaded.has(url)) loaded.set(url,new Promise((resolve,reject) => {
    const script=document.createElement('script'); script.src=url; script.async=true;
    const timeout=setTimeout(()=>{script.remove();loaded.delete(url);reject(new Error('Không tải được thư viện. Kiểm tra mạng rồi thử lại.'));},18000);
    script.onload=()=>{clearTimeout(timeout);resolve(globalThis[globalName]);};
    script.onerror=()=>{clearTimeout(timeout);loaded.delete(url);reject(new Error('Không tải được thư viện. Kiểm tra mạng rồi thử lại.'));};
    document.head.append(script);
  }));
  return loaded.get(url);
}

let clientPromise;
export async function getCloud() {
  if (!clientPromise) clientPromise=loadScript(`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@${CONFIG.versions.supabase}/dist/umd/supabase.js`,'supabase')
    .then(sdk=>sdk.createClient(CONFIG.supabaseUrl,CONFIG.publishableKey,{auth:{flowType:'pkce',detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}}))
    .catch(error=>{clientPromise=null;throw error;});
  return clientPromise;
}

const tables = new Set(['decks','entries','review_states','review_events','plans','submissions','drafts','profiles','content_reports']);
export function cloudStorage(client,userId) {
  const ensure=table=>{if(!tables.has(table))throw new Error('Dữ liệu không được hỗ trợ.');};
  const result=({data,error})=>{if(error)throw new Error(error.code==='23505'?'Mục này đã có. Hãy kiểm tra dữ liệu trùng.':error.message);return data;};
  const fetchAll=async table=>{const rows=[];
    for(let start=0;;start+=500){const page=result(await client.from(table).select('*').eq(table==='profiles'?'id':'user_id',userId).order('id').range(start,start+499))||[];rows.push(...page);if(page.length<500)return rows;}};
  // One refresh reads the same tables many times; share each read until something writes to that table.
  // Kept for 30 s at most so changes made on another device still show up.
  const cache=new Map(),forget=(...names)=>names.forEach(name=>cache.delete(name));
  // Realtime echoes our own writes back; ignore events this soon after a write from this tab.
  let wroteAt=0;const wrote=(...names)=>{wroteAt=Date.now();forget(...names);};
  return {
    async read(table) {
      ensure(table);
      const hit=cache.get(table);
      if(!hit||Date.now()-hit.at>30000)cache.set(table,{at:Date.now(),rows:fetchAll(table).catch(error=>{forget(table);throw error;})});
      return (await cache.get(table).rows).map(row=>({...row}));
    },
    async put(table,input) {
      ensure(table);
      const row={...input,...(table==='profiles'?{id:userId}:{user_id:userId})};
      forget(table);try{return result(await client.from(table).upsert(row,{onConflict:'id'}).select().single());}finally{wrote(table);}
    },
    async remove(table,id) { ensure(table); forget(table); try{result(await client.from(table).delete().eq('id',id).eq(table==='profiles'?'id':'user_id',userId));}finally{wrote(table);} },
    async recordReview(event,state) { try{return result(await client.rpc('record_review',{p_event:event,p_state:state}));}finally{wrote('review_events','review_states');} },
    // Live updates from other devices. Supabase cannot filter DELETE events by user, so deletes
    // show up on the next tab focus instead, which also catches anything missed while the socket was down.
    watch(onChange) {
      let timer;
      const later=()=>{cache.clear();clearTimeout(timer);timer=setTimeout(onChange,400);};
      const changed=()=>{if(Date.now()-wroteAt>2000)later();};
      const wake=()=>{if(document.visibilityState==='visible')later();};
      const channel=client.channel('lexilane-'+userId);
      for(const table of ['decks','entries','review_states','plans','submissions','drafts','profiles'])
        channel.on('postgres_changes',{event:'*',schema:'public',table,filter:(table==='profiles'?'id':'user_id')+'=eq.'+userId},changed);
      channel.subscribe();
      globalThis.document?.addEventListener('visibilitychange',wake);
      return ()=>{clearTimeout(timer);globalThis.document?.removeEventListener('visibilitychange',wake);client.removeChannel(channel);};
    },
    async seedCourse(level,items){try{return result(await client.rpc('seed_course_catalogue',{p_level:level,p_items:items}));}finally{wrote('decks','entries');}}
  };
}

export async function extractFile(file,onProgress=()=>{}) {
  if(file.size>CONFIG.maxFileBytes) throw new Error('File tối đa 10 MB. Hãy chia nhỏ rồi nhập lại.');
  const ext=file.name.split('.').pop().toLowerCase();
  if(!['pdf','docx','csv','txt','tsv','xlsx','xls'].includes(ext))throw new Error('Chọn PDF, DOCX, CSV, Excel hoặc TXT.');
  onProgress('Đang đọc '+file.name+'…');
  if(['csv','txt','tsv'].includes(ext)) return {text:await file.text(),format:ext==='csv'||ext==='tsv'?'csv':'text',name:file.name};
  const buffer=await file.arrayBuffer();
  if(ext==='docx') {
    const mammoth=await loadScript(`https://cdn.jsdelivr.net/npm/mammoth@${CONFIG.versions.mammoth}/mammoth.browser.min.js`,'mammoth');
    const result=await mammoth.convertToHtml({arrayBuffer:buffer},{externalFileAccess:false,includeEmbeddedStyleMap:false});
    // Read text from an inert document; never insert file-provided HTML into the app.
    const parsed=new DOMParser().parseFromString(result.value,'text/html');
    const tables=[...parsed.querySelectorAll('table')].filter(table=>!table.parentElement.closest('table'));
    if(tables.length){
      const sheets=tables.map((table,index)=>{
        const rows=[],spans=[];
        for(const tr of [...table.querySelectorAll('tr')].filter(tr=>tr.closest('table')===table).slice(0,5001)){
          const row=[];let column=0;
          const carry=()=>{while(spans[column]?.remaining>0){row[column]=spans[column].text;spans[column].remaining--;column++;}};
          for(const cell of tr.children){
            if(!['TD','TH'].includes(cell.tagName))continue;carry();
            const text=cell.textContent.trim(),width=Math.max(1,Math.min(100,Number(cell.getAttribute('colspan'))||1)),height=Math.max(1,Math.min(5001,Number(cell.getAttribute('rowspan'))||1));
            for(let n=0;n<width;n++){row[column]=n===0?text:'';if(height>1)spans[column]={text:row[column],remaining:height-1};column++;}
          }
          while(column<spans.length){if(spans[column]?.remaining>0){row[column]=spans[column].text;spans[column].remaining--;}else row[column]??='';column++;}
          if(row.some(text=>String(text||'').trim()))rows.push(row);
        }
        return {name:'Bảng '+(index+1),rows};
      }).filter(sheet=>sheet.rows.length);
      if(sheets.length)return {rows:sheets[0].rows,sheets,name:file.name};
    }
    const text=[...parsed.querySelectorAll('p')].map(node=>node.textContent).join('\n');
    if(!text.trim())throw new Error('File không có văn bản có thể trích xuất.');
    return {text,format:'text',name:file.name};
  }
  if(['xlsx','xls'].includes(ext)) {
    const XLSX=await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','XLSX');
    const book=XLSX.read(buffer,{type:'array',cellFormula:false,cellHTML:false,sheetRows:5001});
    const sheets=book.SheetNames.map(name=>({name,rows:XLSX.utils.sheet_to_json(book.Sheets[name],{header:1,defval:'',raw:false})}));
    return {rows:sheets[0]?.rows||[],sheets,name:file.name};
  }
  const pdf=await import(`https://cdn.jsdelivr.net/npm/pdfjs-dist@${CONFIG.versions.pdf}/build/pdf.mjs`);
  pdf.GlobalWorkerOptions.workerSrc=`https://cdn.jsdelivr.net/npm/pdfjs-dist@${CONFIG.versions.pdf}/build/pdf.worker.mjs`;
  const loadingTask=pdf.getDocument({data:new Uint8Array(buffer),isEvalSupported:false});
  let document;
  try { document=await loadingTask.promise; }
  catch(error) { await loadingTask.destroy().catch(()=>{});throw new Error(error.name==='PasswordException'?'PDF có mật khẩu. Hãy dùng bản đã mở khóa.':'Không mở được PDF. Hãy kiểm tra file hoặc dán văn bản bên dưới.'); }
  try {
    if(document.numPages>100)throw new Error('Mỗi lần nhập tối đa 100 trang. Hãy chia nhỏ PDF.');
    const lines=[],tableRows=[];let tableLayout=null;
    for(let page=1;page<=document.numPages;page++) {
      onProgress(`Đang đọc trang ${page}/${document.numPages}…`);
      const content=await (await document.getPage(page)).getTextContent();
      const pageLines=[];
      for(const item of content.items.filter(item=>'str' in item&&item.str.trim())){
        const y=item.transform[5];let line=pageLines.find(line=>Math.abs(line.y-y)<=3);
        if(!line){line={y,items:[]};pageLines.push(line);}line.items.push(item);
      }
      for(const line of pageLines.sort((a,b)=>b.y-a.y)){
        const items=line.items.sort((a,b)=>a.transform[4]-b.transform[4]),groups=[];
        for(const item of items){
          const x=item.transform[4],previous=groups.at(-1);
          if(previous&&x-previous.right<14){previous.text+=' '+item.str;previous.right=x+item.width;}
          else groups.push({text:item.str,left:x,right:x+item.width});
        }
        const normalized=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[._:]/g,'').trim();
        const labels=groups.map(group=>normalized(group.text));
        const isHeader=labels.some(text=>['word','term','tu moi','tu vung','vocabulary','english'].includes(text))&&labels.some(text=>['meaning','nghia','nghia cua tu','pos','tu loai','ipa','phien am','pronunciation','part of speech'].includes(text));
        if(isHeader){
          tableLayout=groups.map(group=>({name:group.text,center:(group.left+group.right)/2}));
          if(!tableRows.length)tableRows.push(tableLayout.map(group=>group.name));
          continue;
        }
        if(tableLayout){
          const row=tableLayout.map(()=>''),ends=tableLayout.map(()=>null);
          for(const item of items){
            let column=0;while(column<tableLayout.length-1&&item.transform[4]>(tableLayout[column].center+tableLayout[column+1].center)/2)column++;
            row[column]+=(row[column]&&item.transform[4]-(ends[column]??item.transform[4])>2?' ':'')+item.str;
            ends[column]=item.transform[4]+item.width;
          }
          tableRows.push(row);
        }
        lines.push(groups.map(group=>group.text).join('\t'));
      }
    }
    const text=lines.join('\n');
    if(!text.trim()&&!tableRows.length)throw new Error('PDF dạng scan không có lớp chữ. Web không dùng OCR; hãy dán hoặc nhập từ thủ công.');
    return tableRows.length?{rows:tableRows,name:file.name}:{text,format:'text',name:file.name};
  } finally { await loadingTask.destroy(); }
}

export async function exportExcel(rows,name) {
  const XLSX=await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','XLSX');
  const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet(rows),'Vocabulary');
  XLSX.writeFile(book,name+'.xlsx');
}
