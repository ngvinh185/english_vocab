import { familyKey } from './family.js';

// Orders a goal's words for study: by topic (Vietnamese order, your own words last), word families
// (manage / manager / management) moved to one topic and kept side by side under their root.
// Rows need { id, word, topic, level, catalogue_id }; returns copies with the family's topic.
export function orderWords(rows) {
  const copies = rows.map(row => ({ ...row, family: familyKey(row.word) }));
  const families = new Map();
  for (const row of copies) if (row.family) (families.get(row.family) || families.set(row.family, []).get(row.family)).push(row);
  for (const members of families.values()) {
    if (members.length < 2) { members[0].family = null; continue; }
    // The topic most members share; on a tie the root word's (shortest member).
    const byRoot = [...members].sort((a, b) => a.word.length - b.word.length || a.word.localeCompare(b.word, 'en')), count = new Map();
    for (const m of members) count.set(m.topic, (count.get(m.topic) || 0) + 1);
    const top = Math.max(...count.values()), topic = byRoot.find(m => count.get(m.topic) === top).topic;
    const level = Math.min(...members.map(m => m.level));
    for (const m of members) Object.assign(m, { topic, anchorLevel: level, anchorWord: byRoot[0].word });
  }
  const own = topic => topic === 'Từ bạn thêm';
  return copies.sort((a, b) => own(a.topic) - own(b.topic) || a.topic.localeCompare(b.topic, 'vi')
    || (a.anchorLevel ?? a.level) - (b.anchorLevel ?? b.level) || Number(!a.catalogue_id) - Number(!b.catalogue_id)
    || (a.anchorWord || a.word).localeCompare(b.anchorWord || b.word, 'en') || a.word.length - b.word.length
    || a.word.localeCompare(b.word, 'en') || String(a.id).localeCompare(String(b.id)));
}

// Splits ordered words into one session per day from `start` (YYYY-MM-DD), `capacity` new words each.
// A session runs a few words over capacity rather than split a word family across two days.
export function planSessions(rows, { capacity, start, deckId }) {
  const ordered = orderWords(rows), sessions = [], topics = [];
  for (let offset = 0; offset < ordered.length;) {
    const topic = ordered[offset].topic, batch = [ordered[offset]];
    const fits = next => next && next.topic === topic && (batch.length < capacity || (next.family && next.family === batch.at(-1).family));
    while (fits(ordered[offset + batch.length])) batch.push(ordered[offset + batch.length]);
    const index = sessions.length, date = new Date(start + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + index);
    const topicOffset = offset - ordered.findIndex(row => row.topic === topic);
    const started = batch.filter(row => row.progress?.repetitions > 0).length;
    sessions.push({ id: deckId + ':' + topic + ':' + topicOffset, index, topic, date: date.toISOString().slice(0, 10), entries: batch, started, complete: started === batch.length });
    offset += batch.length;
  }
  for (const session of sessions) {
    let summary = topics.at(-1);
    if (summary?.topic !== session.topic) topics.push(summary = { topic: session.topic, total: 0, started: 0 });
    summary.total += session.entries.length; summary.started += session.started;
  }
  return { sessions, topics };
}
