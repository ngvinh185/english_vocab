import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorkspace, memoryStorage } from '../dist/core/workspace.js';

test('chỉ sau khi chọn mục tiêu mới nạp đủ bộ riêng và không ghi đè lượt ôn khi mở lại', async () => {
 const workspace=createWorkspace({storage:memoryStorage(),now:()=>new Date('2026-11-29T02:00:00Z')});
 const catalogue=[{id:'a',word:'invoice',meaning:'hóa đơn',level:350,topic:'Tài chính',example:'Please pay the invoice.',translation:'Vui lòng thanh toán hóa đơn.'},
 {id:'b',word:'chair',meaning:'ghế',level:350,topic:'Đời sống',example:'Take a chair.',translation:'Hãy lấy một chiếc ghế.'},
 {id:'c',word:'investment',meaning:'đầu tư',level:750,topic:'Tài chính',example:'This investment is risky.',translation:'Khoản đầu tư này có rủi ro.'}];
 assert.equal(await workspace.ensureCourseCatalogue(catalogue),null);
 assert.equal((await workspace.listEntries()).length,0);
 await workspace.savePlan({track:'LR',current_score:0,target_score:350,daily_minutes:20,exam_date:'2027-03-01'});
 const course=await workspace.ensureCourseCatalogue(catalogue);
 assert.equal(course.course_level,350);
 let entries=await workspace.listEntries(course.id);
 assert.deepEqual(entries.map(e=>e.word).sort(),['chair','invoice']);
 await workspace.saveEntry({...entries[0],note:'Ghi chú riêng'});
 await workspace.review({entryId:entries[0].id,rating:'good'});
 await workspace.ensureCourseCatalogue(catalogue);
 entries=await workspace.listEntries(course.id);
 assert.equal(entries.length,2);
 assert.equal(entries[0].note,'Ghi chú riêng');
 assert.equal((await workspace.progress()).reviews,1);
 await workspace.savePlan({track:'LR',current_score:0,target_score:750,daily_minutes:20,exam_date:'2027-03-01'});
 const higher=await workspace.ensureCourseCatalogue(catalogue);
 assert.notEqual(higher.id,course.id);
 assert.equal((await workspace.listEntries(higher.id)).length,3);
 assert.equal((await workspace.listEntries(course.id)).length,2);
});

test('lộ trình chia buổi theo chủ đề, nhận từ tải thêm và chỉ ghi nhận tiến độ sau khi học', async () => {
 let clock=new Date('2026-11-29T02:00:00Z');
 const workspace=createWorkspace({storage:memoryStorage(),now:()=>clock});
 await workspace.savePlan({track:'LR',current_score:0,target_score:350,daily_minutes:20,exam_date:'2027-03-01'});
 const catalogue=Array.from({length:14},(_,i)=>({id:'s'+i,word:'word '+i,meaning:'nghĩa '+i,level:350,topic:i<12?'Công việc':'Tài chính'}));
 const deck=await workspace.ensureCourseCatalogue(catalogue);
 await workspace.importEntries(deck.id,[{word:'refund',meaning:'hoàn tiền',topic:'Tài chính'}]);
 let schedule=await workspace.courseSchedule(catalogue);
 assert.deepEqual(schedule.sessions.map(row=>[row.topic,row.entries.length]),[['Công việc',10],['Công việc',2],['Tài chính',3]]);
 assert.equal(schedule.total,15);
 assert.equal(schedule.started,0);
 assert.equal(schedule.sessions[0].date,'2026-11-29');
 assert.equal(schedule.sessions[1].date,'2026-11-30');
 await workspace.review({entryId:schedule.sessions[0].entries[0].id,rating:'good'});
 schedule=await workspace.courseSchedule(catalogue);
 assert.equal(schedule.sessions[0].started,1);
 assert.equal(schedule.sessions[0].complete,false);
 assert.equal(schedule.started,1);
 clock=new Date('2026-11-30T03:00:00Z');
 schedule=await workspace.courseSchedule(catalogue);
 assert.equal(schedule.reviewEntries.length,1);
 assert.equal(schedule.reviewEntries[0].id,schedule.sessions[0].entries[0].id);
});

test('từ mới thu thập vẫn lưu được khi ví dụ chưa được biên soạn', async () => {
 const workspace=createWorkspace({storage:memoryStorage()});
 const deck=await workspace.createDeck({name:'Từ nguồn'});
 const result=await workspace.addCatalogueEntries(deck.id,[{id:'source-fact',word:'annuity',meaning:'niên kim',reviewStatus:'source',level:750,topic:'Tài chính',example:'',translation:''}]);
 assert.equal(result.added.length,1);
 assert.equal(result.entries[0].example,'');
 assert.equal(result.entries[0].meaning,'niên kim');
});

test('thêm từ kho học giữ nội dung riêng và nhập lại không tạo bản sao', async () => {
  const workspace=createWorkspace({storage:memoryStorage()});
  const deck=await workspace.createDeck({name:'TOEIC 550'});
  const sample={id:'catalogue-receipt',word:'receipt',meaning:'biên nhận',pos:'n',example:'Please keep the receipt for your records.',translation:'Vui lòng giữ biên nhận để lưu hồ sơ.',patterns:[]};
  const first=await workspace.addCatalogueEntries(deck.id,[sample]);
  assert.equal(first.added.length,1);
  assert.equal(first.added[0].catalogue_id,sample.id);
  await workspace.saveEntry({...first.added[0],note:'Ghi chú riêng của tôi'});
  const repeat=await workspace.addCatalogueEntries(deck.id,[{...sample,meaning:'nghĩa đã sửa ở kho'}]);
  assert.equal(repeat.added.length,0);
  assert.equal((await workspace.listEntries())[0].note,'Ghi chú riêng của tôi');
});

test('tiến độ kho học phản ánh ôn thật và việc đánh dấu quên', async () => {
  const workspace=createWorkspace({storage:memoryStorage()});
  const deck=await workspace.createDeck({name:'Mục tiêu'});
  const catalogue=[{id:'c1',word:'receipt',meaning:'biên nhận',example:'Please keep your receipt.',translation:'Vui lòng giữ biên nhận.'},
    {id:'c2',word:'invoice',meaning:'hóa đơn',example:'Please send the invoice.',translation:'Vui lòng gửi hóa đơn.'}];
  const {added}=await workspace.addCatalogueEntries(deck.id,[catalogue[0]]);
  let status=await workspace.catalogueProgress(catalogue);
  assert.deepEqual([status.total,status.saved,status.started,status.known],[2,1,0,0]);
  await workspace.review({entryId:added[0].id,rating:'easy'});
  await workspace.review({entryId:added[0].id,rating:'easy'});
  status=await workspace.catalogueProgress(catalogue);
  assert.equal(status.known,1);
  await workspace.setMastery(added[0].id,0);
  status=await workspace.catalogueProgress(catalogue);
  assert.equal(status.known,0);
  assert.equal(status.started,1);
});

test('tài khoản chưa có từ riêng vẫn được cấp từ mới từ kho theo lộ trình', async () => {
  const workspace=createWorkspace({storage:memoryStorage(),now:()=>new Date('2026-11-29T02:00:00Z')});
  await workspace.savePlan({track:'LR',current_score:0,target_score:550,daily_minutes:20,exam_date:'2027-03-01'});
  const catalogue=Array.from({length:20},(_,i)=>({id:'source-'+i,word:'word '+i,meaning:'nghĩa '+i,level:350}));
  const plan=await workspace.todayPlan(catalogue);
  assert.equal((await workspace.listEntries()).length,0);
  assert.equal(plan.newWords,10);
});

test('người học lưu và đọc lại từ cùng các cấu trúc có nghĩa riêng', async () => {
  const workspace = createWorkspace({ storage: memoryStorage(), now: () => new Date('2026-11-28T08:00:00Z') });
  const deck = await workspace.createDeck({ name: 'Động từ thường gặp' });
  await workspace.saveEntry({ deck_id: deck.id, word: 'try', meaning: 'cố gắng; thử', patterns: [
    { form: 'try to + V', meaning: 'cố gắng làm gì', example: 'I tried to open the door.' },
    { form: 'try + V-ing', meaning: 'thử một cách làm', example: 'Try restarting the browser.' }
  ] });
  const [entry] = await workspace.listEntries(deck.id);
  assert.equal(entry.word, 'try');
  assert.equal(entry.patterns[1].meaning, 'thử một cách làm');
});

test('nhập CSV có dấu phẩy trong nghĩa, xem trước trùng và chỉ lưu mục đã chọn', async () => {
  const workspace = createWorkspace({ storage: memoryStorage() });
  const deck = await workspace.createDeck({ name: 'Du lịch' });
  await workspace.saveEntry({ deck_id: deck.id, word: 'reservation', meaning: 'đặt chỗ' });
  const rows = await workspace.previewImport({ deckId: deck.id, text: 'word,meaning\nreservation,đặt chỗ\ninvoice,"hóa đơn, chứng từ"\n', format: 'csv' });
  assert.equal(rows[0].duplicate, true);
  assert.equal(rows[1].meaning, 'hóa đơn, chứng từ');
  await workspace.importEntries(deck.id, rows.filter(row => !row.duplicate));
  assert.equal((await workspace.listEntries(deck.id)).length, 2);
});

test('nhập bảng tiếng Việt bỏ STT, tách từ loại và phiên âm rồi lưu đúng bốn trường', async () => {
  const workspace=createWorkspace({storage:memoryStorage()});
  const deck=await workspace.createDeck({name:'Từ trong file'});
  const rows=await workspace.previewImport({deckId:deck.id,rows:[
    ['NO.','Từ mới','Từ loại','Phiên âm','Nghĩa của từ'],
    ['1','resolve','v','/rɪˈzɑːlv/','giải quyết'],
    ['2','resolve','n','/rɪˈzɑːlv/','sự quyết tâm']
  ]});
  assert.deepEqual(rows.map(({word,pos,ipa,meaning})=>({word,pos,ipa,meaning})),[
    {word:'resolve',pos:'v',ipa:'/rɪˈzɑːlv/',meaning:'giải quyết'},
    {word:'resolve',pos:'n',ipa:'/rɪˈzɑːlv/',meaning:'sự quyết tâm'}
  ]);
  await workspace.importEntries(deck.id,rows);
  const saved=await workspace.listEntries(deck.id);
  assert.equal(saved.length,2);
  assert.equal(saved[1].pos,'n');
  assert.equal(saved[1].ipa,'/rɪˈzɑːlv/');
});

test('bảng không có tiêu đề nhận diện STT, từ loại, IPA và giữ ô thiếu trống', async () => {
  const workspace=createWorkspace({storage:memoryStorage()});
  const rows=await workspace.previewImport({rows:[
    ['1','abide by','v','/əˈbaɪd baɪ/','tuân theo'],
    ['2','consume','','','tiêu thụ']
  ]});
  assert.deepEqual(rows.map(({word,pos,ipa,meaning})=>({word,pos,ipa,meaning})),[
    {word:'abide by',pos:'v',ipa:'/əˈbaɪd baɪ/',meaning:'tuân theo'},
    {word:'consume',pos:'',ipa:'',meaning:'tiêu thụ'}
  ]);
  const missing=await workspace.previewImport({rows:[['Từ mới','Phiên âm'],['resolve','/rɪˈzɑːlv/']]});
  assert.equal(missing[0].meaning,'');
  assert.equal(missing[0].pos,'');
  assert.equal(missing[0].ipa,'/rɪˈzɑːlv/');
  assert.equal(missing[0].selected,false);
});

test('không thêm trùng cùng từ và nghĩa nhưng vẫn lưu nghĩa khác của cùng từ', async () => {
  const workspace = createWorkspace({ storage: memoryStorage() });
  const deck = await workspace.createDeck({ name: 'Đa nghĩa' });
  await workspace.saveEntry({ deck_id: deck.id, word: 'book', meaning: 'sách' });
  await assert.rejects(() => workspace.saveEntry({ deck_id: deck.id, word: ' BOOK ', meaning: 'sách' }), /đã có/);
  await workspace.saveEntry({ deck_id: deck.id, word: 'book', meaning: 'đặt chỗ' });
  assert.equal((await workspace.listEntries(deck.id)).length, 2);
});

test('ôn xong một từ không xuất hiện lại ngay và gửi lại kết quả không tăng lượt ôn', async () => {
  let current = new Date('2026-11-28T08:00:00Z');
  const workspace = createWorkspace({ storage: memoryStorage(), now: () => current });
  const deck = await workspace.createDeck({ name: 'Từ cần ôn' });
  const entry = await workspace.saveEntry({ deck_id: deck.id, word: 'deadline', meaning: 'hạn chót' });
  const event = { id: 'test-review-01', entryId: entry.id, rating: 'good', mode: 'flashcard' };
  await workspace.review(event);
  await workspace.review(event);
  assert.equal((await workspace.dueEntries()).length, 0);
  assert.equal((await workspace.progress()).reviews, 1);
  current = new Date('2026-11-29T08:00:01Z');
  assert.equal((await workspace.dueEntries())[0].id, entry.id);
});

test('lộ trình ngày quay lại giảm từ mới khi bài ôn đã đầy thời gian học', async () => {
  let clock = new Date('2026-11-27T08:00:00Z');
  const workspace = createWorkspace({ storage: memoryStorage(), now: () => clock });
  const deck = await workspace.createDeck({ name: 'Bài ôn' });
  for (let i=0;i<12;i++) {
    const entry=await workspace.saveEntry({ deck_id: deck.id, word: 'word '+i, meaning: 'nghĩa '+i });
    await workspace.review({entryId:entry.id,rating:'good'});
  }
  clock = new Date('2026-11-28T08:00:01Z');
  await workspace.savePlan({ track: 'LR', current_score: 400, target_score: 650, exam_date: '2027-02-01', daily_minutes: 5 });
  const plan = await workspace.todayPlan();
  assert.equal(plan.newWords, 0);
  assert.ok(plan.reviewCount <= 5);
  assert.equal(plan.minutes, 5);
});

test('người mới được phân bổ từ mới, không bị tính tất cả từ chưa học là nợ ôn', async () => {
  const workspace=createWorkspace({storage:memoryStorage(),now:()=>new Date('2026-11-28T08:00:00Z')});
  const deck=await workspace.createDeck({name:'Khởi đầu'});
  for(let i=0;i<12;i++)await workspace.saveEntry({deck_id:deck.id,word:'new '+i,meaning:'nghĩa '+i});
  await workspace.savePlan({track:'LR',current_score:300,target_score:650,exam_date:'2027-02-01',daily_minutes:10});
  const plan=await workspace.todayPlan();
  assert.equal(plan.reviewCount,0);
  assert.equal(plan.newWords,5);
});

test('sao chép bộ được chia sẻ tạo mục từ mới, không mang tiến độ của chủ bộ', async () => {
  const workspace = createWorkspace({ storage: memoryStorage() });
  const copied = await workspace.copyDeck({ name: 'TOEIC chung', entries: [{ id: 'source', word: 'invoice', meaning: 'hóa đơn', patterns: [] }] });
  const [entry] = await workspace.listEntries(copied.id);
  assert.notEqual(entry.id, 'source');
  assert.equal((await workspace.dueEntries(copied.id)).length, 1);
});

test('kết quả gõ từ bỏ qua hoa thường, ghi lỗi thật và cho xem lại lỗi để ôn', async () => {
  const workspace = createWorkspace({ storage: memoryStorage() });
  const deck = await workspace.createDeck({ name: 'Từ văn phòng' });
  const entry = await workspace.saveEntry({ deck_id: deck.id, word: 'invoice', meaning: 'hóa đơn' });
  const first = await workspace.answer({ entryId: entry.id, value: ' INVOICE ', mode: 'typing' });
  assert.equal(first.correct, true);
  const second = await workspace.answer({ entryId: entry.id, value: 'invioce', mode: 'typing' });
  assert.equal(second.correct, false);
  assert.equal((await workspace.mistakes())[0].answer, 'invioce');
});

test('bài viết được lưu và đọc lại với trạng thái tự đối chiếu, không có điểm AI giả', async () => {
  const workspace = createWorkspace({ storage: memoryStorage() });
  await workspace.saveSubmission({ kind: 'writing', lesson_id: 'w01', content: 'Dear customer, your reservation is confirmed.', checklist: [true,false] });
  const [submission] = await workspace.listSubmissions();
  assert.match(submission.content, /reservation/);
  assert.equal(submission.data.feedback, 'self');
  assert.equal(submission.data.ai_score, undefined);
});

test('nhập lại file xuất giữ nguyên ví dụ, ngữ cảnh và từng nghĩa của cấu trúc', async () => {
  const workspace=createWorkspace({storage:memoryStorage()});
  const deck=await workspace.createDeck({name:'Nhập lại'});
  const values={meaning:'thử',word:'try',pos:'verb',ipa:'/traɪ/',example:'Try restarting the app.',translation:'Thử khởi động lại ứng dụng.',patterns:JSON.stringify([{form:'try + V-ing',meaning:'thử một cách làm',example:'Try restarting.'}]),context:'An example in my file.',note:'Phân biệt với try to',tags:'work, verbs',collocations:'try again'};
  const headers=Object.keys(values);
  const text=[headers,Object.values(values)].map(row=>row.map(value=>'"'+String(value).replaceAll('"','""')+'"').join(',')).join('\n');
  const preview=await workspace.previewImport({deckId:deck.id,text,format:'csv'});
  await workspace.importEntries(deck.id,preview);
  const [entry]=await workspace.listEntries(deck.id);
  assert.equal(entry.word,'try');
  assert.equal(entry.example,values.example);
  assert.equal(entry.patterns[0].meaning,'thử một cách làm');
  assert.deepEqual(entry.tags,['work','verbs']);
});

test('tiến độ dùng ngày địa phương, tính thời gian bài viết và chuỗi học thật', async () => {
  let clock=new Date('2026-11-27T18:05:00Z');
  const workspace=createWorkspace({storage:memoryStorage(),now:()=>clock});
  await workspace.saveProfile({timezone:'Asia/Ho_Chi_Minh',daily_minutes:15});
  const deck=await workspace.createDeck({name:'Mỗi ngày'});
  const entry=await workspace.saveEntry({deck_id:deck.id,word:'invoice',meaning:'hóa đơn'});
  await workspace.review({entryId:entry.id,rating:'good',seconds:60});
  clock=new Date('2026-11-28T18:05:00Z');
  await workspace.saveSubmission({kind:'writing',content:'A new day.',seconds:120});
  const progress=await workspace.progress();
  assert.equal(progress.todayReviews,0);
  assert.equal(progress.todayMinutes,2);
  assert.equal(progress.streak,2);
  assert.equal(progress.week.at(-2).count,1);
  assert.equal(progress.week.at(-1).key,'2026-11-29');
});

test('sửa dòng nhập bị trùng và thử lưu lại không tạo bản sao hoặc làm mất dòng hợp lệ', async () => {
  const workspace=createWorkspace({storage:memoryStorage()});
  const deck=await workspace.createDeck({name:'File sửa tay'});
  const rows=[{word:'invoice',meaning:'hóa đơn'},{word:' INVOICE ',meaning:'hóa đơn'},{word:'deadline',meaning:'hạn chót'}];
  const saved=await workspace.importEntries(deck.id,rows);
  assert.equal(saved.length,2);
  await workspace.importEntries(deck.id,rows);
  assert.equal((await workspace.listEntries(deck.id)).length,2);
  await assert.rejects(()=>workspace.importEntries(deck.id,[{word:'new',meaning:'mới'},{word:'missing',meaning:''}]));
  assert.equal((await workspace.listEntries(deck.id)).length,2);
});

test('lộ trình chọn phần sai nhiều nhất từ kết quả thật và tách lộ trình nói viết', async () => {
  const workspace=createWorkspace({storage:memoryStorage(),now:()=>new Date('2026-11-28T08:00:00Z')});
  await workspace.savePlan({track:'LR',current_score:400,target_score:650,exam_date:'2027-02-01',daily_minutes:20});
  await workspace.saveSubmission({kind:'exam',lesson_id:'mini-test',answers:[{part:5,correct:true},{part:7,correct:false},{part:7,correct:false}]});
  assert.equal((await workspace.todayPlan()).focus.part,7);
  await workspace.savePlan({track:'SW',current_score:100,target_score:160,exam_date:'2027-02-01',daily_minutes:20});
  assert.equal((await workspace.todayPlan()).focus.kind,'speaking');
});

test('mục tiêu và cấu trúc không hợp lệ được báo trước khi lưu', async () => {
  const workspace=createWorkspace({storage:memoryStorage(),now:()=>new Date('2026-11-28T08:00:00Z')});
  for(const changes of [{daily_minutes:'abc'},{target_score:'abc'},{exam_date:'2027-02-31'}]){
    await assert.rejects(()=>workspace.savePlan({track:'LR',current_score:300,target_score:650,exam_date:'2027-02-01',daily_minutes:20,...changes}));
  }
  const deck=await workspace.createDeck({name:'Động từ'});
  await assert.rejects(()=>workspace.saveEntry({deck_id:deck.id,word:'try',meaning:'thử',patterns:[{form:'try to + V'}]}));
  assert.equal((await workspace.listEntries()).length,0);
});

test('lưu bản nháp rồi mở lại tiếp tục viết, chưa tính là một bài đã hoàn thành', async () => {
  const storage=memoryStorage();
  const first=createWorkspace({storage});
  await first.saveDraft({lesson_id:'w01',content:'Dear customer,\nThank you for'});
  const reopened=createWorkspace({storage});
  assert.equal((await reopened.listDrafts())[0].content,'Dear customer,\nThank you for');
  assert.equal((await reopened.listSubmissions()).length,0);
  assert.equal((await reopened.progress()).streak,0);
  await reopened.saveDraft({lesson_id:'w01',content:'A revised draft.'});
  assert.equal((await reopened.listDrafts()).length,1);
});

test('đánh dấu quên một từ đã ôn đưa từ đó về bài cần ôn ngay, không tạo lượt học giả', async () => {
  const workspace=createWorkspace({storage:memoryStorage(),now:()=>new Date('2026-11-29T02:00:00Z')});
  const deck=await workspace.createDeck({name:'Từ đã biết'});
  const entry=await workspace.saveEntry({deck_id:deck.id,word:'deadline',meaning:'hạn chót'});
  await workspace.review({entryId:entry.id,rating:'easy'});
  assert.equal((await workspace.dueEntries()).length,0);
  await workspace.setMastery(entry.id,0);
  assert.equal((await workspace.dueEntries())[0].id,entry.id);
  assert.equal((await workspace.progress()).reviews,1);
});


test('bổ sung ví dụ còn trống vào bộ đã nạp, giữ ví dụ riêng và tiến độ ôn', async()=>{
 const workspace=createWorkspace({storage:memoryStorage()});
 await workspace.savePlan({track:'LR',current_score:0,target_score:350,daily_minutes:20,exam_date:'2027-03-01'});
 const original=[{id:'sync-a',word:'invoice',meaning:'hóa đơn',level:350,example:'',translation:''},
 {id:'sync-b',word:'chair',meaning:'ghế',level:350,example:'',translation:''},
 {id:'sync-c',word:'file',meaning:'tệp',level:350,example:'',translation:''}];
 const deck=await workspace.ensureCourseCatalogue(original);
 const entries=await workspace.listEntries(deck.id);
 await workspace.saveEntry({...entries[0],note:'Ghi chú của tôi'});
 await workspace.saveEntry({...entries[1],example:'My chair is green.',translation:'Ghế của tôi màu xanh.'});
 await workspace.saveEntry({...entries[2],example:'I keep a file here.',translation:''});
 await workspace.review({entryId:entries[0].id,rating:'good'});
 const updated=original.map(row=>({...row,example:row.word==='invoice'?'Please pay the invoice.':'Take a chair.',translation:'Ví dụ mới'}));
 await workspace.ensureCourseCatalogue(updated);
 const after=await workspace.listEntries(deck.id);
 assert.equal(after.length,3);
 assert.equal(after[0].id,entries[0].id);
 assert.equal(after[0].example,'Please pay the invoice.');
 assert.equal(after[0].translation,'Ví dụ mới');
 assert.equal(after[0].note,'Ghi chú của tôi');
 assert.equal(after[1].example,'My chair is green.');
 assert.equal(after[1].translation,'Ghế của tôi màu xanh.');
 assert.equal(after[2].example,'I keep a file here.');
 assert.equal(after[2].translation,'');
 assert.equal((await workspace.progress()).reviews,1);
 await workspace.ensureCourseCatalogue(updated);
 assert.deepEqual(await workspace.listEntries(deck.id),after);
});


test('sửa lỗi từ nguồn khi thêm ví dụ, chỉ với mục còn nguyên nghĩa và chưa có câu riêng',async()=>{
 const workspace=createWorkspace({storage:memoryStorage()});
 await workspace.savePlan({track:'LR',current_score:0,target_score:350,daily_minutes:20,exam_date:'2027-03-01'});
 const source=[{id:'source-fix-a',word:'Teacher',meaning:'pronunciation note',pos:'n',level:350},
 {id:'source-fix-b',word:'On track ipa',meaning:'find',pos:'',level:350},
 {id:'source-fix-c',word:'Risk',meaning:'risk',pos:'adj',level:350},{id:'source-fix-d',word:'predo',meaning:'làm trước',pos:'v',patterns:[{form:'predo → predid → predone',meaning:'Dạng động từ'}],level:350}];
 const deck=await workspace.ensureCourseCatalogue(source);
 const before=await workspace.listEntries(deck.id);
 await workspace.saveEntry({...before[1],meaning:'Nghĩa tôi tự sửa'});
 await workspace.saveEntry({...before[2],example:'My own risk example.',translation:'Câu riêng.'});
 const corrected=source.map((row,i)=>({...row,word:i===1?'On track':i===3?'do in advance':row.word,meaning:i===0?'Giáo viên':i===1?'Đúng tiến độ':row.meaning,pos:i===2?'n':row.pos,source_correction:{word:row.word,meaning:row.meaning,pos:row.pos,ipa:'',patterns:row.patterns||[]},patterns:[],example:i===0?'The teacher explained the lesson.':i===3?'There are tasks we can do in advance.':'The project is on track.',translation:'Câu biên soạn mới.'}));
 await workspace.ensureCourseCatalogue(corrected);
 const after=await workspace.listEntries(deck.id);
 assert.equal(after.length,4);
 assert.equal(after[0].id,before[0].id);
 assert.equal(after[0].meaning,'Giáo viên');
 assert.equal(after[0].example,'The teacher explained the lesson.');
 assert.equal(after[1].meaning,'Nghĩa tôi tự sửa');
 assert.equal(after[1].example,'');
 assert.equal(after[2].pos,'adj');
 assert.equal(after[2].example,'My own risk example.');
 assert.equal(after[3].word,'do in advance');
 assert.deepEqual(after[3].patterns,[]);
});


test('sửa câu mẫu đã phát hành chỉ khi cặp câu nguồn chưa bị người học thay đổi',async()=>{
 const workspace=createWorkspace({storage:memoryStorage()});
 await workspace.savePlan({track:'LR',current_score:0,target_score:350,daily_minutes:20,exam_date:'2027-03-01'});
 const source=[{id:'old-example-a',word:'quote',meaning:'báo giá',pos:'n',level:350,example:'Please quote a price.',translation:'Vui lòng báo giá.'},{id:'old-example-b',word:'characteristic',meaning:'đặc tính',pos:'n',level:350,example:'A characteristic greeting.',translation:'Một lời chào đặc trưng.'}];
 const deck=await workspace.ensureCourseCatalogue(source);
 const entries=await workspace.listEntries(deck.id);
 await workspace.saveEntry({...entries[0],note:'Giữ ghi chú'});
 await workspace.saveEntry({...entries[1],example:'Patience is a characteristic.',translation:'Sự kiên nhẫn là một đặc tính.'});
 await workspace.review({entryId:entries[0].id,rating:'good'});
 const updated=source.map(row=>({...row,example:row.word==='quote'?'The hotel sent a quote.':'Honesty is an important characteristic.',translation:'Câu đã sửa.',example_correction:{example:row.example,translation:row.translation}}));
 await workspace.ensureCourseCatalogue(updated);
 const after=await workspace.listEntries(deck.id);
 assert.equal(after[0].id,entries[0].id);
 assert.equal(after[0].example,'The hotel sent a quote.');
 assert.equal(after[0].translation,'Câu đã sửa.');
 assert.equal(after[0].note,'Giữ ghi chú');
 assert.equal(after[1].example,'Patience is a characteristic.');
 assert.equal(after[1].translation,'Sự kiên nhẫn là một đặc tính.');
 assert.equal((await workspace.progress()).reviews,1);
 await workspace.ensureCourseCatalogue(updated);
 assert.deepEqual(await workspace.listEntries(deck.id),after);
});


test('chỉ báo lưu thành công sau khi nơi lưu dữ liệu dùng thử xác nhận',async()=>{
 let acknowledge,finished=false;
 const storage=memoryStorage({},()=>new Promise(resolve=>{acknowledge=resolve;}));
 const workspace=createWorkspace({storage});
 const saving=workspace.createDeck({name:'Bộ từ dung lượng lớn'}).then(()=>{finished=true;});
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(typeof acknowledge,'function');
 assert.equal(finished,false);
 acknowledge();
 await saving;
 assert.equal(finished,true);
});


test('không đổi mục nguồn thành từ đã tồn tại khi người học có bản riêng cùng nghĩa mới',async()=>{
 const workspace=createWorkspace({storage:memoryStorage()});
 await workspace.savePlan({track:'LR',current_score:0,target_score:350,daily_minutes:20,exam_date:'2027-03-01'});
 const source={id:'conflicting-source',word:'Teacher',meaning:'pronunciation note',level:350};
 const deck=await workspace.ensureCourseCatalogue([source]);
 await workspace.saveEntry({deck_id:deck.id,word:'Teacher',meaning:'Giáo viên',example:'My teacher is helpful.',translation:'Giáo viên của tôi hay giúp đỡ.'});
 await workspace.ensureCourseCatalogue([{...source,meaning:'Giáo viên',source_correction:{word:'Teacher',meaning:'pronunciation note'},example:'The teacher explained the lesson.',translation:'Giáo viên giải thích bài học.'}]);
 const entries=await workspace.listEntries(deck.id);
 assert.equal(entries.length,2);
 assert.equal(entries.filter(row=>row.meaning==='Giáo viên').length,1);
 assert.equal(entries.find(row=>row.meaning==='Giáo viên').example,'My teacher is helpful.');
});

test('nhập đủ năm trường, nhận cột Câu ví dụ có hoặc không có tiêu đề, thiếu thì để trống', async () => {
  const workspace=createWorkspace({storage:memoryStorage()});
  const deck=await workspace.createDeck({name:'Năm cột'});
  const rows=await workspace.previewImport({deckId:deck.id,rows:[
    ['STT','Từ mới','Từ loại','Phiên âm','Nghĩa của từ','Câu ví dụ'],
    ['1','resolve','v','/rɪˈzɑːlv/','giải quyết','We need to resolve this issue.'],
    ['2','deadline','','','hạn chót','']
  ]});
  assert.deepEqual(rows.map(({word,pos,ipa,meaning,example})=>({word,pos,ipa,meaning,example})),[
    {word:'resolve',pos:'v',ipa:'/rɪˈzɑːlv/',meaning:'giải quyết',example:'We need to resolve this issue.'},
    {word:'deadline',pos:'',ipa:'',meaning:'hạn chót',example:''}
  ]);
  await workspace.importEntries(deck.id,rows);
  assert.equal((await workspace.listEntries(deck.id)).find(r=>r.word==='resolve').example,'We need to resolve this issue.');
  const bare=await workspace.previewImport({rows:[['1','consume','v','/kənˈsuːm/','tiêu thụ','We consume less energy now.'],['2','abide by','','','tuân theo','']]});
  assert.deepEqual(bare.map(({meaning,example})=>({meaning,example})),[{meaning:'tiêu thụ',example:'We consume less energy now.'},{meaning:'tuân theo',example:''}]);
  const noExample=await workspace.previewImport({rows:[['1','consume','tiêu thụ','sử dụng hết']]});
  assert.equal(noExample[0].example,'');
});

test('reopening a goal only sends vocabulary that is missing or changed', async () => {
 const storage=memoryStorage(),sent=[];const seedCourse=storage.seedCourse;
 storage.seedCourse=(level,items,at)=>{sent.push(items.map(item=>item.catalogue_id));return seedCourse(level,items,at);};
 const workspace=createWorkspace({storage,now:()=>new Date('2026-11-29T02:00:00Z')});
 const catalogue=[{id:'a',word:'invoice',meaning:'hóa đơn',level:350,topic:'Tài chính',example:'Please pay the invoice.',translation:'Vui lòng thanh toán hóa đơn.'},
 {id:'b',word:'chair',meaning:'ghế',level:350,topic:'Đời sống',example:'Take a chair.',translation:'Hãy lấy một chiếc ghế.'}];
 await workspace.savePlan({track:'LR',current_score:0,target_score:350,daily_minutes:20,exam_date:'2027-03-01'});
 const course=await workspace.ensureCourseCatalogue(catalogue);
 assert.deepEqual(sent.flat().sort(),['a','b']);
 sent.length=0;
 assert.equal((await workspace.ensureCourseCatalogue(catalogue)).id,course.id);
 assert.deepEqual(sent.flat(),[]);
 const [invoice]=(await workspace.listEntries(course.id)).filter(entry=>entry.word==='invoice');
 await workspace.saveEntry({...invoice,meaning:'hóa đơn riêng của tôi'});
 await workspace.ensureCourseCatalogue(catalogue);
 assert.deepEqual(sent.flat(),[],'a personal edit is not a reason to resend');
 await workspace.ensureCourseCatalogue([...catalogue.slice(0,1),{...catalogue[1],example:'Take a seat on the chair.'},{id:'c',word:'desk',meaning:'bàn',level:350,topic:'Đời sống',example:'Sit at the desk.',translation:'Ngồi vào bàn.'}]);
 assert.deepEqual(sent.flat().sort(),['b','c']);
});

