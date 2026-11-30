import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudStorage } from '../dist/lib/cloud.js';

// A stand-in for supabase-js that keeps rows per table and counts read requests.
function fakeClient(tables) {
  const reads = [];
  const client = {
    reads,
    from(table) {
      const rows = tables[table] ||= [];
      return {
        select: () => ({ eq: () => ({ order: () => ({ range: async (start, end) => {
          reads.push(table);
          if (client.failNext) { client.failNext = false; return { data: null, error: { message: 'offline' } }; }
          return { data: rows.slice(start, end + 1).map(row => ({ ...row })), error: null };
        } }) }) }),
        upsert: row => ({ select: () => ({ single: async () => { const i = rows.findIndex(r => r.id === row.id); if (i < 0) rows.push(row); else rows[i] = row; return { data: row, error: null }; } }) }),
        delete: () => ({ eq: (column, id) => ({ eq: async () => { const i = rows.findIndex(r => r.id === id); if (i >= 0) rows.splice(i, 1); return { error: null }; } }) }),
      };
    },
    rpc: async (name, args) => {
      if (name === 'record_review') tables.review_events.push(args.p_event);
      if (name === 'seed_course_catalogue') tables.entries.push(...args.p_items.map(item => ({ id: item.catalogue_id, word: item.word })));
      return { data: {}, error: null };
    },
  };
  return client;
}

const seed = () => ({ entries: [{ id: 'a', word: 'invoice' }], review_events: [], review_states: [], decks: [] });

test('reading the same table twice asks Supabase once', async () => {
  const client = fakeClient(seed()), storage = cloudStorage(client, 'u1');
  const [first, second] = await Promise.all([storage.read('entries'), storage.read('entries')]);
  assert.deepEqual(first.map(r => r.word), ['invoice']);
  assert.deepEqual(second.map(r => r.word), ['invoice']);
  await storage.read('entries');
  assert.deepEqual(client.reads, ['entries']);
});

test('a write makes the next read fetch fresh rows', async () => {
  const client = fakeClient(seed()), storage = cloudStorage(client, 'u1');
  await storage.read('entries');
  await storage.put('entries', { id: 'b', word: 'receipt' });
  assert.deepEqual((await storage.read('entries')).map(r => r.word).sort(), ['invoice', 'receipt']);
  await storage.remove('entries', 'a');
  assert.deepEqual((await storage.read('entries')).map(r => r.word), ['receipt']);
  await storage.seedCourse(350, [{ catalogue_id: 'c', word: 'desk' }]);
  assert.deepEqual((await storage.read('entries')).map(r => r.word).sort(), ['desk', 'receipt']);
  await storage.read('review_events');
  await storage.recordReview({ id: 'e1' }, { id: 's1' });
  assert.deepEqual((await storage.read('review_events')).map(r => r.id), ['e1']);
});

test('changing returned rows does not change what the next read returns', async () => {
  const storage = cloudStorage(fakeClient(seed()), 'u1');
  const rows = await storage.read('entries');
  rows[0].word = 'changed'; rows.push({ id: 'x' });
  assert.deepEqual(await storage.read('entries'), [{ id: 'a', word: 'invoice' }]);
});

test('a failed read is not remembered', async () => {
  const client = fakeClient(seed()), storage = cloudStorage(client, 'u1');
  client.failNext = true;
  await assert.rejects(storage.read('entries'), /offline/);
  assert.deepEqual((await storage.read('entries')).map(r => r.word), ['invoice']);
});

test('live changes from elsewhere clear the cache and refresh, but our own echoes do not', async () => {
  const client = fakeClient(seed()), handlers = [];
  client.channel = () => { const ch = { on: (type, filter, fn) => { handlers.push({ filter, fn }); return ch; }, subscribe: () => ch }; return ch; };
  client.removeChannel = () => { client.removed = true; };
  const storage = cloudStorage(client, 'u1');
  let calls = 0;
  const stop = storage.watch(() => calls++);
  assert.equal(handlers.find(h => h.filter.table === 'entries').filter.filter, 'user_id=eq.u1');
  assert.equal(handlers.find(h => h.filter.table === 'profiles').filter.filter, 'id=eq.u1');
  await storage.put('entries', { id: 'b', word: 'receipt' });
  handlers[0].fn();
  await new Promise(r => setTimeout(r, 450));
  assert.equal(calls, 0);
  await storage.read('entries');
  client.reads.length = 0;
  const realNow = Date.now; Date.now = () => realNow() + 5000;
  try { handlers[0].fn(); } finally { Date.now = realNow; }
  await new Promise(r => setTimeout(r, 450));
  assert.equal(calls, 1);
  await storage.read('entries');
  assert.deepEqual(client.reads, ['entries']);
  stop();
  assert.equal(client.removed, true);
});
