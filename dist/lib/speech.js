// Turns lesson text into spoken steps: one step per dialogue turn, each with the best free voice on the device.
// The Web Speech API does not report gender, so it is read from well-known voice names.
const LABEL = /^([A-Z][a-z]+(?: \d)?):\s+/;
const FEMALE = /\b(female|aria|jenny|zira|samantha|susan|hazel|libby|sonia|natasha|michelle|ava|emma|ana|sara|clara|jane|nancy|elizabeth|karen|moira|tessa|fiona|victoria|allison|catherine|linda|heather|google us english)\b/i;
const MALE = /\b(male|guy|andrew|david|mark|ryan|christopher|eric|brian|roger|steffan|william|daniel|alex|fred|tom|oliver|george|james|thomas|liam)\b/i;

const score = v => (/natural|online|neural/i.test(v.name) ? 10 : /google/i.test(v.name) ? 5 : 0) + (v.lang === 'en-US' ? 2 : 1);
const genderOf = v => FEMALE.test(v.name) ? 'female' : MALE.test(v.name) ? 'male' : '';

export function planSpeech(text, voices) {
  const english = voices.filter(v => /^en/i.test(v.lang)).sort((a, b) => score(b) - score(a));
  const pools = { female: english.filter(v => genderOf(v) === 'female'), male: english.filter(v => genderOf(v) === 'male') };
  const lines = String(text).split('\n').filter(line => line.trim());
  if (!lines.length || !lines.every(line => LABEL.test(line))) return [{ text: String(text), voice: english[0] }];

  const assigned = new Map(), used = { female: 0, male: 0 };
  let named = 0;
  const voiceFor = speaker => {
    if (!assigned.has(speaker)) {
      // Man/Woman are fixed; other names alternate female, male in order of appearance.
      const gender = /^Woman/.test(speaker) ? 'female' : /^Man/.test(speaker) ? 'male' : named++ % 2 ? 'male' : 'female';
      const pool = pools[gender].length ? pools[gender] : english;
      assigned.set(speaker, pool.length ? pool[used[gender]++ % pool.length] : undefined);
    }
    return assigned.get(speaker);
  };
  return lines.map(line => { const speaker = line.match(LABEL)[1]; return { text: line.replace(LABEL, ''), voice: voiceFor(speaker) }; });
}
