// Word families (manage / manager / management): strip derivational suffixes down to a shared root.
// shortcut: suffix rules, not a dictionary of lemmas; a few look-alikes may still pair up, add them to the tests when found.
const SUFFIXES = ['ization','isation','ication','iveness','fulness','ability','ibility','icant','ial','ments','ment','ness','ities','ity',
  'ions','ion','ives','ive','ance','ancy','ence','ency','ant','ent','ers','er','ors','or','ees','ee','ally','al','ly','ful',
  'able','ible','ing','ed','ist','ism','ize','ise','ify','ous','ory','y','e','s'];

// Look-alikes the rules would pair with an unrelated word (sign/signal, customer/customs), found by reviewing the catalogue.
const STANDS_ALONE = new Set(['signal','customs','form','experiment','installment','department','scaly','authentication','directory',
  'party','vacation','premiere','rehear','conservative','intern','mentor','folder','professor','conductive',
  'memorial','official','specify','confidential','substantial']);

export function familyKey(word) {
  let w = String(word || '').replace(/\s*\(.*?\)\s*/g, '').trim().toLowerCase();
  if (!/^[a-z]+$/.test(w) || STANDS_ALONE.has(w)) return null;
  for (let round = 0; round < 2; round++) {
    // Dropping a lone "e"/"s" needs a longer root so "spine" does not collapse onto "spin"; "-eed" is part of the word (feed, need).
    const suffix = SUFFIXES.find(s => w.endsWith(s) && !(s === 'ed' && w.endsWith('eed')) && w.length - s.length >= (s === 'e' || s === 's' ? 5 : 4));
    if (!suffix) break;
    w = w.slice(0, -suffix.length);
  }
  return w.length >= 4 ? w : null;
}
