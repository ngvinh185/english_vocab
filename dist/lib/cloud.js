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
  return {
    async read(table) {
      ensure(table);const rows=[];
      for(let start=0;;start+=500){const page=result(await client.from(table).select('*').eq(table==='profiles'?'id':'user_id',userId).order('id').range(start,start+499))||[];rows.push(...page);if(page.length<500)return rows;}
    },
    async put(table,input) {
      ensure(table);
      const row={...input,...(table==='profiles'?{id:userId}:{user_id:userId})};
      return result(await client.from(table).upsert(row,{onConflict:'id'}).select().single());
    },
    async remove(table,id) { ensure(table); result(await client.from(table).delete().eq('id',id).eq(table==='profiles'?'id':'user_id',userId)); },
    async recordReview(event,state) { return result(await client.rpc('record_review',{p_event:event,p_state:state})); }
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
    const result=await mammoth.extractRawText({arrayBuffer:buffer});
    if(!result.value.trim())throw new Error('File không có văn bản có thể trích xuất.');
    return {text:result.value,format:'text',name:file.name};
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
    const lines=[];
    for(let page=1;page<=document.numPages;page++) {
      onProgress(`Đang đọc trang ${page}/${document.numPages}…`);
      const content=await (await document.getPage(page)).getTextContent();
      let line='',lastY=null;
      for(const item of content.items) if('str' in item) {
        if(lastY!==null&&Math.abs(item.transform[5]-lastY)>4&&line.trim()){lines.push(line);line='';}
        line+=(line?'\t':'')+item.str;lastY=item.transform[5];
        if(item.hasEOL){lines.push(line);line='';lastY=null;}
      }
      if(line.trim())lines.push(line);
    }
    const text=lines.join('\n');
    if(!text.trim())throw new Error('PDF dạng scan không có lớp chữ. Web không dùng OCR; hãy dán hoặc nhập từ thủ công.');
    return {text,format:'text',name:file.name};
  } finally { await loadingTask.destroy(); }
}

export async function exportExcel(rows,name) {
  const XLSX=await loadScript('https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js','XLSX');
  const book=XLSX.utils.book_new(); XLSX.utils.book_append_sheet(book,XLSX.utils.json_to_sheet(rows),'Vocabulary');
  XLSX.writeFile(book,name+'.xlsx');
}
