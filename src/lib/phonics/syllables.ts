/**
 * Phonics-style syllable splitter.
 *
 * Design goals (primary school, HK):
 *  - "information"  -> in · for · ma · tion   (matches how teachers say it)
 *  - "apple"        -> ap · ple
 *  - "rabbit"       -> rab · bit
 *  - "student"      -> stu · dent
 *
 * Method:
 *  1. peel off a final "-le" chunk (ap·ple) or a silent "-e" (ma·ke),
 *  2. cut the word into atomic units (digraphs, vowel teams, r-controlled
 *     vowels, -tion/-sion chunks stay together),
 *  3. split between vowels using the school syllable-division rules:
 *        V|CV  (one consonant)      -> open   syllable  ti·ger
 *        VC|CV (two+ consonants)    -> closed syllable  rab·bit
 *  4. classify each syllable so the sound rules know what to do.
 *
 * The engine is a fast first draft; the AI coach can verify/correct it
 * (see ai/lesson.ts) and the result is cached per word.
 */

export type UnitKind = 'cons' | 'vowel' | 'rvowel' | 'team' | 'chunk';

export interface Unit {
  text: string;
  kind: UnitKind;
  vowel: boolean;
}

/** Multi-letter sounds that must never be cut apart. */
const CHUNKS = [
  'tion', 'sion', 'cian', 'tious', 'cious', 'ture', 'sure', 'cial', 'tial',
];

const TEAMS = [
  'igh', 'ough', 'eau',
  'air', 'ear', 'eer', 'ire', 'ore', 'are',
  'ai', 'ay', 'au', 'aw', 'ea', 'ee', 'ei', 'eo', 'ey', 'eu', 'ew',
  'ie', 'oa', 'oe', 'oi', 'oy', 'oo', 'ou', 'ow', 'ui', 'ue',
];

const R_VOWELS = ['ar', 'er', 'ir', 'or', 'ur', 'yr'];

/** Consonant digraphs kept as one unit so counting consonants stays right. */
const CONS_UNITS = [
  'tch', 'dge', 'sch',
  'sh', 'ch', 'th', 'ph', 'wh', 'ck', 'ng', 'qu', 'gh', 'nk',
];

/** Final "-le" chunks: the consonant + le forms its own syllable (ap·ple). */
const LE_CHUNK = /([bcdfgkmnprstvz])le$/;

/** Silent-e pattern: vowel + single consonant + final e (ma·ke, cub·e). */
const MAGIC_E = /^(.*[aeiou][b-df-hj-np-tv-xz])e$/;

export interface RawSyllable {
  text: string;
  /** Did a silent final -e belong to this (last) syllable? */
  silentE: boolean;
  /** Does that silent e make the vowel LONG (make / change — but not cabbage)? */
  magic?: boolean;
}

function onlyLetters(word: string): string {
  return word.toLowerCase().replace(/[^a-z]/g, '');
}

/** Longest entry in `list` that matches at the start of `rest`. */
function matchAny(list: string[], rest: string): string | null {
  let best: string | null = null;
  for (const entry of list) {
    if (rest.startsWith(entry) && (!best || entry.length > best.length)) {
      best = entry;
    }
  }
  return best;
}

function tokenize(chunk: string): Unit[] {
  const units: Unit[] = [];
  let i = 0;
  while (i < chunk.length) {
    const rest = chunk.slice(i);
    const one = chunk[i];

    const hit = (text: string, kind: UnitKind, vowel: boolean) => {
      units.push({ text, kind, vowel });
      i += text.length;
    };

    const chunkHit = matchAny(CHUNKS, rest);
    const consHit = matchAny(CONS_UNITS, rest);
    const rHit = matchAny(R_VOWELS, rest);
    const teamHit = matchAny(TEAMS, rest);

    if (chunkHit) hit(chunkHit, 'chunk', true);
    else if (consHit) hit(consHit, 'cons', false);
    else if (rHit) hit(rHit, 'rvowel', true);
    else if (teamHit) hit(teamHit, 'team', true);
    else if ('aeiou'.includes(one)) hit(one, 'vowel', true);
    else if (one === 'y' && isVowelY(chunk, i)) hit('y', 'vowel', true);
    else hit(one, 'cons', false);
  }
  return units;
}

/** y counts as a vowel when it is word-final or sits after a consonant. */
function isVowelY(word: string, index: number): boolean {
  if (index === word.length - 1) return true;
  const prev = word[index - 1];
  const next = word[index + 1];
  if (prev && !'aeiou'.includes(prev) && next && 'aeiou'.includes(next)) return false;
  return prev !== undefined && !'aeiou'.includes(prev);
}

/** School syllable-division: returns index where the next syllable starts. */
function splitIndex(units: Unit[]): number | null {
  const firstVowel = units.findIndex((u) => u.vowel);
  if (firstVowel === -1) return null;

  const afterNucleus = firstVowel + 1;
  if (afterNucleus >= units.length) return null; // syllable ends on a vowel

  let consonants = 0;
  while (afterNucleus + consonants < units.length && !units[afterNucleus + consonants].vowel) {
    consonants += 1;
  }
  if (afterNucleus + consonants >= units.length) return null; // trailing cluster, keep together

  if (consonants === 0) return afterNucleus; // two vowels side by side: ra·di·o

  // A multi-letter consonant unit (ck, ng, nk, ph, th…) closes the syllable
  // just like two consonants do: pick·ing, sing·ing — not pi·cking.
  // A vowel-carrying chunk (-tion, -sion) closes too: ac·tion, ques·tion.
  const next = units[afterNucleus + consonants];
  const closes =
    consonants > 1 || units[afterNucleus].text.length > 1 || next.kind === 'chunk';
  if (!closes) return afterNucleus; // V|CV -> ti·ger (open)
  return afterNucleus + 1; // VC|CV -> rab·bit (closed)
}

function splitUnits(units: Unit[]): Unit[][] {
  const at = splitIndex(units);
  if (at === null || at <= 0 || at >= units.length) return [units];
  return [...splitUnits(units.slice(0, at)), ...splitUnits(units.slice(at))];
}

/**
 * Split a word into raw syllables (text only + silent-e flags).
 * Exported for tests and for the AI lesson verifier.
 */
export function splitSyllables(input: string): RawSyllable[] {
  const word = onlyLetters(input);
  if (!word) return [];
  if (word.length <= 3) return [{ text: word, silentE: false }];

  let stem = word;
  let silentE = false;
  let magic = false;
  let suffixChunk: { text: string; stem: string } | null = null;

  // 1. final "-le" chunk: ap·ple, lit·tle, ta·ble
  const le = word.match(LE_CHUNK);
  if (le && word.length > 4) {
    suffixChunk = { text: le[1] + 'le', stem: word.slice(0, word.length - le[1].length - 2) };
    stem = suffixChunk.stem;
  } else if (word.endsWith('e') && word.length > 3) {
    // 2. silent final -e: it is silent when a consonant sits right before it
    //    (ma·ke, sen·tence, or·ange). A vowel before it keeps the e alive
    //    (zom·bie, a·go) — tokenize handles those via teams / open syllables.
    const withoutE = word.slice(0, -1);
    const beforeE = withoutE[withoutE.length - 1];
    if (beforeE && !'aeiou'.includes(beforeE) && /[aeiou]/.test(withoutE)) {
      stem = withoutE;
      silentE = true;
      // A "magic" e lengthens the vowel: ma·ke / change. Words ending -age
      // keep their short vowel (cab·bage) and orange is the famous
      // exception (or·ange, short a — not or·ānge).
      magic = MAGIC_E.test(word)
        ? !word.endsWith('age')
        : /ange$/.test(word) && word !== 'orange';
    }
  }

  const units = tokenize(stem);
  const groups = splitUnits(units);
  const parts: RawSyllable[] = groups.map((g) => ({
    text: g.map((u) => u.text).join(''),
    silentE: false,
  }));

  if (parts.length === 0) return [{ text: word, silentE: false }];

  if (silentE) {
    parts[parts.length - 1].silentE = true;
    parts[parts.length - 1].magic = magic;
  }
  if (suffixChunk) parts.push({ text: suffixChunk.text, silentE: false });

  // Safety: never lose letters.
  const joined = parts.map((p) => p.text).join('') + (silentE ? 'e' : '');
  if (joined !== word) return [{ text: word, silentE: false }];

  return parts;
}

export type { UnitKind as SyllableUnitKind };
