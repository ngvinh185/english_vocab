import { posLabel } from '../lib/dictionary.js';

// One study question: what to show and which answers to offer, for a given entry and mode.
export const shuffle = items => { const values = [...items]; for (let i = values.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [values[i], values[j]] = [values[j], values[i]]; } return values; };

const clean = text => String(text || '').normalize('NFC').trim().toLocaleLowerCase().replace(/\s+/g, ' ').replace(/[.!?]+$/, '');
export const checkAnswer = (value, entry) => ({ correct: clean(value) === clean(entry.word), expected: entry.word, explanation: entry.meaning });

export function buildQuestion(entry, pool, mode) {
  const example = entry.example || '';
  const escaped = entry.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Whole words only, so "rent" does not blank part of "parent".
  let blanks = 0;
  const blanked = example.replace(new RegExp(`(?<!\\p{L})${escaped}(?!\\p{L})`, 'giu'), () => { blanks++; return '_____'; });
  const cloze = mode === 'cloze' && blanks > 0;
  const prompt = cloze ? blanked : entry.meaning;
  const others = [...new Set(pool.map(item => item.word))].filter(word => word !== entry.word);
  const samePos = new Set(pool.filter(item => item.pos && item.pos === entry.pos).map(item => item.word));
  const near = others.filter(word => samePos.has(word));
  // Same part of speech keeps every option grammatical in the blank; top up from the rest when there are too few.
  const wrong = [...shuffle(near), ...shuffle(others.filter(word => !samePos.has(word)))].slice(0, 3);
  return { prompt, blanks: cloze ? blanks : 0, pos: posLabel(entry.pos), choices: shuffle([entry.word, ...wrong]) };
}
