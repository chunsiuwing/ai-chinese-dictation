/**
 * Grapheme → phoneme rules for a single syllable.
 *
 * Uses the school notation from the lesson spec:
 *   short vowels  /ă/ /ĕ/ /ĭ/ /ŏ/ /ŭ/      long vowels /ā/ /ē/ /ī/ /ō/ /yoo/
 *   digraphs      /sh/ /ch/ /th/ /f/ /k/    chunks      /sh/+/ŭ/+/n/ for -tion
 *
 * The syllable's "kind" (from syllables.ts) decides whether a vowel is
 * short, long, r-controlled or part of a team.
 */

import type { SoundChip } from '../types';
import type { RawSyllable } from './syllables';

const SHORT: Record<string, string> = {
  a: '/ă/', e: '/ĕ/', i: '/ĭ/', o: '/ŏ/', u: '/ŭ/', y: '/ĭ/',
};

const LONG: Record<string, string> = {
  a: '/ā/', e: '/ē/', i: '/ī/', o: '/ō/', u: '/yoo/', y: '/ē/',
};

/** Three-letter vowel patterns checked first. */
const THREE_TEAMS: Record<string, string> = {
  igh: '/ī/', ough: '/ō/', eau: '/yoo/',
};

/** Two-letter units: vowel teams, r-controlled vowels, consonant digraphs. */
const TWO_SOUND: Record<string, string> = {
  // vowel teams
  ai: '/ā/', ay: '/ā/', au: '/ô/', aw: '/ô/',
  ea: '/ē/', ee: '/ē/', ei: '/ā/', eo: '/ē/', ey: '/ē/', eu: '/yoo/', ew: '/yoo/',
  ie: '/ī/', oa: '/ō/', oe: '/ō/', oi: '/oi/', oy: '/oi/',
  oo: '/oo/', ou: '/ow/', ow: '/ow/', ui: '/oo/', ue: '/yoo/',
  // r-controlled vowels
  ar: '/ɑːr/', er: '/ər/', ir: '/ər/', or: '/ôr/', ur: '/ər/', yr: '/ər/',
  // vowel + r endings that behave like teams
  air: '/air/', are: '/air/', ear: '/eer/', eer: '/eer/', ire: '/īr/', ore: '/ōr/',
  // consonant digraphs
  tch: '/ch/', dge: '/j/', sch: '/sk/',
  sh: '/sh/', ch: '/ch/', th: '/th/', ph: '/f/', wh: '/w/', ck: '/k/',
  ng: '/ŋ/', qu: '/kw/', gh: '', nk: '/ŋk/',
};

/** consonants + digraphs (single pass, longest match first) */
const CONS_SOUNDS: [string, string][] = [
  ['tch', '/ch/'], ['dge', '/j/'], ['sch', '/sk/'],
  ['sh', '/sh/'], ['ch', '/ch/'], ['th', '/th/'], ['ph', '/f/'],
  ['wh', '/w/'], ['ck', '/k/'], ['ng', '/ŋ/'], ['qu', '/kw/'],
  ['gh', ''], ['nk', '/ŋk/'],
  ['b', '/b/'], ['c', '/k/'], ['d', '/d/'], ['f', '/f/'], ['g', '/g/'],
  ['h', '/h/'], ['j', '/j/'], ['k', '/k/'], ['l', '/l/'], ['m', '/m/'],
  ['n', '/n/'], ['p', '/p/'], ['q', '/kw/'], ['r', '/r/'], ['s', '/s/'],
  ['t', '/t/'], ['v', '/v/'], ['w', '/w/'], ['x', '/ks/'], ['y', '/y/'],
  ['z', '/z/'],
];

/** "c" and "g" are soft before e/i/y (cell, city, face, gem, giant) */
const SOFT_C = /^[ceiy]/;
const SOFT_G = /^[eiy]/;

interface Ctx {
  /** full syllable text (display form, may end with silent e) */
  text: string;
  /** silent final -e belongs to this syllable */
  silentE: boolean;
  /** that silent e lengthens the vowel (magic e: make / change) */
  magic: boolean;
  kind: string;
  /** syllable is the last one of the word */
  last: boolean;
  /** word has more than one syllable */
  multi: boolean;
}

function consonantSound(letter: string, rest: string): string {
  if (letter === 'c') return SOFT_C.test(rest) ? '/s/' : '/k/';
  if (letter === 'g') return SOFT_G.test(rest) ? '/j/' : '/g/';
  const hit = CONS_SOUNDS.find(([g]) => g === letter);
  return hit ? hit[1] : '';
}

function walkLetters(ctx: Ctx): SoundChip[] {
  const chips: SoundChip[] = [];
  const letters = ctx.text;
  const end = letters.length - (ctx.silentE ? 1 : 0);
  let i = 0;

  while (i < end) {
    const three = letters.slice(i, i + 3);
    const two = letters.slice(i, i + 2);
    const one = letters[i];

    const threeSound = THREE_TEAMS[three];
    if (threeSound !== undefined) {
      if (threeSound) chips.push({ symbol: threeSound });
      i += 3;
      continue;
    }

    const twoSound = TWO_SOUND[two];
    if (twoSound !== undefined) {
      if (twoSound) {
        const note = isRControlled(two)
          ? `${two} is an r-controlled vowel`
          : isTeamPair(two)
            ? `${two} work together — the first one talks`
            : undefined;
        chips.push({ symbol: twoSound, note });
      }
      i += 2;
      continue;
    }

    if ('aeiou'.includes(one)) {
      chips.push({ symbol: shortLong(ctx, i) });
      i += 1;
      continue;
    }

    if (one === 'y') {
      if (i === 0) chips.push({ symbol: '/y/' });
      else chips.push({ symbol: shortLong(ctx, i) }); // baby /ē/, gym /ĭ/, my /ī/
      i += 1;
      continue;
    }

    // silent consonants at the end: lamb (mb), knife (kn), write (wr)
    if (i === end - 2 && (two === 'mb' || two === 'kn' || two === 'wr' || two === 'gn')) {
      chips.push({ symbol: consonantSound(two[0], letters.slice(i + 1)) });
      i += 2;
      continue;
    }

    const symbol = consonantSound(one, letters.slice(i + 1));
    if (symbol) chips.push({ symbol });
    i += 1;
  }
  return chips;
}

const R_PAIRS = new Set(['ar', 'er', 'ir', 'or', 'ur', 'yr', 'air', 'are', 'ear', 'eer', 'ire', 'ore']);
function isRControlled(pair: string): boolean {
  return R_PAIRS.has(pair);
}
function isTeamPair(pair: string): boolean {
  return !R_PAIRS.has(pair) && /[^b-df-hj-np-tv-xz]/.test(pair[0]);
}

/** Decide if the vowel at index i is short or long in this syllable. */
function shortLong(ctx: Ctx, index: number): string {
  const letter = ctx.text[index];
  const after = ctx.text.slice(index + 1, ctx.silentE ? ctx.text.length - 1 : ctx.text.length);

  // magic e: the silent e lengthens the vowel — make -> /ā/, change -> /ā/,
  // as long as this is the last vowel still sounding in the syllable.
  if (ctx.magic && ctx.last && !/[aeiou]/.test(after)) {
    return LONG[letter] ?? SHORT[letter];
  }
  // syllable ends with the vowel -> open syllable -> long (ra, go, mu)
  if (after.length === 0) {
    // y: my /ī/ (one-syllable word) vs baby /ē/ (end of a longer word)
    if (letter === 'y') return ctx.multi ? '/ē/' : '/ī/';
    return LONG[letter] ?? SHORT[letter];
  }
  // closed syllable: vowel followed by consonants -> short (rab, bit)
  return SHORT[letter] ?? '/ə/';
}

/** Sounds for a "-le" ending chunk: ple -> /p/ + /ŭl/ */
function leChunkSounds(text: string): SoundChip[] {
  const onset = text.slice(0, -2);
  const chips: SoundChip[] = [];
  if (onset) chips.push({ symbol: consonantSound(onset[0], '') || '/l/' });
  chips.push({ symbol: '/ŭl/', note: 'the letters -le say /ŭl/ at the end of a word' });
  return chips;
}

const CHUNK_RULES: Record<string, { sounds: SoundChip[]; rule: string; spoken: string }> = {
  tion: {
    sounds: [{ symbol: '/sh/' }, { symbol: '/ŭ/' }, { symbol: '/n/' }],
    rule: 'The ending -tion is a common suffix/chunk that makes the /shun/ sound.',
    spoken: 'shun',
  },
  sion: {
    sounds: [{ symbol: '/zh/' }, { symbol: '/ŭ/' }, { symbol: '/n/' }],
    rule: 'The ending -sion is a common chunk that makes the /zhun/ sound.',
    spoken: 'zhun',
  },
  cian: {
    sounds: [{ symbol: '/sh/' }, { symbol: '/ŭ/' }, { symbol: '/n/' }],
    rule: 'The ending -cian makes the /shun/ sound, as in musician.',
    spoken: 'shun',
  },
  tious: {
    sounds: [{ symbol: '/sh/' }, { symbol: '/ŭ/' }, { symbol: 's' }],
    rule: 'The ending -tious makes the /shus/ sound.',
    spoken: 'shus',
  },
  cious: {
    sounds: [{ symbol: '/sh/' }, { symbol: '/ŭ/' }, { symbol: 's' }],
    rule: 'The ending -cious makes the /shus/ sound.',
    spoken: 'shus',
  },
  cial: {
    sounds: [{ symbol: '/sh/' }, { symbol: '/ŭ/' }, { symbol: '/l/' }],
    rule: 'The ending -cial makes the /shul/ sound.',
    spoken: 'shul',
  },
  tial: {
    sounds: [{ symbol: '/sh/' }, { symbol: '/ŭ/' }, { symbol: '/l/' }],
    rule: 'The ending -tial makes the /shul/ sound.',
    spoken: 'shul',
  },
  ture: {
    sounds: [{ symbol: '/ch/' }, { symbol: '/ŭ/' }, { symbol: '/r/' }],
    rule: 'The ending -ture is a chunk that makes the /chur/ sound.',
    spoken: 'chur',
  },
  sure: {
    sounds: [{ symbol: '/zh/' }, { symbol: '/ŭ/' }, { symbol: '/r/' }],
    rule: 'The ending -sure is a chunk that makes the /zhur/ sound.',
    spoken: 'zhur',
  },
};

/** Public entry: sounds for one raw syllable, plus its teaching rule lines. */
export function syllableSounds(
  raw: RawSyllable,
  index: number,
  total: number,
  kind: string,
): { sounds: SoundChip[]; rule?: string; chunkRule?: string } {
  const text = raw.text + (raw.silentE ? 'e' : '');

  // final -le chunks
  if (kind === 'chunk' && /le$/.test(text) && !CHUNK_RULES[text.slice(-4)]) {
    const sounds = leChunkSounds(text);
    return {
      sounds,
      rule: 'closed syllable — the letters -le say /ŭl/ at the end of a word',
    };
  }

  // -tion / -sion style chunks
  const suffix = Object.keys(CHUNK_RULES).find((c) => text.endsWith(c));
  if (suffix && text.length <= suffix.length + 2) {
    const rule = CHUNK_RULES[suffix];
    return { sounds: rule.sounds, chunkRule: rule.rule, rule: 'suffix chunk' };
  }

  const ctx: Ctx = {
    text,
    silentE: raw.silentE,
    magic: raw.magic === true,
    kind,
    last: index === total - 1,
    multi: total > 1,
  };
  const sounds = walkLetters(ctx);
  if (sounds.length === 0) sounds.push({ symbol: SHORT[text[0]] ?? '/ə/' });

  return { sounds, rule: ruleFor(kind, text) };
}

function ruleFor(kind: string, text: string): string | undefined {
  switch (kind) {
    case 'open':
      return 'open syllable — the vowel is long (it says its name)';
    case 'closed':
      return 'closed syllable — a consonant stops the vowel, so it is short';
    case 'rcontrolled':
      return 'r-controlled vowel — the r changes the vowel sound';
    case 'vowelteam':
      return 'vowel team — two vowels work together, the first one talks';
    case 'magice':
      return 'magic e — silent e makes the vowel say its name';
    case 'ysound':
      return 'y at the end sounds like /ē/';
    default:
      return text.endsWith('le') ? undefined : undefined;
  }
}

/** Stitch parts for Step 3: "in" + "for" + "ma" + "shun" */
export function spokenForm(text: string, kind: string): string {
  const suffix = Object.keys(CHUNK_RULES).find((c) => text.endsWith(c));
  if (suffix && text.length <= suffix.length + 2) return CHUNK_RULES[suffix].spoken;
  if (kind === 'chunk' && /le$/.test(text)) {
    const onset = text.slice(0, -2);
    return `${onset}ul`;
  }
  return text;
}

/** Build the blended reading of one syllable: /ĭ-n/ or /shŭn/ for chunks. */
export function blendForm(sounds: SoundChip[], isChunk: boolean): string {
  const inner = sounds.map((s) => s.symbol.replace(/\//g, '')).join(isChunk ? '' : '-');
  return `/${inner}/`;
}
