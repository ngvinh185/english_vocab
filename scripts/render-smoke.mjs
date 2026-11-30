import { buildQuestion } from '../dist/core/study.js';
// Exercise the exported renderer with real workspace results; no browser claims.
import assert from 'node:assert/strict';
import {createWorkspace,memoryStorage} from '../dist/core/workspace.js';
import {shell,NAV,MODES} from '../dist/views.js';
import {VOCABULARY,PATTERNS,LESSONS,QUESTIONS,PRODUCTION} from '../dist/content.js';
import {readFile} from 'node:fs/promises';
import {courseEntries,catalogueMatches} from '../dist/catalogue.js';
const workspace=createWorkspace({storage:memoryStorage()});
await workspace.copyDeck({name:'Bộ kiểm tra',entries:[...VOCABULARY,...PATTERNS]});
const s={route:'home',user:null,profile:null,isAdmin:false,theme:'light',menu:false,error:'',query:'',deckId:'',masteryFilter:'all',decks:await workspace.listDecks(),entries:await workspace.listEntries(),due:await workspace.dueEntries(),progress:await workspace.progress(),plan:null,today:await workspace.todayPlan(),submissions:[],drafts:[],lessons:LESSONS,questions:QUESTIONS,customContent:[],sharedDecks:[],importRows:[],importRaw:null,importStatus:'',importColumns:{word:0,meaning:1},sheetIndex:0,lessonId:null,lessonFilter:'all',transcript:false,translation:false,audioRate:.8,dictation:null,study:null,practiceId:null,recording:false,recordingBlob:null,recordingUrl:null,writingDraft:'',exam:null,aiResult:'',aiPrompt:'',googleEnabled:false};
s.mistakes=await workspace.mistakes();
let count=0;
function render(label){const html=shell(s);assert.ok(html.includes("id='main-content'"),label);assert.ok(!html.includes('[object Object]'),label);count++;}
for(const route of [...NAV.map(row=>row[0]),'import','settings','sdk']){s.route=route;render(route);}
s.route='study';
for(const [mode]of MODES)for(const flipped of [false,true]){s.study={mode,index:0,entries:s.entries,question:buildQuestion(s.entries[0],s.entries,mode),flipped,result:null};render(mode);}
s.study={mode:'flashcard',index:1,entries:s.entries.slice(0,1)};render('study complete');s.study=null;
for(const mode of ['login','signup','reset']){s.authPage={mode,email:'hoc@vien.vn'};render('auth '+mode);if(!shell(s).includes("id='auth-form'"))throw new Error('auth page lost its form');}s.authPage=null;
s.route='lessons';for(const lesson of LESSONS)for(const transcript of [false,true]){s.lessonId=lesson.id;s.transcript=transcript;s.translation=true;render('lesson '+lesson.id);}s.lessonId=null;
s.route='skills';for(const practice of PRODUCTION){s.practiceId=practice.id;render(practice.id);}s.practiceId=null;
s.route='exam';s.exam={title:'Bài kiểm tra',questions:QUESTIONS,answers:[],index:0,startedAt:Date.now(),endsAt:Date.now()+60000,finished:false};render('exam active');
s.exam.finished=true;s.exam.answers=QUESTIONS.map(q=>({value:q.options[q.answerIndex],correct:true}));render('exam finished');s.exam=null;
s.route='import';s.importRows=await workspace.previewImport({deckId:s.decks[0].id,text:'word,meaning\nreceipt,biên nhận',format:'csv'});render('import preview');
s.route='community';s.isAdmin=true;render('admin');s.route='sdk';render('SDK owner');
console.log('Rendered '+count+' route and learning states without template errors. Browser interaction still requires manual QA.');

s.catalogue=JSON.parse(await readFile(new URL('../dist/data/catalogue.json',import.meta.url),'utf8'));
s.catalogueProgress=await workspace.catalogueProgress(s.catalogue.entries);
s.route='catalogue';
for(const level of [350,550,750,900]){s.catalogueLevel=level;render('catalogue '+level);}
assert.ok(!NAV.some(row=>['skills','exam'].includes(row[0])));
assert.ok(courseEntries(s.catalogue.entries,350).every(entry=>entry.level===350));
assert.ok(courseEntries(s.catalogue.entries,900).length>=courseEntries(s.catalogue.entries,350).length);
const first=s.catalogue.entries[0];
if(first){s.catalogueQuery=first.word;s.cataloguePage=0;render('catalogue search');assert.ok(catalogueMatches(first,{query:first.word}));}
s.route='roadmap';s.plan={track:'LR',target_score:750,exam_date:'2027-03-01',daily_minutes:20};render('vocabulary roadmap');
console.log('Catalogue targets, search and vocabulary roadmap rendered successfully.');

// Video lookup is available on the card back for complete phrases, including personal imports.
s.route='study';
s.study={mode:'flashcard',index:0,entries:[{id:'video-phrase',word:"look forward to",meaning:'mong đợi',example:'I look forward to meeting you.',translation:'Tôi mong được gặp bạn.'}],flipped:true};
let videoCard=shell(s);
assert.ok(videoCard.includes('https://youglish.com/pronounce/look%20forward%20to/english'));
assert.ok(videoCard.includes('Tìm ví dụ video'));
assert.ok(videoCard.includes("target='_blank' rel='noopener noreferrer'"));
s.study.entries[0].word="how's it going? <test>";
videoCard=shell(s);
assert.ok(videoCard.includes('how%27s%20it%20going%3F%20%3Ctest%3E/english'));
assert.ok(!videoCard.includes('how\'s it going? <test>'));
s.study.entries[0].word='get on (phr v)';
assert.ok(shell(s).includes('https://youglish.com/pronounce/get%20on/english'));
console.log('Flashcards offer safely encoded external video searches for words and phrases.');
