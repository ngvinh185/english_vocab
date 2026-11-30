import {courseEntries,targetLevel,levelLabel} from '../catalogue.js';
import { checkAnswer } from './study.js';

export function memoryStorage(seed = {}, onChange = () => {}) {
  const data = structuredClone(seed);
  return {
    async read(table) { return structuredClone(data[table] || []); },
    async put(table, row) {
      data[table] ||= [];
      const index = data[table].findIndex(item => item.id === row.id);
      if (index < 0) data[table].push(structuredClone(row));
      else data[table][index] = structuredClone(row);
      await onChange(structuredClone(data));
      return structuredClone(row);
    },
    async remove(table, id) { data[table] = (data[table] || []).filter(row => row.id !== id); await onChange(structuredClone(data)); },
    async seedCourse(level,items,at){
      data.decks||=[];data.entries||=[];
      const name='TOEIC · Mục tiêu '+levelLabel(level);
      let deck=data.decks.find(row=>row.course_level===level)||data.decks.find(row=>row.name===name);
      if(!deck){deck={id:crypto.randomUUID(),name,description:'Bộ từ riêng của lộ trình, học theo chủ đề.',is_shared:false,course_level:level,created_at:at};data.decks.push(deck);}
      deck.course_level=level;
      const existing=data.entries.filter(row=>row.deck_id===deck.id),sourceIds=new Map(existing.map(row=>[row.catalogue_id,row])),pairs=new Set(existing.map(row=>normalize(row.word)+'|'+normalize(row.meaning)));
      for(const item of items){
        const key=normalize(item.word)+'|'+normalize(item.meaning);
        const saved=sourceIds.get(item.catalogue_id);
        const correction=item.source_correction,oldKey=correction?normalize(correction.word)+'|'+normalize(correction.meaning):null;
        const previous=item.example_correction;
        const untouchedExample=previous?.example&&previous?.translation&&saved?.example===previous.example&&saved?.translation===previous.translation;
        if(saved&&(!saved.example?.trim()&&!saved.translation?.trim()||untouchedExample)&&item.example?.trim()&&item.translation?.trim()){
          const savedKey=normalize(saved.word)+'|'+normalize(saved.meaning);
          if(savedKey===key||savedKey===oldKey){
            if(savedKey!==key&&pairs.has(key))continue;
            if(savedKey===oldKey){
              pairs.delete(savedKey);saved.word=item.word;saved.meaning=item.meaning;pairs.add(key);
              if(normalize(saved.pos)===normalize(correction.pos))saved.pos=item.pos;
              if(normalize(saved.ipa)===normalize(correction.ipa))saved.ipa=item.ipa;
              if(JSON.stringify(saved.patterns||[])===JSON.stringify(correction.patterns))saved.patterns=structuredClone(item.patterns||[]);
            }
            saved.example=item.example;saved.translation=item.translation;
          }
        }
        if(sourceIds.has(item.catalogue_id)||pairs.has(key))continue;
        const {source_correction,example_correction,...content}=structuredClone(item);
        const added={...content,id:crypto.randomUUID(),deck_id:deck.id,created_at:at};sourceIds.set(item.catalogue_id,added);pairs.add(key);
        data.entries.push(added);
      }
      await onChange(structuredClone(data));return structuredClone(deck);
    },
    async recordReview(event, state) {
      data.review_events ||= []; data.review_states ||= [];
      if (!data.review_events.some(row => row.id === event.id)) {
        data.review_events.push(structuredClone(event));
        data.review_states = data.review_states.filter(row => row.id !== state.id).concat(structuredClone(state));
        await onChange(structuredClone(data));
      }
      return structuredClone(data.review_states.find(row => row.id === state.id));
    }
  };
}

export function createWorkspace({ storage, now = () => new Date() }) {
  const stamp = () => now().toISOString();
  const workspace = {
    async createDeck({ name, description = '' }) {
      if (!String(name || '').trim()) throw new Error('Nhập tên bộ từ.');
      return storage.put('decks', { id: crypto.randomUUID(), name: name.trim(), description, is_shared: false, created_at: stamp() });
    },
    async listDecks() { return storage.read('decks'); },
    async saveEntry(input) {
      if(!(await workspace.listDecks()).some(deck=>deck.id===input.deck_id))throw new Error('Chọn một bộ từ của bạn trước khi lưu.');
      const patterns=input.patterns||[];
      if(!Array.isArray(patterns)||patterns.length>30||patterns.some(pattern=>!pattern||typeof pattern!=='object'||((pattern.form||pattern.meaning)&&(!String(pattern.form||'').trim()||!String(pattern.meaning||'').trim()))))throw new Error('Mỗi cấu trúc cần có mẫu và nghĩa; tối đa 30 mẫu.');
      const word = String(input.word || '').normalize('NFC').trim(), meaning = String(input.meaning || '').normalize('NFC').trim();
      if (!word || !meaning) throw new Error('Nhập đủ từ và nghĩa trước khi lưu.');
      if (word.length > 160 || meaning.length > 2000) throw new Error('Từ hoặc nghĩa vượt độ dài cho phép.');
      const entries = await workspace.listEntries(input.deck_id);
      if (entries.some(entry => entry.id !== input.id && normalize(entry.word) === normalize(word) && normalize(entry.meaning) === normalize(meaning))) throw new Error('Từ và nghĩa này đã có trong bộ.');
      const old = input.id ? entries.find(entry => entry.id === input.id) : null;
      return storage.put('entries', {
        id: input.id || crypto.randomUUID(), deck_id: input.deck_id,
        word, meaning, catalogue_id: old?.catalogue_id || input.catalogue_id || null, pos: input.pos || '', ipa: input.ipa || '', example: input.example || '', translation: input.translation || '',
        context: input.context || '', note: input.note || '', topic:String(input.topic??old?.topic??'').trim(),tags: input.tags || [], collocations: input.collocations || [],
        patterns: (input.patterns || []).filter(pattern => pattern.form || pattern.meaning).map(pattern => ({ form: String(pattern.form || '').trim(), meaning: String(pattern.meaning || '').trim(), example: String(pattern.example || ''), translation: String(pattern.translation || '') })), created_at: old?.created_at || stamp()
      });
    },
    async listEntries(deckId) {
      const entries = await storage.read('entries');
      return deckId ? entries.filter(entry => entry.deck_id === deckId) : entries;
    },
    async ensureCourseCatalogue(catalogue,onProgress=()=>{}){
      const goal=await workspace.getPlan();if(!goal)return null;
      const level=targetLevel(goal.target_score),items=courseEntries(catalogue,level).map(item=>({
        catalogue_id:item.id,word:item.word,meaning:item.meaning,pos:item.pos||'',ipa:item.ipa||'',example:item.example||'',translation:item.translation||'',source_correction:item.source_correction||null,example_correction:item.example_correction||null,
        patterns:item.patterns||[],collocations:item.collocations||[],topic:item.topic||'',note:'',
        tags:[...new Set([...(item.tags||[]),'TOEIC '+levelLabel(item.level),item.topic,...(item.parts||[]).map(part=>'Part '+part)].filter(Boolean))],
        context:(item.sources||[]).map(source=>typeof source==='string'?source:source.source).filter(Boolean).join('\n')
      }));
      // Only send words that are missing or whose published text changed; resending unchanged words is a no-op that costs seconds.
      let deck=(await workspace.listDecks()).find(row=>row.course_level===level),pending=items;
      if(deck){
        const saved=new Map((await workspace.listEntries(deck.id)).map(entry=>[entry.catalogue_id,entry]));
        pending=items.filter(item=>{const entry=saved.get(item.catalogue_id);return !entry||entry.example!==item.example||entry.translation!==item.translation||item.source_correction&&(entry.word!==item.word||entry.meaning!==item.meaning);});
        if(!pending.length)return deck;
      }
      for(let start=0;start<Math.max(1,pending.length);start+=500){deck=await storage.seedCourse(level,pending.slice(start,start+500),stamp());onProgress(Math.min(start+500,pending.length),pending.length);}
      return deck;
    },
    async courseSchedule(catalogue=[]){
      const goal=await workspace.getPlan();if(!goal)return null;
      const deck=(await workspace.listDecks()).find(row=>row.course_level===targetLevel(goal.target_score));
      if(!deck)return null;
      const entries=await workspace.listEntries(deck.id),states=await storage.read('review_states'),profile=await workspace.getProfile();
      const stateById=new Map(states.map(row=>[row.entry_id,row])),sourceById=new Map();
      for(const row of catalogue)for(const id of [row.id,...(row.aliases||[])])sourceById.set(id,row);
      const topics=new Map();
      for(const entry of entries){
        const source=sourceById.get(entry.catalogue_id),topic=entry.topic||source?.topic||'Từ bạn thêm';
        const row={...entry,topic,level:source?.level||targetLevel(goal.target_score),progress:stateById.get(entry.id)||null};
        if(!topics.has(topic))topics.set(topic,[]);topics.get(topic).push(row);
      }
      const capacity=Math.max(1,Math.min(60,Math.floor(goal.daily_minutes/2)));
      const timezone=profile?.timezone||'Asia/Ho_Chi_Minh';
      const localDate=date=>new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
      const start=localDate(new Date(deck.created_at)),today=localDate(now()),sessions=[];
      const ordered=[...topics.entries()].sort(([a],[b])=>(a==='Từ bạn thêm')-(b==='Từ bạn thêm')||a.localeCompare(b,'vi'));
      for(const [topic,rows]of ordered){
        rows.sort((a,b)=>a.level-b.level||Number(!a.catalogue_id)-Number(!b.catalogue_id)||a.word.localeCompare(b.word,'en')||a.id.localeCompare(b.id));
        for(let offset=0;offset<rows.length;offset+=capacity){
          const batch=rows.slice(offset,offset+capacity),index=sessions.length;
          const date=new Date(start+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+index);
          const started=batch.filter(row=>row.progress?.repetitions>0).length;
          sessions.push({id:deck.id+':'+topic+':'+offset,index,topic,date:date.toISOString().slice(0,10),entries:batch,started,complete:started===batch.length});
        }
      }
      const all=sessions.flatMap(row=>row.entries),reviewEntries=all.filter(row=>row.progress?.repetitions>0&&new Date(row.progress.due_at)<=now()).sort((a,b)=>a.progress.due_at.localeCompare(b.progress.due_at));
      const reviewCount=Math.min(reviewEntries.length,goal.daily_minutes),remainingMinutes=Math.max(0,goal.daily_minutes-reviewCount);
      const learnedToday=(await storage.read('review_events')).filter(row=>all.some(entry=>entry.id===row.entry_id)&&localDate(new Date(row.created_at))===today);
      const reviewedToday=new Set(learnedToday.map(row=>row.entry_id));
      const current=sessions.find(row=>!row.complete)||null;
      const next=current?.entries.filter(row=>!row.progress?.repetitions)||[];
      return {deck,goal,sessions,capacity,total:all.length,started:all.filter(row=>row.progress?.repetitions>0).length,known:all.filter(row=>row.progress?.mastery>=3).length,
        topics:ordered.map(([topic,rows])=>({topic,total:rows.length,started:rows.filter(row=>row.progress?.repetitions>0).length})),
        currentSession:current,reviewEntries,reviewCount,newEntries:next.slice(0,Math.max(0,Math.min(capacity,Math.floor(remainingMinutes/2)))),
        today,reviewedToday:reviewedToday.size,finishesOn:sessions.at(-1)?.date||today,
        warning:sessions.at(-1)?.date>goal.exam_date?'Với nhịp hiện tại, lịch từ mới dài hơn ngày mục tiêu. Bạn có thể tăng thời gian mỗi ngày hoặc đổi ngày hoàn thành.':''};
    },
    async previewImport({ deckId, text, format = 'text', rows: sourceRows, columns }) {
      const source = sourceRows || (format === 'csv' ? parseCsv(text) : String(text).split(/\r?\n/).filter(Boolean).map(line => line.split(/\t|\s+[—–]\s+|\s+-\s+|\s*:\s*/)));
      let wordColumn = 0, meaningColumn = 1, posColumn = -1, ipaColumn = -1, exampleColumn = -1, start = 0;
      const first = source[0]?.map(value => normalize(value).normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d').replace(/[._:()-]/g,' ').replace(/\s+/g,' ').trim()) || [];
      const findHeader=names=>first.findIndex(value=>names.includes(value));
      const header = findHeader(['word','term','tu','english','tu vung','tu moi','vocabulary','vocabulary word']);
      if (header >= 0) {
        wordColumn=header;start=1;
        meaningColumn=findHeader(['meaning','definition','nghia','nghia cua tu','nghia tieng viet','vietnamese','vietnamese meaning','translation']);
        posColumn=findHeader(['pos','part of speech','word class','tu loai','loai tu']);
        ipaColumn=findHeader(['ipa','phonetic','phonetics','pronunciation','phien am']);
        exampleColumn=findHeader(['example','examples','example sentence','vi du','cau vi du','vi du tieng anh']);
      } else {
        const sample=source.slice(0,20),width=Math.max(0,...sample.map(row=>row.length));
        const valuesAt=column=>sample.map(row=>String(row[column]||'').trim()).filter(Boolean);
        const serial=width>1&&valuesAt(0).length>0&&valuesAt(0).every(value=>/^\d+[.)]?$/.test(value));
        wordColumn=serial?1:0;
        for(let column=wordColumn+1;column<width;column++){
          const values=valuesAt(column);if(!values.length)continue;
          if(values.every(value=>/^\(?\s*(?:n|v|adj|adv|prep|pron|conj|interj|det|aux|noun|verb|adjective|adverb|phrase)(?:\.|\s*\/\s*(?:n|v|adj|adv)\.?)?\s*\)?$/i.test(value)))posColumn=column;
          else if(values.every(value=>/^(?:\/[^/]+\/|\[[^\]]+\])$/.test(value)))ipaColumn=column;
        }
        meaningColumn=Array.from({length:width},(_,i)=>i).find(i=>i>wordColumn&&i!==posColumn&&i!==ipaColumn&&valuesAt(i).length>0)??-1;
        // English sentence column (3+ words, no Vietnamese diacritics) after the meaning = example
        exampleColumn=Array.from({length:width},(_,i)=>i).find(i=>i>meaningColumn&&i!==posColumn&&i!==ipaColumn&&valuesAt(i).length>0&&valuesAt(i).every(value=>value.split(/\s+/).length>=3&&/^[ -~’‘“”–—]+$/.test(value)))??-1;
      }
      if (columns) { wordColumn=Number(columns.word); meaningColumn=Number(columns.meaning);posColumn=Number(columns.pos??posColumn);ipaColumn=Number(columns.ipa??ipaColumn);exampleColumn=Number(columns.example??exampleColumn); }
      const existing = await workspace.listEntries(deckId);
      const seen = new Set(existing.map(entry => normalize(entry.word) + '|' + normalize(entry.meaning)));
      const columnCount=Math.max(0,...source.slice(0,501).map(row=>row.length));
      return source.slice(start, start+500).filter(row => row.some(cell => String(cell).trim())).map((row, index) => {
        const word = String(row[wordColumn] || '').trim(), meaning = String(row[meaningColumn] || '').trim();
        const key = normalize(word) + '|' + normalize(meaning);
        const duplicate = seen.has(key); seen.add(key);
        const metadata={pos:String(row[posColumn]||'').trim(),ipa:String(row[ipaColumn]||'').trim(),example:String(row[exampleColumn]||'').trim()};let error='';
        if(start)for(const name of ['translation','context','note','topic','tags','collocations','patterns']){
          const column=first.indexOf(name);if(column<0)continue;const value=String(row[column]||'');
          if(name==='patterns'){try{const patterns=JSON.parse(value||'[]');if(!Array.isArray(patterns)||patterns.some(p=>!p||typeof p!=='object'||!p.form||!p.meaning))throw new Error();metadata.patterns=patterns;}catch{error='Cột patterns cần là mảng JSON có form và meaning.';}}
          else if(name==='tags'||name==='collocations')metadata[name]=value.split(',').map(item=>item.trim()).filter(Boolean);
          else metadata[name]=value;
        }
        const valid=Boolean(word&&meaning&&word.length<=160&&meaning.length<=2000&&!error);
        return { ...metadata,id:'import-'+index,word,meaning,duplicate,valid,selected:valid&&!duplicate,error,wordColumn,meaningColumn,posColumn,ipaColumn,exampleColumn,columnCount };
      });
    },
    async importEntries(deckId, rows) {
      if(rows.length>500)throw new Error('Mỗi lần nhập tối đa 500 mục.');
      if(rows.some(row=>!String(row.word||'').trim()||!String(row.meaning||'').trim()||String(row.word).length>160||String(row.meaning).length>2000||row.error))throw new Error('Kiểm tra các dòng đã chọn: cần đủ từ, nghĩa và dữ liệu hợp lệ.');
      const seen=new Set((await workspace.listEntries(deckId)).map(row=>normalize(row.word)+'|'+normalize(row.meaning)));
      const result = [];
      for (const row of rows){const key=normalize(row.word)+'|'+normalize(row.meaning);if(seen.has(key))continue;seen.add(key);result.push(await workspace.saveEntry({ ...row,id:undefined,deck_id:deckId }));}
      return result;
    },
    async catalogueProgress(items,deckId=null) {
      const entries=deckId===false?[]:await workspace.listEntries(deckId),states=await storage.read('review_states');
      const byCatalogue=new Map(),byPair=new Map(),stateById=new Map(states.map(state=>[state.entry_id,state]));
      for(const entry of entries){if(entry.catalogue_id){const rows=byCatalogue.get(entry.catalogue_id)||[];rows.push(entry);byCatalogue.set(entry.catalogue_id,rows);}const key=normalize(entry.word)+'|'+normalize(entry.meaning),rows=byPair.get(key)||[];rows.push(entry);byPair.set(key,rows);}
      const rows=items.map(item=>{
        const matches=[...(byPair.get(normalize(item.word)+'|'+normalize(item.meaning))||[]),...[item.id,...(item.aliases||[])].flatMap(id=>byCatalogue.get(id)||[])];
        const matching=[...new Map(matches.map(entry=>[entry.id,entry])).values()],progress=matching.map(entry=>stateById.get(entry.id)).filter(Boolean);
        return {id:item.id,entryId:matching[0]?.id||null,saved:matching.length>0,started:progress.some(p=>p.repetitions>0),mastery:Math.max(0,...progress.map(p=>p.mastery||0))};
      });
      return {total:rows.length,saved:rows.filter(r=>r.saved).length,started:rows.filter(r=>r.started).length,known:rows.filter(r=>r.mastery>=3).length,rows};
    },
    async addCatalogueEntries(deckId, items) {
      if(!Array.isArray(items)||items.length>500||items.some(item=>!item.id||!item.word||!item.meaning||item.reviewStatus!=='source'&&(!item.example||!item.translation)))throw new Error('Kho học cần đủ từ, nghĩa, ví dụ và bản dịch; tối đa 500 mục mỗi lần.');
      if(!(await workspace.listDecks()).some(deck=>deck.id===deckId))throw new Error('Chọn bộ từ trước khi lưu.');
      const existing=await workspace.listEntries(),added=[],available=[];
      for(const item of items){
        const found=existing.find(entry=>entry.catalogue_id===item.id||normalize(entry.word)===normalize(item.word)&&normalize(entry.meaning)===normalize(item.meaning));
        if(found){available.push(found);continue;}
        const {id,sources,parts,level,topic,correction,publish,...content}=item;
        const entry=await workspace.saveEntry({...content,deck_id:deckId,catalogue_id:id,
          tags:[...new Set([...(content.tags||[]),...(level?['TOEIC '+(level===900?'900+':level)]:[]),...(topic?[topic]:[]),...(parts||[]).map(part=>'Part '+part)])],
          context:(sources||[]).map(source=>typeof source==='string'?source:source.source).filter(Boolean).filter((url,i,all)=>all.indexOf(url)===i).join('\n')});
        existing.push(entry);added.push(entry);available.push(entry);
      }
      return {added,entries:available};
    },
    async copyDeck({ name, entries }) {
      const deck = await workspace.createDeck({ name: name + ' · của tôi' });
      for (const source of entries) {
        const { id, user_id, deck_id, catalogue_id, created_at, progress, ...content } = source;
        await workspace.saveEntry({ ...content, deck_id: deck.id });
      }
      return deck;
    },
    async dueEntries(deckId) {
      const states = await storage.read('review_states');
      const entries = await workspace.listEntries(deckId);
      return entries.map(entry => ({ ...entry, progress: states.find(state => state.entry_id === entry.id) || null }))
        .filter(entry => !entry.progress || new Date(entry.progress.due_at) <= now())
        .sort((a,b) => Number(Boolean(b.progress))-Number(Boolean(a.progress)) || (a.progress?.due_at || a.created_at).localeCompare(b.progress?.due_at || b.created_at));
    },
    async review({ id = crypto.randomUUID(), entryId, rating, mode = 'flashcard', answer = '', correct, seconds = 15 }) {
      if (!['again','hard','good','easy'].includes(rating)) throw new Error('Chọn mức độ nhớ hợp lệ.');
      const previousEvents = await storage.read('review_events');
      if (previousEvents.some(event => event.id === id)) return (await storage.read('review_states')).find(state => state.entry_id === entryId);
      if (!(await workspace.listEntries()).some(entry => entry.id === entryId)) throw new Error('Không tìm thấy từ trong bộ của bạn.');
      const previous = (await storage.read('review_states')).find(state => state.entry_id === entryId);
      const oldInterval = previous?.interval_days || 0;
      const interval = rating === 'again' ? 0 : rating === 'hard' ? Math.max(1, Math.round(oldInterval * 1.2)) : rating === 'easy' ? Math.max(3, Math.round(oldInterval * 2.8)) : Math.max(1, Math.round(oldInterval * 2.3));
      const state = {
        id: entryId, entry_id: entryId,
        mastery: rating === 'again' ? 0 : Math.min(4, Math.max(1, (previous?.mastery || 0) + (rating === 'easy' ? 2 : rating === 'hard' ? 0 : 1))),
        interval_days: interval, repetitions: (previous?.repetitions || 0) + 1,
        lapses: (previous?.lapses || 0) + (rating === 'again' ? 1 : 0),
        due_at: new Date(now().getTime() + (interval ? interval * 86400000 : 300000)).toISOString(), last_review_at: stamp()
      };
      const event = { id, entry_id: entryId, rating, mode, answer: String(answer).slice(0,4000), correct: correct ?? rating !== 'again', seconds: Math.max(0, Math.min(600, seconds)), created_at: stamp() };
      return storage.recordReview(event, state);
    },
    async answer({ id,entryId, value, mode = 'typing', seconds = 15 }) {
      const entry = (await workspace.listEntries()).find(item => item.id === entryId);
      if (!entry) throw new Error('Không tìm thấy mục từ.');
      if (!String(value || '').trim()) throw new Error('Nhập câu trả lời trước khi kiểm tra.');
      const result = checkAnswer(value, entry);
      await workspace.review({ id,entryId, mode, rating: result.correct ? 'good' : 'again', answer: value, correct: result.correct, seconds });
      return result;
    },
    async mistakes() {
      const entries = await workspace.listEntries();
      return (await storage.read('review_events')).filter(event => !event.correct).reverse().map(event => ({ ...event, entry: entries.find(entry => entry.id === event.entry_id) }));
    },
    async saveSubmission(input) {
      if (!['writing','speaking','quiz','exam','dictation'].includes(input.kind)) throw new Error('Loại bài làm không hợp lệ.');
      if (String(input.content || '').length > 25000) throw new Error('Bài làm quá dài.');
      return storage.put('submissions', { id: input.id || crypto.randomUUID(), kind: input.kind, lesson_id: input.lesson_id,
        content: input.content || '', data: { checklist: input.checklist || [], audio_path: input.audio_path || '', answers: input.answers || [], feedback: 'self' },
        seconds: Math.max(0,Math.min(86400,Math.round(input.seconds || 0))), created_at: stamp() });
    },
    async listSubmissions() { return (await storage.read('submissions')).sort((a,b)=>b.created_at.localeCompare(a.created_at)); },
    async saveDraft({lesson_id,content}){
      if(!lesson_id||String(content||'').length>25000)throw new Error('Bản nháp cần gắn với bài học và không quá 25.000 ký tự.');
      const old=(await storage.read('drafts')).find(row=>row.lesson_id===lesson_id);
      return storage.put('drafts',{id:old?.id||crypto.randomUUID(),lesson_id,content:String(content||''),updated_at:stamp()});
    },
    async listDrafts(){return storage.read('drafts');},
    async updateDeck(id, changes) {
      const deck = (await workspace.listDecks()).find(deck => deck.id === id);
      if (!deck) throw new Error('Không tìm thấy bộ từ.');
      return storage.put('decks', { ...deck, name: String(changes.name ?? deck.name).trim(), description: String(changes.description ?? deck.description), is_shared: changes.is_shared ?? deck.is_shared });
    },
    async deleteEntry(id) {
      await storage.remove('entries', id);
      for (const table of ['review_states','review_events']) for (const row of await storage.read(table)) if (row.entry_id === id) await storage.remove(table,row.id);
    },
    async deleteDeck(id) {
      for (const entry of await workspace.listEntries(id)) await workspace.deleteEntry(entry.id);
      await storage.remove('decks', id);
    },
    async setMastery(entryId, mastery) {
      const level=Number(mastery);
      if(!Number.isInteger(level)||level<0||level>4)throw new Error('Chọn mức nhớ từ 0 đến 4.');
      if(!(await workspace.listEntries()).some(row=>row.id===entryId))throw new Error('Không tìm thấy mục từ của bạn.');
      const old = (await storage.read('review_states')).find(row=>row.entry_id===entryId);
      return storage.put('review_states', { id:entryId, entry_id:entryId, mastery:level, interval_days:level===0?0:old?.interval_days||0,repetitions:old?.repetitions||0,lapses:old?.lapses||0,due_at:level===0?stamp():old?.due_at||stamp(),last_review_at:old?.last_review_at||null });
    },
    async saveProfile(input) {
      const old = (await storage.read('profiles'))[0];
      return storage.put('profiles', { id: old?.id || 'guest', display_name: String(input.display_name || '').slice(0,100), daily_minutes: Math.max(5,Math.min(240,Number(input.daily_minutes)||20)), timezone: input.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone, preferences: input.preferences || {}, created_at:old?.created_at || stamp() });
    },
    async getProfile() { return (await storage.read('profiles'))[0] || null; },
    async report(targetId, reason) {
      if (String(reason || '').trim().length < 3) throw new Error('Mô tả lỗi cần ít nhất 3 ký tự.');
      return storage.put('content_reports', { id:crypto.randomUUID(),target_id:targetId,reason:String(reason).trim().slice(0,3000),status:'open',created_at:stamp() });
    },
    async progress() {
      const [events,states,submissions,profile]=await Promise.all([storage.read('review_events'),storage.read('review_states'),storage.read('submissions'),workspace.getProfile()]);
      const timeZone=profile?.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone;
      const day=value=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
      const today=day(now()),todayEvents=events.filter(event=>day(event.created_at)===today);
      const activity=[...events,...submissions],activeDays=new Set(activity.map(row=>day(row.created_at)));
      const shift=(key,days)=>new Date(new Date(key+'T12:00:00Z').getTime()+days*86400000).toISOString().slice(0,10);
      let streak=0,cursor=activeDays.has(today)?today:shift(today,-1);
      while(activeDays.has(cursor)){streak++;cursor=shift(cursor,-1);}
      const week=Array.from({length:7},(_,i)=>{const key=shift(today,i-6);return {key,label:new Date(key+'T12:00:00Z').toLocaleDateString('vi-VN',{weekday:'short',timeZone:'UTC'}),count:events.filter(row=>day(row.created_at)===key).length};});
      const seconds=activity.filter(row=>day(row.created_at)===today).reduce((sum,row)=>sum+(Number(row.seconds)||0),0);
      return { reviews:events.length,todayReviews:todayEvents.length,todayMinutes:Math.round(seconds/60),known:states.filter(state=>state.mastery>=3).length,correct:events.filter(event=>event.correct).length,events,states,week,streak };
    },
    async savePlan(input) {
      const minutes = Number(input.daily_minutes), target = Number(input.target_score), current = Number(input.current_score || 0);
      if(![minutes,target,current].every(Number.isInteger))throw new Error('Điểm và thời gian học cần là số nguyên hợp lệ.');
      const exam=new Date(String(input.exam_date)+'T23:59:59Z');
      if(!Number.isFinite(exam.getTime())||exam.toISOString().slice(0,10)!==input.exam_date)throw new Error('Ngày thi không tồn tại.');
      if (!['LR','SW'].includes(input.track) || minutes < 5 || minutes > 240) throw new Error('Chọn lộ trình và thời gian 5–240 phút mỗi ngày.');
      const max = input.track === 'LR' ? 990 : 200;
      if (target <= current || target > max || current < 0) throw new Error('Điểm mục tiêu phải cao hơn điểm hiện tại và trong thang điểm đã chọn.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(input.exam_date) || new Date(input.exam_date + 'T23:59:59Z') <= now()) throw new Error('Chọn ngày thi trong tương lai.');
      const old = (await storage.read('plans'))[0];
      return storage.put('plans', { id: old?.id || crypto.randomUUID(), track: input.track, current_score: current, target_score: target, exam_date: input.exam_date, daily_minutes: minutes, created_at: old?.created_at || stamp() });
    },
    async getPlan() { return (await storage.read('plans'))[0] || null; },
    async todayPlan(catalogue = []) {
      const goal = await workspace.getPlan(), profile=await workspace.getProfile(),minutes = goal?.daily_minutes || profile?.daily_minutes || 20;
      const due = await workspace.dueEntries(), states = await storage.read('review_states');
      const backlog = due.filter(entry => entry.progress).length;
      const reviewCount = Math.min(backlog, Math.floor(minutes));
      const entries=await workspace.listEntries();
      const availableFromCatalogue=catalogue.filter(item=>!entries.some(entry=>entry.catalogue_id===item.id||(item.aliases||[]).includes(entry.catalogue_id)||normalize(entry.word)===normalize(item.word)&&normalize(entry.meaning)===normalize(item.meaning))).length;
      const newCount = due.filter(entry => !entry.progress).length+availableFromCatalogue;
      const newWords = Math.max(0, Math.min(newCount, 10, Math.floor((minutes - reviewCount) / 2)));
      const days = goal ? Math.ceil((new Date(goal.exam_date + 'T00:00:00Z') - now()) / 86400000) : null;
      const submissions=await workspace.listSubmissions();
      let focus={kind:'grammar',part:5,title:'Cấu trúc & ngữ pháp',reason:'Bắt đầu từ bài nền tảng; chưa có đủ kết quả để nhận diện phần yếu.'};
      if(goal?.track==='SW'){
        const counts=['speaking','writing'].map(kind=>({kind,count:submissions.filter(row=>row.kind===kind).length})).sort((a,b)=>a.count-b.count);
        focus={kind:counts[0].kind,title:counts[0].kind==='speaking'?'Luyện nói':'Luyện viết',reason:'Ưu tiên kỹ năng có ít bài đã lưu hơn. Tự đối chiếu bằng tiêu chí của bài.'};
      }else{
        const parts=new Map();
        for(const row of submissions.filter(row=>row.kind==='exam'||row.kind==='quiz').slice(0,10))for(const answer of row.data.answers||[]){if(!Number.isInteger(answer.part))continue;const item=parts.get(answer.part)||{part:answer.part,total:0,wrong:0};item.total++;item.wrong+=answer.correct?0:1;parts.set(item.part,item);}
        const weakest=[...parts.values()].filter(item=>item.wrong).sort((a,b)=>b.wrong/b.total-a.wrong/a.total||b.wrong-a.wrong)[0];
        if(weakest)focus={kind:weakest.part<=4?'listening':weakest.part>=6?'reading':'grammar',part:weakest.part,title:'Luyện Part '+weakest.part,reason:`Bạn trả lời sai ${weakest.wrong}/${weakest.total} câu ở phần này trong các bài gần đây.`};
      }
      return { goal, minutes, backlog, reviewCount, newWords, days,focus, warning: backlog > minutes ? 'Bài ôn đang nhiều. Hôm nay ưu tiên ôn và tạm giảm từ mới.' : goal && days < 30 && goal.target_score - goal.current_score > (goal.track==='SW'?60:250) ? 'Thời gian còn lại khá ngắn so với mục tiêu. Bạn có thể tăng thời gian học hoặc đổi ngày thi.' : '', learned: states.length };
    }
  };
  return workspace;
}

function normalize(value) { return String(value || '').normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g, ' '); }

function parseCsv(text) {
  const source = String(text).replace(/^\uFEFF/, '');
  const firstLine = source.split(/\r?\n/)[0] || '';
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i <= source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted;
    } else if ((char === delimiter || char === '\n' || char === undefined) && !quoted) {
      row.push(cell.replace(/\r$/, '')); cell = '';
      if (char !== delimiter) { if (row.some(Boolean)) rows.push(row); row = []; }
    } else cell += char;
  }
  if (quoted) throw new Error('CSV có dấu ngoặc kép chưa đóng. Hãy sửa file rồi nhập lại.');
  return rows;
}
