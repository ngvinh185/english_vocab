import test from 'node:test';
import assert from 'node:assert/strict';
import { planSpeech } from '../dist/lib/speech.js';

const voice = (name, lang = 'en-US') => ({ name, lang });

test('dialogue is split into turns without the speaker labels', () => {
  const plan = planSpeech('Woman: Good morning.\nMan: Hi there. How are you?', []);
  assert.deepEqual(plan.map(step => step.text), ['Good morning.', 'Hi there. How are you?']);
});

test('dialogue labelled with names is split too', () => {
  const plan = planSpeech('Lan: Has it arrived?\nDavid: Not yet.', []);
  assert.deepEqual(plan.map(step => step.text), ['Has it arrived?', 'Not yet.']);
});

const voices = [
  voice('Microsoft David - English (United States)'),
  voice('Microsoft Zira - English (United States)'),
  voice('Microsoft Aria Online (Natural) - English (United States)'),
  voice('Microsoft Guy Online (Natural) - English (United States)'),
  voice('Microsoft Andrew Online (Natural) - English (United States)'),
  voice('Google Deutsch', 'de-DE'),
];

test('passage uses the most natural English voice on the device', () => {
  assert.equal(planSpeech('Welcome aboard.', voices)[0].voice.name, 'Microsoft Aria Online (Natural) - English (United States)');
});

test('women and men in a dialogue get natural female and male voices', () => {
  const plan = planSpeech('Woman: Hello.\nMan: Hi.', voices);
  assert.match(plan[0].voice.name, /Aria/);
  assert.match(plan[1].voice.name, /Guy|Andrew/);
});

test('two men in one conversation get different voices', () => {
  const plan = planSpeech('Man 1: Ready?\nWoman: Yes.\nMan 2: Let us start.', voices);
  assert.notEqual(plan[0].voice.name, plan[2].voice.name);
  assert.match(plan[2].voice.name, /Guy|Andrew|David/);
});

test('named speakers alternate between female and male voices', () => {
  const plan = planSpeech('Lan: Has it arrived?\nDavid: Not yet.\nLan: Okay.', voices);
  assert.equal(plan[0].voice.name, plan[2].voice.name);
  assert.notEqual(plan[0].voice.name, plan[1].voice.name);
});

test('Google voices beat the old desktop voices when no natural voice exists', () => {
  const plain = [voice('Microsoft David - English (United States)'), voice('Google US English'), voice('Google UK English Male', 'en-GB')];
  const plan = planSpeech('Woman: Hello.\nMan: Hi.', plain);
  assert.equal(plan[0].voice.name, 'Google US English');
  assert.equal(plan[1].voice.name, 'Google UK English Male');
});

test('speech still works when the device has no English voices', () => {
  const plan = planSpeech('Woman: Hello.\nMan: Hi.', [voice('Google Deutsch', 'de-DE')]);
  assert.deepEqual(plan.map(step => step.voice), [undefined, undefined]);
});

test('plain text is read as one passage', () => {
  const plan = planSpeech('NOTICE\n\nThe office closes at noon.', []);
  assert.deepEqual(plan.map(step => step.text), ['NOTICE\n\nThe office closes at noon.']);
});
