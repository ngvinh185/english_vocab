import {loadCatalogue,courseEntries,targetLevel,levelLabel} from './catalogue.js';
import { createWorkspace,memoryStorage } from './core/workspace.js';
import { getCloud,cloudStorage,extractFile,exportExcel } from './lib/cloud.js';
import { e,icon,button,empty,label,speak,download,safeCell,videoExamples } from './lib/ui.js';
import { shell,modeAt,wordForm,patternRow,patternList,richText,formatTime } from './views.js';
import { VOCABULARY,PATTERNS,LESSONS,QUESTIONS,PRODUCTION } from './content.js';
import { CONFIG } from './config.js';
import { loadGuest,saveGuest } from './lib/guest-store.js';
import { lookupWord } from './lib/dictionary.js';
import { buildQuestion,checkAnswer,shuffle } from './core/study.js';

const root=document.querySelector('#app');
const guestState=await loadGuest().catch(error=>{root.innerHTML=`<div class='boot'><p>Chưa mở được dữ liệu dùng thử. Dữ liệu đã lưu chưa bị xóa. Hãy đóng các tab LexiLane cũ rồi thử tải lại.</p><a href=''>Tải lại trang</a></div>`;throw error;});
const guestStore=memoryStorage(guestState,saveGuest);
let workspace=createWorkspace({storage:guestStore});
const s={catalogue:null,catalogueProgress:null,catalogueError:'',catalogueLevel:550,catalogueQuery:'',catalogueTopic:'',cataloguePart:'',cataloguePage:0,route:location.hash.slice(1)||'home',user:null,profile:null,isAdmin:false,theme:localStorage.getItem('lexilane-theme')||'light',menu:false,error:'',query:'',deckId:'',masteryFilter:'all',decks:[],entries:[],due:[],mistakes:[],progress:{reviews:0,todayReviews:0,todayMinutes:0,known:0,correct:0,events:[],states:[]},plan:null,today:{minutes:20,reviewCount:0,newWords:0,days:null,warning:''},submissions:[],drafts:[],lessons:[...LESSONS],questions:[...QUESTIONS],customContent:[],sharedDecks:[],importRows:[],importRaw:null,importStatus:'',importColumns:{word:0,meaning:1},importColumnsTouched:false,sheetIndex:0,lessonId:null,lessonFilter:'all',transcript:false,translation:false,audioRate:.8,dictation:null,study:null,practiceId:null,recording:false,recordingBlob:null,recordingUrl:null,writingDraft:'',exam:null,aiResult:'',aiPrompt:'',aiAction:'explain',googleEnabled:false};
let client,toastTimer,searchTimer,recorder,recordingStream,recordingChunks=[],questionStarted=Date.now(),lessonStarted=Date.now(),practiceStarted=Date.now(),identityEpoch=0,activeSdkRequest=null,importEpoch=0;
const cleanText=value=>String(value||'').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim().replace(/\s+/g,' ');
function render(){if(['skills','exam'].includes(s.route))s.route='catalogue';document.documentElement.dataset.theme=s.theme;root.innerHTML=shell(s);}
function toast(message,type='success'){const node=document.querySelector('#toast');if(!node)return;node.textContent=message;node.className='toast show '+type;clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),5500);}
function fail(error){console.warn('LexiLane:',error?.name||'operation failed');toast(error?.message||'Thao tác chưa thành công. Hãy thử lại.','error');}
function closeModal(){document.querySelector('#modal')?.close();}
function modal(html,wide=false){const node=document.querySelector('#modal');node.className=wide?'wide':'';node.innerHTML=html;node.showModal();node.addEventListener('click',event=>{if(event.target===node)node.close();},{once:true});node.querySelector('[autofocus]')?.focus();}
function modalHead(title){return `<div class='modal-heading'><h2 id='modal-title'>${e(title)}</h2><button class='icon-btn' data-action='close-modal' aria-label='Đóng'>${icon('close')}</button></div>`;}
function stopRecording(){if(recorder?.state==='recording')recorder.stop();recordingStream?.getTracks().forEach(track=>track.stop());s.recording=false;}
function navigate(route){if(['skills','exam'].includes(route))route='catalogue';if(route==='import'&&!s.plan){route='roadmap';toast('Chọn mục tiêu trước, rồi thêm file vào bộ của lộ trình.');}if(route==='import'&&s.schedule?.deck)s.deckId=s.schedule.deck.id;if(s.exam&&!s.exam.finished&&route!=='exam'&&!confirm('Bài luyện đang chạy. Chuyển trang vẫn giữ đồng hồ và câu trả lời. Tiếp tục?'))return;if(route!=='skills')stopRecording();s.route=route;s.menu=false;location.hash=route;render();window.scrollTo({top:0});if(route==='community')refreshCommunity().catch(fail);}

async function refresh(renderAfter=true){
 const currentWorkspace=workspace;
 const [decks,entries,due,progress,plan,today,mistakes,submissions,profile,drafts]=await Promise.all([workspace.listDecks(),workspace.listEntries(),workspace.dueEntries(),workspace.progress(),workspace.getPlan(),workspace.todayPlan(),workspace.mistakes(),workspace.listSubmissions(),workspace.getProfile(),workspace.listDrafts()]);
 if(workspace!==currentWorkspace)return;if(s.catalogue){const course=decks.find(deck=>deck.course_level===targetLevel(s.catalogueLevel));const catalogueProgress=await currentWorkspace.catalogueProgress(s.catalogue.entries,course?.id||false);if(workspace!==currentWorkspace)return;s.catalogueProgress=catalogueProgress;}
 Object.assign(s,{decks,entries,due,progress,plan,today,mistakes,submissions,profile,drafts,error:''});
 s.schedule=await currentWorkspace.courseSchedule(s.catalogue?.entries||[]);if(currentWorkspace!==workspace)return;
 if(s.schedule){s.due=s.due.filter(entry=>entry.deck_id===s.schedule.deck.id);s.today={...s.today,reviewCount:s.schedule.reviewCount,newWords:s.schedule.newEntries.length,warning:s.schedule.warning||(s.schedule.reviewEntries.length>s.schedule.goal.daily_minutes?'Bài ôn đang nhiều. Hôm nay ưu tiên ôn và giảm từ mới.':'')};}
 if(s.deckId&&!decks.some(deck=>deck.id===s.deckId))s.deckId='';
 if(renderAfter)render();
}
async function useIdentity(user){
 const epoch=++identityEpoch;++importEpoch;activeSdkRequest?.abort();s.user=user;s.isAdmin=false;s.error='';stopRecording();if(s.recordingUrl)URL.revokeObjectURL(s.recordingUrl);closeModal();Object.assign(s,{catalogueProgress:null,catalogueLevel:550,schedule:null,wordPage:0,wordTopic:'',sessionPage:null,decks:[],entries:[],due:[],mistakes:[],submissions:[],drafts:[],profile:null,plan:null,today:{minutes:20,reviewCount:0,newWords:0,days:null,warning:''},deckId:'',lessonId:null,practiceId:null,study:null,exam:null,sharedDecks:[],customContent:[],lessons:[...LESSONS],questions:[...QUESTIONS],importRows:[],importRaw:null,writingDraft:'',aiPrompt:'',aiAction:'explain',aiResult:'',selection:null,recordingBlob:null,recordingUrl:null,progress:{reviews:0,todayReviews:0,todayMinutes:0,known:0,correct:0,events:[],states:[],week:[],streak:0}});render();
 const nextWorkspace=createWorkspace({storage:user?cloudStorage(client,user.id):guestStore});workspace=nextWorkspace;
 if(user){
  const {data,error}=await client.rpc('is_current_admin');
  if(epoch!==identityEpoch)return;s.isAdmin=!error&&data===true;
  const profile=await nextWorkspace.getProfile();if(epoch!==identityEpoch)return;
  if(!profile)await nextWorkspace.saveProfile({display_name:user.user_metadata?.display_name||user.user_metadata?.full_name||'',daily_minutes:20,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone,preferences:{}});
 }
 if(epoch!==identityEpoch)return;await refresh(false);if(epoch===identityEpoch){s.catalogueLevel=targetLevel(s.plan?.target_score||550);if(s.catalogue&&s.plan){await nextWorkspace.ensureCourseCatalogue(s.catalogue.entries);if(epoch!==identityEpoch)return;await refresh(false);s.deckId=s.schedule?.deck.id||'';}render();await refreshContent();}
}
async function connect(){
 try{client=await getCloud();const {data,error}=await client.auth.getUser();if(!error&&data.user)await useIdentity(data.user);
  client.auth.onAuthStateChange((event,session)=>{setTimeout(async()=>{try{if(event==='PASSWORD_RECOVERY'){await useIdentity(session?.user||null);openPasswordChange();}else if((session?.user?.id||null)!==(s.user?.id||null))await useIdentity(session?.user||null);}catch(error){fail(error);}},0);});
  const settings=await fetch(CONFIG.supabaseUrl+'/auth/v1/settings',{headers:{apikey:CONFIG.publishableKey}}).then(response=>response.json());s.googleEnabled=settings.external?.google===true;await refreshContent();
 }catch(error){s.error='Chưa kết nối được dữ liệu tài khoản. Bạn vẫn có thể dùng thử; đăng nhập lại khi mạng sẵn sàng.';render();}
}
async function refreshContent(){if(!client)return;const epoch=identityEpoch;const {data,error}=await client.from('app_content').select('*').limit(1000);if(error||epoch!==identityEpoch)return;s.customContent=data||[];const lessons=new Map(LESSONS.map(item=>[item.id,item]));const questions=new Map(QUESTIONS.map(item=>[item.id,item]));for(const record of data||[]){if(!record.published&&!s.isAdmin)continue;if(record.kind==='lesson')lessons.set(record.id,{...record.data,id:record.id});if(record.kind==='question')questions.set(record.id,{...record.data,id:record.id});}s.lessons=[...lessons.values()];s.questions=[...questions.values()];if(['community','lessons','exam'].includes(s.route))render();}
async function refreshCommunity(){const epoch=identityEpoch;if(!client){s.sharedDecks=[];render();return;}const {data,error}=await client.from('decks').select('id,name,description,user_id').eq('is_shared',true).limit(100);if(error)throw error;if(epoch!==identityEpoch)return;s.sharedDecks=(data||[]).filter(deck=>deck.user_id!==s.user?.id);render();}

const authEmailSentAt=new Map();
function openAuth(mode='login',email=''){
 const signup=mode==='signup',reset=mode==='reset';
 modal(`${modalHead(reset?'Lấy lại mật khẩu':signup?'Tạo không gian học của bạn':'Chào mừng bạn trở lại')}<p class='muted'>${reset?'Nhập email để nhận hướng dẫn đặt lại mật khẩu.':'Bộ từ, lộ trình và tiến độ của riêng bạn, trên mọi thiết bị.'}</p>${!reset?`<button class='btn google full' data-action='google-login' ${s.googleEnabled?'':'disabled'}><span class='google-g'>G</span>Tiếp tục với Google</button>${!s.googleEnabled?`<small class='muted'>Đăng nhập Google cần được chủ website cấu hình trước.</small>`:''}<div class='divider'><span>hoặc dùng email</span></div>`:''}<form id='auth-form' data-mode='${mode}'>${signup?label('Tên hiển thị',`<input name='display_name' maxlength='100' autocomplete='name' required>`):''}${label('Email',`<input type='email' name='email' value='${e(email)}' autocomplete='email' required autofocus>`)}${!reset?label('Mật khẩu',`<input type='password' name='password' autocomplete='${signup?'new-password':'current-password'}' ${signup?`minlength='10'`:''} required>`):''}${signup?`<p class='muted'>Mật khẩu tối thiểu 10 ký tự. Không dùng lại mật khẩu từ tài khoản khác.</p>`:''}<p id='auth-message' role='status'></p><button class='btn primary full'>${reset?'Gửi hướng dẫn':signup?'Tạo tài khoản':'Đăng nhập'} ${icon('arrow')}</button></form><div class='auth-links'>${button(signup?'Đã có tài khoản? Đăng nhập':'Chưa có tài khoản? Đăng ký',signup?'auth-login':'auth-signup','text')}${!signup&&!reset?button('Quên mật khẩu?','auth-reset','text')+button('Chưa nhận email xác nhận?','auth-email-help','text'):''}</div><p class='muted small'>Dữ liệu dùng thử vẫn nằm riêng trên trình duyệt; không tự ghi đè dữ liệu tài khoản.</p>`);
}
function authMessage(error){
 const messages={
  invalid_credentials:'Email hoặc mật khẩu chưa đúng. Nếu đã đăng ký trước đây, bạn có thể dùng Quên mật khẩu để đặt lại.',
  email_not_confirmed:'Bạn cần xác nhận email trước khi đăng nhập. Chọn “Chưa nhận email xác nhận?” bên dưới để xem hướng dẫn.',
  user_already_exists:'Chưa thể tạo thêm tài khoản bằng email này. Bạn có thể đăng nhập hoặc đặt lại mật khẩu.',
  user_already_registered:'Chưa thể tạo thêm tài khoản bằng email này. Bạn có thể đăng nhập hoặc đặt lại mật khẩu.',
  email_address_not_authorized:'Dịch vụ gửi thư chưa cho phép gửi đến địa chỉ này. Chủ website cần cấu hình SMTP để nhận đăng ký mới.',
  unexpected_failure:'Chưa hoàn tất yêu cầu với dịch vụ tài khoản. Nếu không gửi được email, cần kiểm tra cấu hình gửi thư trên Supabase.',
  over_email_send_rate_limit:'Đã đạt giới hạn gửi email. Vui lòng chờ rồi thử lại; nếu đã có tài khoản, bạn vẫn có thể đăng nhập.',
  over_request_rate_limit:'Bạn thao tác hơi nhanh. Chờ một chút rồi thử lại.',
  weak_password:'Mật khẩu chưa đủ mạnh. Chọn mật khẩu dài hơn và tránh mật khẩu phổ biến.',
  signup_disabled:'Đăng ký mới hiện đang tạm tắt. Bạn vẫn có thể đăng nhập tài khoản đã có.',
  email_address_invalid:'Địa chỉ email chưa hợp lệ. Kiểm tra lại trước khi gửi.'
 };
 if(messages[error?.code])return messages[error.code];
 if(error?.message?.includes('User already registered'))return messages.user_already_registered;
 if(error instanceof TypeError)return 'Chưa kết nối được dịch vụ tài khoản. Kiểm tra mạng rồi thử lại.';
 return error?.message||'Chưa thực hiện được. Vui lòng thử lại.';
}
function openEmailCheck(email,kind='signup'){
 const reset=kind==='reset';
 modal(modalHead(reset?'Kiểm tra email đặt lại mật khẩu':'Bước tiếp theo: xác nhận email')+
  "<div class='notice'><strong>Yêu cầu đã được xử lý.</strong><p>"+(reset?'Nếu email phù hợp, bạn sẽ nhận được hướng dẫn đặt lại mật khẩu.':'Nếu tài khoản cần xác minh, bạn sẽ nhận được email hướng dẫn.')+"</p></div><p>Email bạn vừa nhập: <strong>"+e(email)+"</strong></p>"+
  '<p>Email xác nhận chứa <strong>liên kết để bấm</strong>, không phải mã số để nhập.</p><ol><li>Kiểm tra hộp thư đến và thư rác.</li><li>Bấm liên kết xác nhận nếu nhận được email.</li><li>Quay lại đây và đăng nhập bằng email cùng mật khẩu đã tạo.</li></ol>'+
  '<p><strong>Đã đăng ký trước đây?</strong> Bạn có thể đăng nhập ngay bằng tài khoản đã có hoặc dùng Quên mật khẩu. Gửi lại form đăng ký không thay mật khẩu cũ.</p>'+
  "<div class='actions spaced'>"+button('Đăng nhập ngay','auth-login','primary full',"data-email='"+e(email)+"'")+button('Quên mật khẩu','auth-reset','outline full',"data-email='"+e(email)+"'")+
  (!reset?button('Gửi lại email xác nhận','auth-resend','outline full',"data-email='"+e(email)+"'"):'')+'</div>'+
  "<p id='auth-email-status' role='status' aria-live='polite'></p>"+button('Dùng email khác','auth-signup','text'));
}
function openPasswordChange(){modal(`${modalHead('Đặt mật khẩu mới')}<form id='password-form'>${label('Mật khẩu mới',`<input name='password' type='password' minlength='10' autocomplete='new-password' required>`)}<button class='btn primary'>Lưu mật khẩu</button></form>`);}
function openDeck(entry=null){modal(`${modalHead(entry?'Đổi tên bộ từ':'Tạo bộ từ của bạn')}<form id='deck-form'><input type='hidden' name='id' value='${e(entry?.id||'')}'>${label('Tên bộ từ',`<input name='name' maxlength='160' value='${e(entry?.name||'')}' required autofocus placeholder='Ví dụ: Tiếng Anh ở nơi làm việc'>`)}${label('Một dòng mô tả',`<textarea name='description' rows='3' maxlength='3000'>${e(entry?.description||'')}</textarea>`)}<button class='btn primary'>Lưu bộ từ ${icon('check')}</button></form>`);}
function openWord(entry={}){if(!entry.id&&!s.plan){navigate('roadmap');toast('Chọn mục tiêu trước để tạo bộ từ riêng.');return;}if(!entry.id&&s.schedule?.deck)s.deckId=s.schedule.deck.id;if(!s.decks.length){openDeck();toast('Tạo một bộ từ trước, rồi thêm từ vào bộ đó.');return;}if(entry.deck_id)s.deckId=entry.deck_id;if(!s.deckId&&s.decks.length)s.deckId=s.decks[0].id;modal(wordForm(s,entry),true);}
function viewWord(entry){if(!entry)return;modal(`${modalHead(entry.word)}<div class='word-detail'><div class='section-top'><span class='phonetic'>${e(entry.pos)} ${e(entry.ipa)}</span>${button(icon('sound')+'Nghe','speak','text',`data-text='${e(entry.word)}'`)}</div><h3>${e(entry.meaning)}</h3>${entry.example?`<blockquote class='readable'>${richText(s,entry.example)}</blockquote><p class='muted'>${e(entry.translation)}</p>`:''}${videoExamples(entry.word)}${patternList(entry.patterns,s)}${entry.context?entry.catalogue_id&&entry.context.split('\n').every(url=>/^https:\/\/prepedu\.com\/vi\/blog\/[a-z0-9-]+$/.test(url))?`<h4>Nguồn từ vựng tham khảo</h4><ul class='source-links'>${entry.context.split('\n').map(url=>`<li><a href='${e(url)}' target='_blank' rel='noopener noreferrer'>${e(url.split('/').pop())}</a></li>`).join('')}</ul>`:`<h4>Câu gốc</h4><p class='readable'>${richText(s,entry.context)}</p>`:''}${entry.collocations?.length?`<h4>Cụm thường đi cùng</h4><p>${entry.collocations.map(e).join(' · ')}</p>`:''}${entry.note?`<p>${e(entry.note)}</p>`:''}<div class='form-row'>${label('Mức độ nhớ',`<select id='detail-mastery' data-id='${entry.id}'>${['Chưa học','Đang làm quen','Nhớ một phần','Đã nhớ','Rất vững'].map((name,i)=>`<option value='${i}' ${(s.progress.states.find(row=>row.entry_id===entry.id)?.mastery||0)===i?'selected':''}>${name}</option>`).join('')}</select>`)}</div><div class='modal-actions'>${button('Sửa mục từ','edit-word','outline',`data-id='${entry.id}'`)}${button('Học từ này','study-one','primary',`data-id='${entry.id}'`)}</div></div>`,true);}
function seedWord(word){const found=[...(s.catalogue?.entries||[]),...VOCABULARY,...PATTERNS].find(item=>item.word.toLowerCase()===word.toLowerCase());if(!found)return;const {id,...content}=found;return content;}
function openSelection(word,context=''){
 const existing=s.entries.find(item=>item.word.toLowerCase()===word.toLowerCase());const known=seedWord(word);
 if(existing&&!context){viewWord(existing);return;}
 modal(`${modalHead('Lưu từ trong ngữ cảnh')}<h3 class='selection-word'>${e(word)}</h3>${context?`<blockquote>${e(context)}</blockquote>`:''}<p>${known?e(known.meaning):'Chưa có nghĩa trong kho mẫu. Bạn có thể tra từ điển hoặc tự bổ sung nghĩa theo câu.'}</p><div id='lookup-result'></div><div class='actions'>${button('Tra từ điển Anh–Anh','lookup-word','outline',`data-word='${e(word)}'`)}${button('Thêm vào bộ từ','selection-add','primary',`data-word='${e(word)}' data-context='${e(context)}'`)}</div><p class='muted small'>Tra từ điển chỉ gửi từ/cụm được chọn; không gửi cả bài hay tài liệu của bạn.</p>`);
}

function flipCard(){
 const card=document.querySelector('.flip-card');if(!s.study||!card)return;
 if(window.getSelection()?.toString().trim())return;
 s.study.flipped=!s.study.flipped;const flipped=s.study.flipped;
 card.classList.toggle('is-flipped',flipped);
 card.setAttribute('aria-label',flipped?'Mặt sau. Lật về từ vựng':'Mặt trước. Lật để xem nghĩa');
 for(const face of card.querySelectorAll('.flashcard-face')){const hidden=face.classList.contains('flashcard-front')?flipped:!flipped;face.inert=hidden;face.setAttribute('aria-hidden',String(hidden));}
 document.querySelector('.flashcard-ratings').hidden=!flipped;
 document.querySelector('.flashcard-status').textContent=flipped?'Mặt sau: nghĩa và cách dùng':'Mặt trước: từ vựng';
 card.focus({preventScroll:true});
}
function setupQuestion(){if(!s.study||s.study.index>=s.study.entries.length)return;const entry=s.study.entries[s.study.index];s.study.questionIds||={};s.study.eventId=s.study.questionIds[s.study.index]||=crypto.randomUUID();s.study.flipped=false;s.study.result=null;s.study.question=buildQuestion(entry,s.entries,modeAt(s.study));questionStarted=Date.now();}
async function startStudy(mode='mixed',entries=null){const deckId=document.querySelector('[name=study-deck]')?.value||s.deckId;const limit=Number(document.querySelector('#study-limit')?.value||10);const picked=!entries&&s.schedule?.sessions.find(row=>row.id===document.querySelector('#study-session')?.value);if(picked){entries=picked.entries.filter(row=>!row.progress?.repetitions);if(!entries.length)entries=picked.entries;}const due=entries||await workspace.dueEntries(deckId);if(!due.length){toast('Chưa có mục đến hạn. Bạn có thể chọn một từ cụ thể để luyện lại.');return;}s.study={mode,index:0,entries:entries?due:due.slice(0,limit),flipped:false,result:null};s.route='study';location.hash='study';setupQuestion();render();}
async function rated(rating){
 const session=s.study,current=workspace;if(!session||session.saving)return;const index=session.index,entry=session.entries[index];if(!entry)return;
 session.saving=true;
 try{await current.review({id:session.eventId,entryId:entry.id,rating,mode:session.mode,answer:session.sentence||'',seconds:Math.min(600,Math.round((Date.now()-questionStarted)/1000))});
 session.reviewed||={};session.reviewed[index]=true;
 if(s.study!==session||workspace!==current)return;session.index=index+1;setupQuestion();render();refresh(false).catch(error=>toast(error.message,'error'));
 }finally{session.saving=false;}
}
async function answerWord(value){
 const session=s.study,entry=session.entries[session.index];if(session.result)return;
 if(!String(value||'').trim())throw new Error('Nhập câu trả lời trước khi kiểm tra.');
 // Grade on the device so feedback is instant; saving to the cloud and reloading progress run in the background.
 const result=checkAnswer(value,entry);session.result=result;render();
 workspace.review({id:session.eventId,entryId:entry.id,mode:session.mode,rating:result.correct?'good':'again',answer:value,correct:result.correct,seconds:Math.min(600,Math.round((Date.now()-questionStarted)/1000))})
  .then(()=>refresh(false)).catch(error=>toast('Chưa lưu được lượt ôn: '+error.message,'error'));
}
function startExam(part='all',questions=null,title=null){const rows=questions||s.questions.filter(question=>part==='all'||question.part===Number(part));if(!rows.length){toast('Chưa có câu hỏi phù hợp.');return;}s.exam={id:crypto.randomUUID(),title:title||(part==='all'?'Mini test TOEIC L&R':'Luyện Part '+part),questions:shuffle(rows),answers:[],index:0,startedAt:Date.now(),endsAt:Date.now()+rows.length*60000,finished:false};if(title)s.exam.title=title;s.route='exam';location.hash='exam';render();}
async function finishExam(force=false){if(!s.exam||s.exam.finished||s.exam.saving)return;if(!force&&!confirm('Nộp bài và xem lời giải?'))return;const exam=s.exam;exam.saving=true;try{exam.answers=exam.questions.map((question,i)=>({index:exam.answers[i]?.index??-1,value:exam.answers[i]?.value||'',prompt:question.prompt,expected:question.options[question.answerIndex],correct:exam.answers[i]?.index===question.answerIndex,explanation:question.explanation,part:question.part}));await workspace.saveSubmission({id:exam.id,kind:'exam',lesson_id:'mini-'+exam.id,content:exam.title,answers:exam.answers,seconds:Math.round((Date.now()-exam.startedAt)/1000)});exam.finished=true;await refresh();}finally{exam.saving=false;}}
async function importPreview(useText=false){
 if(!s.decks.length){openDeck();return;}
 const job=++importEpoch,currentWorkspace=workspace;
 const deckId=s.schedule?.deck.id||document.querySelector('[name=import-deck]')?.value||s.deckId||s.decks[0].id;s.deckId=deckId;
 if(useText||!s.importRaw){const text=document.querySelector('#import-text')?.value||'';s.importRaw={text,format:s.importRaw?.format==='csv'||/^\s*(?:word|term|meaning|no\.?|stt|từ mới|từ vựng|từ loại|phiên âm|nghĩa(?: của từ)?|câu ví dụ|ví dụ|pos|ipa|example|english|vietnamese)[,;\t]/i.test(text)?'csv':'text'};s.importColumnsTouched=false;}
 try{
  const rows=await currentWorkspace.previewImport({deckId,...s.importRaw,columns:s.importColumnsTouched?s.importColumns:undefined});
  if(job!==importEpoch||workspace!==currentWorkspace)return;
  s.importRows=rows;if(rows[0])s.importColumns={word:rows[0].wordColumn,meaning:rows[0].meaningColumn,pos:rows[0].posColumn,ipa:rows[0].ipaColumn,example:rows[0].exampleColumn};
  s.importStatus=rows.length+' mục trong bản xem trước. Chưa có từ nào được lưu.';render();
 }catch(error){if(job!==importEpoch)return;s.importStatus=error.message;render();throw error;}
}
async function readUpload(file){
 if(!file)return;const job=++importEpoch;
 s.importColumns={word:0,meaning:1};s.importColumnsTouched=false;s.sheetIndex=0;s.importRows=[];s.importRaw=null;s.importStatus='Đang mở file…';render();
 let extracted;
 try{extracted=await extractFile(file,text=>{if(job!==importEpoch)return;s.importStatus=text;const node=document.querySelector('.import-status');if(node)node.textContent=text;});}
 catch(error){if(job!==importEpoch)return;s.importStatus=error.message;render();throw error;}
 if(job!==importEpoch)return;s.importRaw=extracted;return importPreview();
}
function exportRows(){return s.entries.filter(entry=>!s.deckId||entry.deck_id===s.deckId).map(entry=>({word:entry.word,meaning:entry.meaning,pos:entry.pos,ipa:entry.ipa,topic:entry.topic||'',example:entry.example,translation:entry.translation,patterns:JSON.stringify(entry.patterns||[]),context:entry.context,note:entry.note,tags:(entry.tags||[]).join(', '),collocations:(entry.collocations||[]).join(', ')}));}

function updateImportStatus(editedIndex=null){
 const normalized=value=>String(value||'').normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
 const keyOf=row=>normalized(row.word)+'|'+normalized(row.meaning);
 const seen=new Set(s.entries.filter(entry=>entry.deck_id===s.deckId).map(keyOf));
 s.importRows.forEach((row,index)=>{
  const wasDuplicate=row.duplicate;
  row.valid=Boolean(row.word.trim()&&row.meaning.trim()&&row.word.length<=160&&row.meaning.length<=2000&&!row.error);
  row.duplicate=seen.has(keyOf(row));seen.add(keyOf(row));
  if(!row.valid||row.duplicate)row.selected=false;
  else if(index===editedIndex||wasDuplicate)row.selected=true;
  const checkbox=document.querySelector(`[data-import-select='${index}']`);if(checkbox){checkbox.checked=row.selected;checkbox.disabled=!row.valid||row.duplicate;}
  const status=document.querySelector(`[data-import-status='${index}']`);if(status){status.textContent=row.error||(row.duplicate?'Đã có':row.valid?'Sẵn sàng':'Cần bổ sung từ / nghĩa');status.className='pill '+(row.duplicate?'peach':row.valid?'mint':'');}
 });
 const count=s.importRows.filter(row=>row.selected).length;
 const label=document.querySelector('#import-selected-count');if(label)label.textContent=count+'/'+s.importRows.length+' mục được chọn · Nhấn vào ô để sửa';
 const save=document.querySelector('[data-action=save-import]');if(save)save.disabled=count===0;
}
document.addEventListener('input',event=>{
 const node=event.target;if(node.dataset.importField===undefined)return;
 const index=Number(node.dataset.importRow),field=node.dataset.importField;
 if(!['word','pos','ipa','meaning','example'].includes(field)||!s.importRows[index])return;
 s.importRows[index][field]=node.value;updateImportStatus(index);
});

async function record(){if(s.recording){recorder.stop();return;}if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error('Trình duyệt này chưa hỗ trợ ghi âm. Hãy dùng Chrome/Edge qua HTTPS hoặc localhost.');recordingStream=await navigator.mediaDevices.getUserMedia({audio:true});recordingChunks=[];const epoch=identityEpoch,stream=recordingStream;const mime=MediaRecorder.isTypeSupported('audio/webm')?'audio/webm':MediaRecorder.isTypeSupported('audio/mp4')?'audio/mp4':'';recorder=new MediaRecorder(recordingStream,mime?{mimeType:mime}:{});recorder.ondataavailable=event=>{if(event.data.size)recordingChunks.push(event.data);};recorder.onstop=()=>{if(epoch!==identityEpoch){stream?.getTracks().forEach(track=>track.stop());return;}s.recordingBlob=new Blob(recordingChunks,{type:recorder.mimeType||'audio/webm'});if(s.recordingUrl)URL.revokeObjectURL(s.recordingUrl);s.recordingUrl=URL.createObjectURL(s.recordingBlob);stream.getTracks().forEach(track=>track.stop());s.recording=false;render();};recorder.start();s.recording=true;render();}
async function savePractice(){const currentWorkspace=workspace,epoch=identityEpoch;const practice=PRODUCTION.find(item=>item.id===s.practiceId);let audioPath='';if(practice.skill==='speaking'){if(!s.recordingBlob)throw new Error('Ghi âm bài nói trước khi lưu.');if(!s.user)throw new Error('Bản ghi hiện nghe được trên thiết bị này. Hãy đăng nhập để lưu riêng tư và nghe lại ở thiết bị khác.');if(s.recordingBlob.size>10*1024*1024)throw new Error('Bản ghi quá lớn, tối đa 10 MB.');const ext=s.recordingBlob.type.includes('mp4')?'mp4':'webm';audioPath=s.user.id+'/'+crypto.randomUUID()+'.'+ext;const {error}=await client.storage.from('lexilane-audio').upload(audioPath,s.recordingBlob,{contentType:s.recordingBlob.type,upsert:false});if(error)throw error;}const checklist=[...document.querySelectorAll('[data-checklist]')].map(node=>node.checked);const content=document.querySelector('#writing-content')?.value||'';if(practice.skill==='writing'&&!content.trim())throw new Error('Viết nội dung trước khi lưu.');if(epoch!==identityEpoch)throw new Error('Tài khoản đã thay đổi. Mở lại bài trước khi lưu.');await currentWorkspace.saveSubmission({kind:practice.skill,lesson_id:practice.id,content,checklist,audio_path:audioPath,seconds:Math.round((Date.now()-practiceStarted)/1000)});await refresh();toast('Đã lưu bài làm riêng tư.');}
async function callSdk(action,prompt){
 if(!s.isAdmin||!s.user)throw new Error('Chức năng chỉ dành cho tài khoản chủ website đã được cấp quyền.');
 const ownerId=s.user.id,{data,error}=await client.auth.getSession();
 if(error||!data.session||data.session.user.id!==ownerId)throw new Error('Phiên đăng nhập đã thay đổi hoặc hết hạn. Đăng nhập lại để dùng trợ lý.');
 const controller=new AbortController();activeSdkRequest=controller;
 try{
  const response=await fetch(CONFIG.sdkUrl+'/ask',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+data.session.access_token},body:JSON.stringify({action,prompt}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(180000)])});
  let result;try{result=await response.json();}catch{throw new Error('Dịch vụ trợ lý trả về nội dung không hợp lệ. Kiểm tra cửa sổ SDK trên máy.');}
  if(!response.ok)throw new Error(result.error||'Trợ lý chưa xử lý được yêu cầu.');
  if(typeof result.text!=='string'||!result.text.trim())throw new Error('Trợ lý chưa trả về nội dung. Thử lại sau.');
  return result.text;
 }catch(error){
  if(error.name==='TimeoutError')throw new Error('Claude chưa trả lời trong thời gian cho phép. Kiểm tra dịch vụ SDK và hạn mức rồi thử lại.');
  if(error instanceof TypeError)throw new Error('Chưa kết nối được trợ lý trên máy. Mở dịch vụ SDK, kiểm tra quyền mạng cục bộ của trình duyệt rồi thử lại.');
  throw error;
 }finally{if(activeSdkRequest===controller)activeSdkRequest=null;}
}
function openContent(record=null,kind=record?.kind||'lesson'){
 if(!s.isAdmin)throw new Error('Không có quyền quản trị.');
 const data=record?.data||{},question=kind==='question';
 const fields=question?
  label('Câu hỏi',"<textarea name='prompt' rows='3' required maxlength='4000'>"+e(data.prompt||'')+'</textarea>')+
  "<div class='form-row'>"+label('Part',"<select name='part'>"+[1,2,3,4,5,6,7].map(part=>"<option value='"+part+"' "+(part===(data.part||5)?'selected':'')+'>Part '+part+'</option>').join('')+'</select>')+
  label('Bài đọc/nghe liên quan',"<select name='lessonId'><option value=''>Không có</option>"+s.lessons.map(lesson=>"<option value='"+e(lesson.id)+"' "+(data.lessonId===lesson.id?'selected':'')+'>'+e(lesson.title)+'</option>').join('')+'</select>')+'</div>'+
  [0,1,2,3].map(i=>label('Lựa chọn '+String.fromCharCode(65+i),"<input name='option"+i+"' required maxlength='2000' value='"+e(data.options?.[i]||'')+"'>")).join('')+
  label('Đáp án',"<select name='answerIndex'>"+[0,1,2,3].map(i=>"<option value='"+i+"' "+(i===(data.answerIndex||0)?'selected':'')+'>'+String.fromCharCode(65+i)+'</option>').join('')+'</select>')+
  label('Giải thích bằng tiếng Việt',"<textarea name='explanation' rows='3' required maxlength='5000'>"+e(data.explanation||'')+'</textarea>'):
  label('Tiêu đề',"<input name='title' required maxlength='200' value='"+e(data.title||'')+"'>")+
  label('Kỹ năng',"<select name='skill'><option value='reading'>Đọc hiểu</option><option value='listening' "+(data.skill==='listening'?'selected':'')+'>Luyện nghe</option></select>')+
  label('Nội dung tiếng Anh',"<textarea name='text' rows='8' required maxlength='20000'>"+e(data.text||'')+'</textarea>')+
  label('Bản dịch',"<textarea name='translation' rows='4' maxlength='20000'>"+e(data.translation||'')+'</textarea>')+
  label('Gợi ý học',"<input name='tip' maxlength='2000' value='"+e(data.tip||'')+"'>");
 modal(modalHead(record?'Sửa nội dung':question?'Soạn câu hỏi':'Soạn bài đọc/nghe')+"<form id='content-form'><input name='id' type='hidden' value='"+e(record?.id||'')+"'><input name='kind' type='hidden' value='"+kind+"'>"+fields+
  "<label class='checkbox-field'><input name='published' type='checkbox' "+(record?.published?'checked':'')+">Công bố cho người học</label><button class='btn primary'>Lưu nội dung</button></form>",true);
}
async function saveContent(form,values){
 if(!s.isAdmin)throw new Error('Không có quyền quản trị.');
 const kind=values.kind;
 if(!['lesson','question'].includes(kind))throw new Error('Loại nội dung chưa được hỗ trợ.');
 let data;
 if(kind==='question'){
  const part=Number(values.part),answerIndex=Number(values.answerIndex),options=[0,1,2,3].map(i=>String(values['option'+i]||'').trim());
  if(!Number.isInteger(part)||part<1||part>7||!Number.isInteger(answerIndex)||answerIndex<0||answerIndex>3||options.some(value=>!value)||new Set(options).size!==4)throw new Error('Kiểm tra Part, đáp án và bốn lựa chọn khác nhau.');
  if(values.lessonId&&!s.lessons.some(lesson=>lesson.id===values.lessonId))throw new Error('Bài liên quan không tồn tại.');
  data={part,answerIndex,options,prompt:values.prompt.trim(),explanation:values.explanation.trim(),lessonId:values.lessonId||null};
 }else data={title:values.title.trim(),skill:values.skill,text:values.text.trim(),translation:values.translation,tip:values.tip,topic:'Kho chung',level:'Tự luyện',minutes:5};
 const {error}=await client.from('app_content').upsert({id:values.id||kind+'-'+crypto.randomUUID(),kind,data,published:form.published.checked,updated_at:new Date().toISOString()});
 if(error)throw error;closeModal();await refreshContent();render();toast('Đã lưu nội dung.');
}

document.addEventListener('click',event=>{if(event.target.closest('a[href]'))return;const node=event.target.closest('[data-action]');if(!node)return;event.preventDefault();const action=node.dataset.action;const run=async()=>{
 if(['lesson-quiz','grammar-quiz','placement','start-exam','learn-focus','open-practice'].includes(action))return navigate('catalogue');
 if(action==='nav')return navigate(node.dataset.route);if(action.startsWith('nav-'))return navigate(action.slice(4));
 if(action==='close-modal')return closeModal();if(action==='menu'){s.menu=!s.menu;render();return;}
 if(action==='theme'){s.theme=s.theme==='dark'?'light':'dark';localStorage.setItem('lexilane-theme',s.theme);render();return;}
 if(action==='auth'||action==='auth-login')return openAuth('login',node.dataset.email||document.querySelector('#auth-form [name=email]')?.value||'');if(action==='auth-signup')return openAuth('signup');if(action==='auth-reset')return openAuth('reset',node.dataset.email||document.querySelector('#auth-form [name=email]')?.value||'');
 if(action==='auth-email-help'){const email=document.querySelector('#auth-form [name=email]')?.value?.trim();if(!email){const status=document.querySelector('#auth-message');if(status)status.textContent='Nhập email trước để xem hướng dẫn xác nhận.';return;}return openEmailCheck(email);}
 if(action==='auth-resend'){
  const email=node.dataset.email,key=email.toLowerCase(),target=document.querySelector('#auth-email-status'),remaining=Math.ceil((60000-(Date.now()-(authEmailSentAt.get(key)||0)))/1000);
  if(remaining>0){target.textContent='Bạn có thể gửi lại sau '+remaining+' giây.';return;}
  target.textContent='Đang gửi yêu cầu…';try{client=await getCloud();const {error}=await client.auth.resend({type:'signup',email,options:{emailRedirectTo:location.origin}});if(error)throw error;authEmailSentAt.set(key,Date.now());target.textContent='Nếu tài khoản cần xác minh, hướng dẫn đã được gửi. Kiểm tra cả thư rác; nếu đã có tài khoản, hãy đăng nhập.';}catch(error){target.textContent=authMessage(error);target.className='text-bad';}return;
 }
 if(action==='google-login'){client=await getCloud();const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin}});if(error)throw error;return;}
 if(action==='logout'){if(client){const {error}=await client.auth.signOut();if(error)throw error;}await useIdentity(null);return;}
 if(action==='reload-catalogue')return refreshCatalogue();
 if(action==='course-session'){s.studySession=node.dataset.id;return navigate('study');}
 if(action==='session-page'){s.sessionPage=Math.max(0,Number(node.dataset.page));render();return;}
 if(action==='word-page'){s.wordPage=Math.max(0,Number(node.dataset.page));render();return;}
 if(action==='choose-course'){s.catalogueLevel=Number(node.dataset.level);s.goalDraftLevel=s.catalogueLevel;return navigate('roadmap');}
 if(action==='open-course-deck'){s.deckId=s.schedule?.deck.id||'';s.wordPage=0;s.wordTopic='';return navigate('vocabulary');}
 if(action==='catalogue-level'){s.catalogueLevel=Number(node.dataset.level);s.cataloguePage=0;render();return;}
 if(action==='catalogue-page'){s.cataloguePage=Math.max(0,Number(node.dataset.page));render();document.querySelector('.catalogue-filters')?.scrollIntoView({block:'start'});return;}
 if(action==='catalogue-clear'){s.catalogueQuery='';s.catalogueTopic='';s.cataloguePart='';s.cataloguePage=0;render();return;}
 if(action==='catalogue-word')return viewCatalogueWord(node.dataset.id);
 if(action==='catalogue-save'){node.disabled=true;try{return await saveCatalogueWord(node.dataset.id);}finally{if(node.isConnected)node.disabled=false;}}
 if(action==='catalogue-study'){node.disabled=true;try{return await studyCatalogue();}finally{if(node.isConnected)node.disabled=false;}}
 if(action==='refresh')return refresh();if(action==='search'){s.route='vocabulary';location.hash=s.route;render();document.querySelector('#word-search')?.focus();return;}
 if(action==='speak')return speak(node.dataset.text,s.audioRate);
 if(action==='add-deck')return openDeck();if(action==='rename-deck')return openDeck(s.decks.find(deck=>deck.id===s.deckId));
 if(action==='open-deck'){s.deckId=node.dataset.id;return navigate('vocabulary');}
 if(action==='add-word')return openWord();if(action==='edit-word')return openWord(s.entries.find(entry=>entry.id===node.dataset.id));if(action==='view-word')return viewWord(s.entries.find(entry=>entry.id===node.dataset.id));
 if(action==='add-pattern'){document.querySelector('#pattern-rows').insertAdjacentHTML('beforeend',patternRow());return;}if(action==='remove-pattern'){node.closest('fieldset').remove();return;}
 if(action==='delete-word'){if(confirm('Xóa mục từ này và lịch ôn liên quan?')){await workspace.deleteEntry(node.dataset.id);await refresh();toast('Đã xóa mục từ.');}return;}
 if(action==='delete-deck'){if(confirm('Xóa bộ từ và mọi mục/lịch ôn bên trong?')){await workspace.deleteDeck(s.deckId);s.deckId='';await refresh();toast('Đã xóa bộ từ.');}return;}
 if(action==='share-deck'){if(!s.user){openAuth();return;}const deck=s.decks.find(deck=>deck.id===s.deckId);if(!deck.is_shared&&!confirm('Chia sẻ nội dung bộ từ cho mọi người? Tiến độ và bài làm vẫn riêng tư.'))return;await workspace.updateDeck(deck.id,{is_shared:!deck.is_shared});await refresh();toast(deck.is_shared?'Đã ngừng chia sẻ.':'Đã chia sẻ nội dung bộ từ.');return;}
 if(action==='copy-seed'){await workspace.copyDeck({name:'TOEIC · Công việc & đời sống',entries:[...VOCABULARY,...PATTERNS]});await refresh();toast('Đã thêm bộ khởi động vào của bạn.');return;}
 if(action==='save-seed'){openWord(seedWord(node.dataset.word)||{});return;}
 if(action==='copy-shared'){if(!client)throw new Error('Chưa kết nối được kho chia sẻ.');const deck=s.sharedDecks.find(deck=>deck.id===node.dataset.id);const {data,error}=await client.from('entries').select('*').eq('deck_id',deck.id).limit(500);if(error)throw error;await workspace.copyDeck({name:deck.name,entries:data||[]});await refresh();toast('Đã tạo bản sao với tiến độ riêng.');return;}
 if(action==='refresh-community')return refreshCommunity();
 if(action==='preview-import'){const text=document.querySelector('#import-text')?.value||'';return importPreview(!s.importRaw||(s.importRaw.text!==undefined?text!==s.importRaw.text:Boolean(text.trim())));}
 if(action==='save-import'){const rows=s.importRows.filter(row=>row.selected&&row.word.trim()&&row.meaning.trim());if(!rows.length)throw new Error('Chọn ít nhất một mục có đủ từ và nghĩa.');node.disabled=true;const topic=document.querySelector('#import-topic')?.value.trim()||'Từ bạn thêm';const result=await workspace.importEntries(s.schedule?.deck.id||s.deckId,rows.map(row=>({...row,topic:row.topic||topic})));s.importRows=[];s.importStatus=`Đã lưu ${result.length} mục mới. Các mục trùng được bỏ qua.`;await refresh();toast(s.importStatus);return;}
 if(action==='sample-csv'){download('\uFEFFTừ mới,Từ loại,Phiên âm,Nghĩa của từ,Câu ví dụ\nresolve,v,/rɪˈzɑːlv/,giải quyết,We need to resolve this issue today.\nreservation,n,/ˌrezərˈveɪʃən/,việc đặt chỗ,\ndeadline,,,hạn chót,The deadline is next Friday.\n','LexiLane-mau.csv');return;}
 if(action==='export-csv'){const rows=exportRows();const keys=Object.keys(rows[0]||{word:'',meaning:''});download('\uFEFF'+[keys.map(safeCell).join(','),...rows.map(row=>keys.map(key=>safeCell(row[key])).join(','))].join('\r\n'),'LexiLane-vocabulary.csv');return;}
 if(action==='export-xlsx')return exportExcel(exportRows(),'LexiLane-vocabulary');
 if(action==='start-study')return startStudy(node.dataset.mode);if(action==='study-deck')return startStudy('mixed');if(action==='study-one'){closeModal();return startStudy('flashcard',s.entries.filter(entry=>entry.id===node.dataset.id));}
 if(action==='study-mistakes'){const ids=new Set(s.mistakes.map(item=>item.entry_id));return startStudy('flashcard',s.entries.filter(entry=>ids.has(entry.id)));}
 if(action==='flip-card'||action==='flip'){flipCard();return;}if(action==='rate')return rated(node.dataset.rating);if(action==='quiz-word')return answerWord(node.dataset.value);
 if(action==='flash-prev'||action==='flash-next'){if(!s.study||s.study.saving)return;s.study.index=Math.max(0,Math.min(s.study.entries.length,s.study.index+(action==='flash-prev'?-1:1)));setupQuestion();render();return;}
 if(action==='study-skipped'){const session=s.study,entries=session.entries.filter((_,i)=>!session.reviewed?.[i]);return startStudy('flashcard',entries);}
 if(action==='next-study'){s.study.reviewed||={};s.study.reviewed[s.study.index]=true;s.study.index++;setupQuestion();render();return;}
 if(action==='reset-study'){s.study=null;render();return;}if(action==='end-study'){s.study=null;window.speechSynthesis?.cancel();render();toast('Đã thoát buổi học. Các lượt đã ôn vẫn được giữ.');refresh().catch(error=>toast(error.message,'error'));return;}
 if(action==='lesson-filter'){s.lessonFilter=node.dataset.value;render();return;}if(action==='open-lesson'){s.lessonId=node.dataset.id;s.transcript=s.lessons.find(item=>item.id===s.lessonId)?.skill!=='listening';s.translation=false;s.dictation=null;lessonStarted=Date.now();return navigate('lessons');}
 if(action==='back-lessons'){s.lessonId=null;window.speechSynthesis?.cancel();render();return;}
 if(action==='play-lesson')return speak(s.lessons.find(item=>item.id===s.lessonId).text,s.audioRate);if(action==='stop-audio'){window.speechSynthesis?.cancel();return;}
 if(action==='toggle-transcript'){s.transcript=!s.transcript;render();return;}if(action==='toggle-translation'){s.translation=!s.translation;render();return;}
 if(action==='play-sentence'||action==='dictate-sentence'){const sentence=s.lessons.find(item=>item.id===s.lessonId).text.split(/(?<=[.!?])\s+/).filter(Boolean)[Number(node.dataset.index)];speak(sentence,s.audioRate);if(action==='dictate-sentence'){s.dictation=sentence;render();}return;}
 if(action==='select-word'){if(window.getSelection()?.toString().trim())return;const context=node.closest('.readable')?.textContent?.trim().slice(0,1500)||'';return openSelection(node.dataset.word,context);}
 if(action==='save-selection'){const selection=s.selection;document.querySelector('#selection-tools').hidden=true;return openSelection(selection.word,selection.context);}
 if(action==='selection-add'){openWord({...seedWord(node.dataset.word),word:node.dataset.word,context:node.dataset.context||''});return;}
 if(action==='chat-toggle'){s.chat=s.chat?.open?{...s.chat,open:false}:{messages:[],...s.chat,open:true};render();if(s.chat.open)focusChat();return;}
 if(action==='chat-lookup')return chatAsk(node.dataset.word);
 if(action==='lookup-word'){const target=document.querySelector('#lookup-result');target.textContent='Đang tra từ…';const r=await lookupWord(node.dataset.word,[]);target.textContent=r.definitions?.slice(0,3).map(d=>d.definition).join('\n')||(r.offline?'Chưa kết nối được từ điển. Bạn vẫn có thể thêm nghĩa thủ công.':'Chưa tìm được định nghĩa. Bạn có thể bổ sung nghĩa thủ công.');return;}
 if(action==='open-practice'){s.practiceId=node.dataset.id;s.writingDraft=s.drafts.find(row=>row.lesson_id===s.practiceId)?.content||'';s.recordingBlob=null;if(s.recordingUrl)URL.revokeObjectURL(s.recordingUrl);s.recordingUrl=null;practiceStarted=Date.now();return navigate('skills');}
 if(action==='save-draft'){await workspace.saveDraft({lesson_id:s.practiceId,content:document.querySelector('#writing-content').value});await refresh(false);toast('Đã lưu bản nháp riêng tư. Chưa tính là bài đã hoàn thành.');return;}
 if(action==='back-skills'){stopRecording();s.practiceId=null;render();return;}if(action==='record')return record();if(action==='save-practice')return savePractice();
 if(action==='play-saved-audio'){const submission=s.submissions.find(item=>item.id===node.dataset.id);const {data,error}=await client.storage.from('lexilane-audio').createSignedUrl(submission.data.audio_path,120);if(error)throw error;modal(`${modalHead('Bản ghi riêng tư')}<audio controls autoplay src='${e(data.signedUrl)}'></audio>`);return;}
 if(action==='learn-focus'){const focus=s.today.focus;if(focus?.kind==='speaking'||focus?.kind==='writing'){s.practiceId=PRODUCTION.find(item=>item.skill===focus.kind)?.id;practiceStarted=Date.now();return navigate('skills');}return startExam(focus?.part||5,null,focus?.title);}
 if(action==='grammar-quiz')return startExam(5,null,'Cấu trúc & ngữ pháp');if(action==='placement')return startExam('all',s.questions,'Bài đầu vào ngắn');if(action==='lesson-quiz')return startExam('all',s.questions.filter(question=>question.lessonId===s.lessonId),'Câu hỏi của bài');
 if(action==='start-exam')return startExam(node.dataset.part);if(action==='reset-exam'){s.exam=null;render();return;}
 if(action==='exam-answer'){const question=s.exam.questions[s.exam.index],index=Number(node.dataset.index);s.exam.answers[s.exam.index]={index,value:question.options[index]};render();return;}
 if(action==='exam-jump'){s.exam.index=Number(node.dataset.index);render();return;}if(action==='exam-prev'){s.exam.index=Math.max(0,s.exam.index-1);render();return;}if(action==='exam-next'){if(s.exam.index===s.exam.questions.length-1)return finishExam();s.exam.index++;render();return;}if(action==='finish-exam')return finishExam();
 if(action==='add-task'){modal(`${modalHead('Thêm nhiệm vụ riêng')}<form id='task-form'>${label('Ngày',`<input type='date' name='date' value='${new Date().toLocaleDateString('en-CA')}' required>`)}${label('Bạn muốn học gì?',`<input name='title' maxlength='100' required autofocus>`)}<button class='btn primary'>Thêm vào lịch</button></form>`);return;}
 if(action==='report-content'){modal(`${modalHead('Báo lỗi nội dung')}<form id='report-form'><input type='hidden' name='target' value='${e(node.dataset.id)}'>${label('Nội dung cần sửa',`<textarea name='reason' rows='4' minlength='3' maxlength='3000' required></textarea>`)}<button class='btn primary'>Gửi báo lỗi</button></form>`);return;}
 if(action==='feedback-ai'){const practice=PRODUCTION.find(item=>item.id===s.practiceId);if(practice.skill!=='writing')throw new Error('Trợ lý hiện nhận văn bản. Bạn có thể viết lại nội dung đã nói để nhận góp ý.');s.aiAction='feedback';s.aiPrompt=practice.prompt+'\n\nBài của tôi:\n'+(document.querySelector('#writing-content')?.value||'');return navigate('sdk');}
 if(action==='add-question')return openContent(null,'question');if(action==='add-content')return openContent();if(action==='edit-content')return openContent(s.customContent.find(item=>item.id===node.dataset.id));
 if(action==='view-reports'){if(!s.isAdmin)throw new Error('Không có quyền quản trị.');const {data,error}=await client.from('content_reports').select('*').order('created_at',{ascending:false}).limit(100);if(error)throw error;modal(`${modalHead('Báo lỗi từ người học')}${(data||[]).map(item=>`<div class='report-item'><strong>${e(item.target_id)}</strong><p>${e(item.reason)}</p>${button(item.status==='resolved'?'Đã xử lý':'Đánh dấu đã xử lý','resolve-report','outline',`data-id='${item.id}' ${item.status==='resolved'?'disabled':''}`)}</div>`).join('')||'<p>Chưa có báo lỗi.</p>'}`,true);return;}
 if(action==='resolve-report'){const {error}=await client.from('content_reports').update({status:'resolved'}).eq('id',node.dataset.id);if(error)throw error;node.textContent='Đã xử lý';node.disabled=true;return;}
 };if(node.disabled)return;node.disabled=true;run().catch(fail).finally(()=>{if(node.isConnected)node.disabled=false;});
});

document.addEventListener('submit',async event=>{
 const form=event.target;if(!(form instanceof HTMLFormElement))return;event.preventDefault();const submit=form.querySelector('button[type=submit],button.btn:not([type=button]):not([data-action])');const submitHtml=submit?.innerHTML;if(submit)submit.disabled=true;const formId=form.getAttribute('id');const values=Object.fromEntries(new FormData(form));
 try{
  if(formId==='chat-form'){const q=form.q.value.trim();if(q)await chatAsk(q);return;}
  if(formId==='auth-form'){if(submit)submit.textContent='Đang xử lý…';form.querySelector('#auth-message').textContent='Đang kết nối dịch vụ tài khoản…';client=await getCloud();const mode=form.dataset.mode;const target=form.querySelector('#auth-message');if(mode==='reset'){const {error}=await client.auth.resetPasswordForEmail(values.email,{redirectTo:location.origin});if(error)throw error;openEmailCheck(values.email,'reset');}
   else if(mode==='signup'){const {data,error}=await client.auth.signUp({email:values.email,password:values.password,options:{data:{display_name:values.display_name},emailRedirectTo:location.origin}});if(error)throw error;if(data.session){closeModal();await useIdentity(data.user);}else {authEmailSentAt.set(values.email.toLowerCase(),Date.now());openEmailCheck(values.email);}}
   else {const {data,error}=await client.auth.signInWithPassword({email:values.email,password:values.password});if(error)throw error;closeModal();await useIdentity(data.user);toast('Đã đăng nhập.');}}
  if(formId==='password-form'){const {error}=await client.auth.updateUser({password:values.password});if(error)throw error;closeModal();toast('Đã cập nhật mật khẩu.');}
  if(formId==='deck-form'){if(values.id)await workspace.updateDeck(values.id,values);else {const deck=await workspace.createDeck(values);s.deckId=deck.id;}closeModal();s.route='vocabulary';await refresh();toast('Đã lưu bộ từ.');}
  if(formId==='word-form'){const patterns=[...form.querySelectorAll('.pattern-row')].map(row=>Object.fromEntries(['form','meaning','example','translation'].map(key=>[key,row.querySelector(`[name=pattern_${key}]`).value])));if(patterns.some(pattern=>(pattern.form||pattern.meaning)&&(!pattern.form.trim()||!pattern.meaning.trim())))throw new Error('Mỗi cấu trúc cần có cả mẫu và nghĩa.');await workspace.saveEntry({...values,id:values.id||undefined,patterns,tags:values.tags.split(',').map(item=>item.trim()).filter(Boolean),collocations:values.collocations.split(',').map(item=>item.trim()).filter(Boolean)});closeModal();await refresh();toast('Đã lưu từ và cách dùng.');}
  if(formId==='answer-form')await answerWord(values.answer);
  if(formId==='goal-form'){const current=workspace;await current.savePlan(values);if(!s.catalogue){await refreshCatalogue();}if(current!==workspace)return;await current.ensureCourseCatalogue(s.catalogue?.entries||[],(done,total)=>{const node=document.querySelector('#goal-status');if(node)node.textContent='Đang nạp bộ từ của mục tiêu: '+done+'/'+total+' mục…';});if(current!==workspace)return;s.catalogueLevel=targetLevel(values.target_score);s.wordPage=0;s.wordTopic='';s.sessionPage=null;s.goalDraftLevel=null;await refresh();s.deckId=s.schedule?.deck.id||'';render();toast('Đã tạo bộ từ riêng và chia buổi học theo chủ đề.');}
  if(formId==='dictation-form'){const expected=s.dictation;const correct=cleanText(values.answer)===cleanText(expected);await workspace.saveSubmission({kind:'dictation',lesson_id:s.lessonId,content:values.answer,answers:[{prompt:'Chép lại câu đã nghe',value:values.answer,expected:s.dictation,correct,explanation:'Đối chiếu từng từ và nghe lại câu.'}],seconds:Math.round((Date.now()-lessonStarted)/1000)});s.dictation=null;await refresh();modal(`${modalHead(correct?'Bạn đã chép đúng câu!':'Cùng đối chiếu câu vừa nghe')}<p><strong>Bạn viết:</strong> ${e(values.answer)}</p><p><strong>Câu gốc:</strong> ${e(expected)}</p>${button('Nghe lại','speak','outline',`data-text='${e(expected)}'`)}`);}
  if(formId==='settings-form'){try{new Intl.DateTimeFormat('vi',{timeZone:values.timezone}).format();}catch{throw new Error('Múi giờ chưa đúng. Ví dụ: Asia/Ho_Chi_Minh.');}await workspace.saveProfile({...values,preferences:{...s.profile?.preferences,gamification:form.gamification.checked,reminder:form.reminder.checked,reminder_time:values.reminder_time}});if(form.reminder.checked&&'Notification'in window&&Notification.permission==='default')await Notification.requestPermission();await refresh();toast('Đã lưu cài đặt.');}
  if(formId==='task-form'){await workspace.saveProfile({...s.profile,preferences:{...s.profile?.preferences,customTasks:[...(s.profile?.preferences?.customTasks||[]),{date:values.date,title:values.title}]}});closeModal();await refresh();toast('Đã thêm nhiệm vụ.');}
  if(formId==='report-form'){if(!s.user)throw new Error('Đăng nhập để gửi báo lỗi tới quản trị viên.');await workspace.report(values.target,values.reason);closeModal();toast('Đã gửi báo lỗi.');}
  if(formId==='sdk-form'){const epoch=identityEpoch;s.aiAction=values.action;s.aiPrompt=values.prompt;if(submit)submit.textContent='Đang chờ Claude…';try{const result=await callSdk(values.action,values.prompt);if(epoch!==identityEpoch)return;s.aiResult=result;render();}finally{if(submit?.isConnected)submit.textContent='Gửi tới trợ lý riêng';}}
  if(formId==='content-form')await saveContent(form,values);
 }catch(error){if(formId==='auth-form'){const target=form.querySelector('#auth-message');target.textContent=authMessage(error);target.className='text-bad';}else {const dialog=form.closest('dialog');if(dialog){let errorNode=form.querySelector('.form-error');if(!errorNode){errorNode=document.createElement('p');errorNode.className='notice error form-error';errorNode.setAttribute('role','alert');form.prepend(errorNode);}errorNode.textContent=error.message||'Chưa lưu được. Thử lại.';}else fail(error);}}finally{if(submit?.isConnected){submit.disabled=false;if(formId==='auth-form')submit.innerHTML=submitHtml;}}
});

document.addEventListener('change',event=>{const node=event.target;const run=async()=>{
 if(node.id==='catalogue-topic'||node.id==='catalogue-part'){s[node.id==='catalogue-topic'?'catalogueTopic':'cataloguePart']=node.value;s.cataloguePage=0;render();return;}
 if(node.id==='import-file')return readUpload(node.files[0]);if(node.name==='import-deck'){s.deckId=node.value;if(s.importRaw)return importPreview();render();return;}if(node.id==='deck-filter'){s.deckId=node.value;s.wordPage=0;s.wordTopic='';render();}
 if(node.id==='study-session'){s.studySession=node.value;render();return;}if(node.id==='word-topic-filter'){s.wordTopic=node.value;s.wordPage=0;render();return;}if(node.id==='mastery-filter'){s.masteryFilter=node.value;s.wordPage=0;render();}if(node.id==='audio-rate')s.audioRate=Number(node.value);
 if(node.dataset.importSelect!==undefined){s.importRows[Number(node.dataset.importSelect)].selected=node.checked;updateImportStatus();}
 if(node.dataset.importColumn){s.importColumnsTouched=true;s.importColumns={...s.importColumns,[node.dataset.importColumn]:Number(node.value)};return importPreview();}
 if(node.id==='import-sheet'){s.sheetIndex=Number(node.value);s.importRaw.rows=s.importRaw.sheets[s.sheetIndex].rows;s.importColumnsTouched=false;return importPreview();}
 if(node.id==='detail-mastery'){await workspace.setMastery(node.dataset.id,node.value);await refresh(false);toast('Đã cập nhật mức nhớ.');}
 if(node.id==='goal-track'){const form=node.form;if(node.value==='SW'){form.target_score.max='200';form.current_score.max='200';form.target_score.value=160;form.current_score.value=0;}else {form.target_score.max='990';form.current_score.max='990';form.target_score.value=650;form.current_score.value=0;}}
 };run().catch(fail);
});
document.addEventListener('input',event=>{if(event.target.id==='catalogue-search'){s.catalogueQuery=event.target.value;s.cataloguePage=0;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{render();const input=document.querySelector('#catalogue-search');input?.focus();input?.setSelectionRange(s.catalogueQuery.length,s.catalogueQuery.length);},250);return;}const node=event.target;if(node.id==='import-topic')s.importTopic=node.value;if(node.id==='word-search'){s.query=node.value;s.wordPage=0;clearTimeout(searchTimer);searchTimer=setTimeout(()=>{const start=node.selectionStart;render();const input=document.querySelector('#word-search');input?.focus();input?.setSelectionRange(start,start);},160);}if(node.id==='writing-content'){s.writingDraft=node.value;document.querySelector('#word-count').textContent=node.value.trim().split(/\s+/).filter(Boolean).length+' từ';}});
document.addEventListener('dragover',event=>{if(event.target.closest('#drop-zone'))event.preventDefault();});
document.addEventListener('drop',event=>{if(event.target.closest('#drop-zone')){event.preventDefault();readUpload(event.dataTransfer.files[0]).catch(fail);}});
document.addEventListener('mouseup',event=>{if(event.target.closest('#selection-tools'))return;const selection=window.getSelection();const text=selection?.toString().trim();const tools=document.querySelector('#selection-tools');if(!tools)return;if(!text||text.length>120||!selection.anchorNode?.parentElement?.closest('.readable')){tools.hidden=true;return;}const rect=selection.getRangeAt(0).getBoundingClientRect();s.selection={word:text,context:selection.anchorNode.parentElement.closest('.readable').textContent.trim().slice(0,1500)};tools.hidden=false;tools.style.left=Math.min(window.innerWidth-210,Math.max(8,rect.left))+'px';tools.style.top=Math.max(8,rect.top-45)+'px';});
document.addEventListener('keydown',event=>{if(event.target.matches('.flip-card')&&['Enter',' '].includes(event.key)){event.preventDefault();flipCard();return;}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){event.preventDefault();s.route='vocabulary';render();document.querySelector('#word-search')?.focus();}});
window.addEventListener('hashchange',()=>{let route=location.hash.slice(1)||'home';if(['skills','exam'].includes(route))route='catalogue';if(route!==s.route){if(route!=='skills')stopRecording();s.route=route;render();}});
setInterval(()=>{if(s.exam&&!s.exam.finished){const left=Math.ceil((s.exam.endsAt-Date.now())/1000);const timer=document.querySelector('#exam-timer');if(timer)timer.textContent=formatTime(Math.max(0,left));if(left<=0)finishExam(true).catch(fail);}const pref=s.profile?.preferences;if(pref?.reminder){const time=new Intl.DateTimeFormat('en-GB',{timeZone:s.profile.timezone,hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date());const date=new Intl.DateTimeFormat('en-CA',{timeZone:s.profile.timezone}).format(new Date());const key='lexilane-reminded-'+(s.user?.id||'guest');if(time===pref.reminder_time&&localStorage.getItem(key)!==date){localStorage.setItem(key,date);toast('Đến giờ học một chút cùng LexiLane!');if('Notification'in window&&Notification.permission==='granted')new Notification('Một chút tiếng Anh mỗi ngày',{body:'Bộ từ và bài học đang chờ bạn.'});}}},1000);
window.addEventListener('beforeunload',()=>{recordingStream?.getTracks().forEach(track=>track.stop());window.speechSynthesis?.cancel();});

async function refreshCatalogue(){
 s.catalogueError='';
 try{s.catalogue=await loadCatalogue();s.catalogueLevel=targetLevel(s.plan?.target_score||550);const current=workspace;await current.ensureCourseCatalogue(s.catalogue.entries);if(current!==workspace)return;await refresh();if(s.schedule&&!s.deckId){s.deckId=s.schedule.deck.id;render();}}
 catch(error){s.catalogueError=error.message;render();}
}
function viewCatalogueWord(id){
 const entry=s.catalogue?.entries.find(item=>item.id===id);if(!entry)return;
 const status=s.catalogueProgress?.rows.find(row=>row.id===id);
 modal(`${modalHead(entry.word)}<div class='word-detail'><div class='section-top'><span class='phonetic'>${e(entry.pos)} · ${e(entry.ipa)}</span>${button(icon('sound')+'Nghe','speak','text',`data-text='${e(entry.word)}'`)}</div><h3>${e(entry.meaning)}</h3>${entry.example?`<blockquote class='readable'>${richText(s,entry.example)}</blockquote><p class='muted'>${e(entry.translation)}</p>`:`<p class='muted'>Mục này chưa có câu ví dụ biên soạn. Bạn có thể tìm cách dùng trong video bên dưới.</p>`}${videoExamples(entry.word)}${patternList(entry.patterns,s)}${entry.collocations?.length?`<h4>Cụm thường đi cùng</h4><p>${entry.collocations.map(e).join(' · ')}</p>`:''}<h4>Nguồn từ vựng tham khảo</h4><ul class='source-links'>${entry.sources.map(url=>`<li><a href='${e(url)}' target='_blank' rel='noopener noreferrer'>${e(url.split('/').pop())}</a></li>`).join('')}</ul><p class='muted small'>Ví dụ và cách dùng được biên soạn cho LexiLane. Khi lưu, bạn có thể chỉnh sửa bản riêng.</p>${button(status?.saved?'Mở từ đã lưu':'Lưu vào bộ TOEIC '+levelLabel(targetLevel(s.catalogueLevel)),'catalogue-save','primary full',`data-id='${e(id)}'`)}</div>`,true);
}
async function saveCatalogueWord(id){
 if(!s.plan){navigate('roadmap');toast('Chọn mục tiêu để app nạp bộ từ riêng cho bạn.');return;}
 const entry=s.entries.find(entry=>entry.deck_id===s.schedule?.deck.id&&entry.catalogue_id===id);
 if(entry)return viewWord(entry);
 navigate('roadmap');toast('Từ này nằm ngoài bộ của mục tiêu đang học. Bạn có thể chọn mục tiêu khác.');
}
async function studyCourseSession(id=null){
 if(!s.plan){navigate('roadmap');toast('Chọn mục tiêu để bắt đầu lộ trình.');return;}
 const current=workspace,schedule=await current.courseSchedule(s.catalogue?.entries||[]);if(current!==workspace)return;
 if(!schedule){await refreshCatalogue();return;}
 s.schedule=schedule;s.deckId=schedule.deck.id;
 const entries=schedule.reviewEntries.length?schedule.reviewEntries.slice(0,Math.min(10,schedule.reviewCount)):schedule.newEntries;
 if(!entries.length){toast(schedule.reviewEntries.length?'Hôm nay ưu tiên bài ôn.':'Bạn đã học các buổi hiện có. Hãy quay lại khi có từ đến hạn.');return navigate('roadmap');}
 closeModal();return startStudy('flashcard',entries);
}
function focusChat(){const log=document.querySelector('#chat-log');if(log)log.scrollTop=log.scrollHeight;document.querySelector('#chat-input')?.focus();}
async function chatAsk(q){const chat=s.chat;chat.messages=[...chat.messages,{role:'user',text:q},{role:'bot',text:'Đang tra…'}].slice(-20);chat.busy=true;render();focusChat();
 let current=chat.messages.at(-1);const show=result=>{const i=chat.messages.indexOf(current);if(i<0)return;current={role:'bot',result};chat.messages[i]=current;render();focusChat();};
 const result=await lookupWord(q,s.catalogue?.entries||[],fetch,show);chat.busy=false;show(result);}
async function studyCatalogue(){return studyCourseSession();}
async function bootstrap(){await refresh();connect();await refreshCatalogue();}
render();bootstrap().catch(fail);
