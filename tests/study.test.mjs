import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuestion, checkAnswer } from '../dist/core/study.js';

test('answer is checked on the device, ignoring case, spacing and a final full stop', () => {
  assert.deepEqual(checkAnswer('  wEALTH. ', { word: 'Wealth', meaning: 'Sự giàu có' }), { correct: true, expected: 'Wealth', explanation: 'Sự giàu có' });
  assert.equal(checkAnswer('look  forward to', { word: 'look forward to' }).correct, true);
  assert.equal(checkAnswer('welth', { word: 'Wealth' }).correct, false);
});

const attach = { word: 'Attach', pos: 'v', meaning: 'Đính kèm', example: 'Please attach the file to the email.' };

test('cloze question blanks the word in its example sentence', () => {
  const q = buildQuestion(attach, [attach], 'cloze');
  assert.equal(q.prompt, 'Please _____ the file to the email.');
});

const verbs = ['Send', 'Delete', 'Print', 'Save'].map(word => ({ word, pos: 'v', meaning: word }));
const nouns = ['Folder', 'Screen', 'Cable', 'Mouse', 'Laptop'].map(word => ({ word, pos: 'n', meaning: word }));

test('choice question offers four distinct options including the answer', () => {
  const q = buildQuestion(attach, [attach, ...verbs, ...nouns], 'cloze');
  assert.equal(q.choices.length, 4);
  assert.equal(new Set(q.choices).size, 4);
  assert.ok(q.choices.includes('Attach'));
});

test('wrong options share the answer part of speech so they fit the blank', () => {
  for (let i = 0; i < 20; i++) {
    const q = buildQuestion(attach, [attach, ...verbs, ...nouns], 'cloze');
    assert.deepEqual(q.choices.filter(w => nouns.some(n => n.word === w)), []);
  }
});

test('wrong options use any word when too few share the part of speech', () => {
  const q = buildQuestion(attach, [attach, verbs[0], ...nouns], 'quiz');
  assert.equal(q.choices.length, 4);
  assert.ok(q.choices.includes('Send'));
});

test('typing question names the part of speech in Vietnamese to tell synonyms apart', () => {
  assert.equal(buildQuestion(attach, [attach], 'typing').pos, 'động từ');
  assert.equal(buildQuestion({ ...attach, pos: 'noun phrase' }, [attach], 'typing').pos, 'cụm danh từ');
  assert.equal(buildQuestion({ ...attach, pos: '' }, [attach], 'typing').pos, '');
});

test('cloze blanks only whole words, not parts of other words', () => {
  const q = buildQuestion({ word: 'Rent', pos: 'n', meaning: 'Tiền thuê', example: 'My parent pays the rent.' }, [], 'cloze');
  assert.equal(q.prompt, 'My parent pays the _____.');
  assert.equal(q.blanks, 1);
});

test('cloze says how many blanks share the same word', () => {
  const q = buildQuestion({ word: 'Manager', pos: 'n', meaning: 'Quản lý', example: 'The manager asked the project manager for an update.' }, [], 'cloze');
  assert.equal(q.prompt, 'The _____ asked the project _____ for an update.');
  assert.equal(q.blanks, 2);
});

test('cloze question falls back to the meaning when the example lacks the word', () => {
  const q = buildQuestion({ ...attach, example: 'Send it today.' }, [attach], 'cloze');
  assert.equal(q.prompt, 'Đính kèm');
});
