import test from 'node:test';
import assert from 'node:assert/strict';
import { planSessions, orderWords } from '../dist/core/schedule.js';

let n = 0;
const row = (word, topic, extra = {}) => ({ id: 'id' + (++n), word, topic, level: 350, catalogue_id: 'c' + n, progress: null, ...extra });
const words = sessions => sessions.map(s => s.entries.map(e => e.word));

test('a word family shares one topic, sits together and is learned in one session', () => {
  const rows = [row('Manage', 'Đời sống'), row('Budget', 'Công việc'), row('Manager', 'Tuyển dụng'), row('Agenda', 'Công việc'),
    row('Management', 'Công việc'), row('Desk', 'Công việc'), row('Chair', 'Đời sống')];
  const { sessions } = planSessions(rows, { capacity: 2, start: '2026-12-01', deckId: 'd' });
  const holder = sessions.filter(s => s.entries.some(e => /^Manage/.test(e.word)));
  assert.equal(holder.length, 1);
  assert.deepEqual(holder[0].entries.map(e => e.word).filter(w => /^Manage/.test(w)), ['Manage', 'Manager', 'Management']);
  assert.equal(words(sessions).flat().length, rows.length, 'no word is lost or repeated');
});

test('sessions hold the daily capacity, run over only to finish a family', () => {
  const rows = ['Agenda', 'Budget', 'Chair', 'Desk', 'Email'].map(w => row(w, 'Công việc'));
  const { sessions } = planSessions(rows, { capacity: 2, start: '2026-12-01', deckId: 'd' });
  assert.deepEqual(words(sessions), [['Agenda', 'Budget'], ['Chair', 'Desk'], ['Email']]);
});

test('topics come in Vietnamese order with your own words last, one day per session', () => {
  const rows = [row('mine', 'Từ bạn thêm', { catalogue_id: null }), row('Ticket', 'Du lịch'), row('Agenda', 'Công việc'), row('Bank', 'Tài chính')];
  const { sessions, topics } = planSessions(rows, { capacity: 5, start: '2026-12-30', deckId: 'd' });
  assert.deepEqual(topics.map(t => t.topic), ['Công việc', 'Du lịch', 'Tài chính', 'Từ bạn thêm']);
  assert.deepEqual(sessions.map(s => s.date), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
});

test('started and finished words are counted per session', () => {
  const rows = [row('Agenda', 'Công việc', { progress: { repetitions: 1 } }), row('Budget', 'Công việc')];
  const [session] = planSessions(rows, { capacity: 5, start: '2026-12-01', deckId: 'd' }).sessions;
  assert.equal(session.started, 1);
  assert.equal(session.complete, false);
});

test('the word list uses the same family order as the roadmap', () => {
  const rows = [row('Manager', 'Tuyển dụng'), row('Budget', 'Công việc'), row('Manage', 'Đời sống'), row('Investor', 'Tài chính'), row('Invest', 'Tài chính')];
  assert.deepEqual(orderWords(rows).map(r => r.word), ['Budget', 'Manage', 'Manager', 'Invest', 'Investor']);
  assert.equal(orderWords(rows).find(r => r.word === 'Manager').topic, 'Đời sống');
  assert.equal(rows[0].topic, 'Tuyển dụng', 'the caller\'s rows are not changed');
});
