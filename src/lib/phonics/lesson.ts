/**
 * Builds the full 3-step blending lesson for a word:
 *
 *   Step 1  Break the word into syllables        in · for · ma · tion
 *   Step 2  Phonics + blending for each syllable /ĭ/+/n/ → in   (per syllable)
 *   Step 3  Stitch the parts together            "in"+"for"+"ma"+"shun" → word
 *
 * Everything here runs on-device in milliseconds — the AI coach only
 * verifies/corrects it (see ../ai/lesson.ts).
 */

import type { SyllableKind, SyllableLesson, WordLesson } from '../types';
import { splitSyllables, type RawSyllable } from './syllables';
import { blendForm, spokenForm, syllableSounds } from './sounds';

/** Kind of a syllable, used to pick sound rules and the stitch form. */
function classify(raw: RawSyllable, display: string): SyllableKind {
  const t = display.toLowerCase();
  if (/(tion|sion|cian|tious|cious|cial|tial|ture|sure)$/.test(t) && t.length <= 7) return 'chunk';
  if (/([bcdfgkmnprstvz])le$/.test(t) && t.length <= 5) return 'chunk';
  if (raw.magic) return 'magice';

  const syllableWord = raw.text.toLowerCase();
  // r-controlled ending: for, car, bird, nurse
  if (/(ar|er|ir|or|ur|yr)$/.test(syllableWord) && syllableWord.length <= 5) {
    const before = syllableWord.slice(0, -2);
    if (before.length === 0 || /[bcdfg]+$/.test(before) || before.length <= 3) return 'rcontrolled';
  }
  // vowel team: play, see, boat, house, beau
  if (/(ai|ay|au|aw|ea|ee|ei|eo|ey|eu|ew|eau|ie|oa|oe|oi|oy|oo|ou|ow|ui|ue|igh)$/.test(syllableWord)) {
    return 'vowelteam';
  }
  // y as the vowel: baby /ē/, my /ī/
  if (/[^aeiou]y$/.test(syllableWord) && !/(ay|ey|oy)$/.test(syllableWord)) return 'ysound';

  // open = ends on a vowel, closed = vowel followed by consonants
  if (/[aeiou]$/.test(syllableWord)) return 'open';
  if (/[aeiou][b-df-hj-np-tv-xz]+$/.test(syllableWord)) return 'closed';

  // falls through for odd shapes — treat as closed (short vowel is the safe default)
  return 'closed';
}

/** Curated corrections for words the rule engine gets wrong (common primary list). */
const SPLITS: Record<string, string[]> = {
  elephant: ['el', 'e', 'phant'],
  coming: ['com', 'ing'],
  sometimes: ['some', 'times'],
  different: ['dif', 'fer', 'ent'],
  every: ['ev', 'ery'],
  interesting: ['in', 'ter', 'est', 'ing'],
  chocolate: ['choc', 'o', 'late'],
  colour: ['col', 'our'],
  favorite: ['fav', 'or', 'ite'],
  family: ['fam', 'i', 'ly'],
  jumping: ['jump', 'ing'],
  between: ['be', 'tween'],
};

export function buildLocalLesson(word: string): WordLesson {
  const clean = word.trim();
  const key = clean.toLowerCase().replace(/[^a-z]/g, '');

  const raws = SPLITS[key]
    ? SPLITS[key].map((text) => ({ text, silentE: false }))
    : splitSyllables(clean);

  const syllables: SyllableLesson[] = raws.map((raw, index) => {
    const display = raw.text + (raw.silentE ? 'e' : '');
    const kind = classify(raw, display);
    const { sounds, rule, chunkRule } = syllableSounds(raw, index, raws.length, kind);
    const isChunk = kind === 'chunk';
    return {
      text: display,
      kind,
      sounds,
      blend: blendForm(sounds, isChunk),
      spoken: spokenForm(display, kind),
      rule,
      chunkRule,
    };
  });

  return {
    word: clean,
    syllables,
    stitch: syllables.map((s) => s.spoken),
    source: 'local',
  };
}

/** "in" + "for" + "ma" + "shun" → information — Step 3 reading aid. */
export function stitchReading(lesson: WordLesson): string {
  const parts = lesson.syllables.map((s) => `"${s.spoken}"`);
  return `${parts.join(' + ')} → "${lesson.word}"`;
}
