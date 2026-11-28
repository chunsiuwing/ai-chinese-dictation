/**
 * Grading + the offline hint ladder.
 *
 * Grading is ALWAYS decided here, on the device (heards === target).
 * The cloud AI may only interpret a fuzzy transcript and word the hint —
 * it can never mark a wrong spelling as correct.
 */

import type { Hint, HintLevel, LetterCheck, WordLesson } from './types';

/** Letter names a child says out loud, mapped to single letters. */
const LETTER_NAMES: [RegExp, string][] = [
  [/\bdouble\s+([a-z])\b/gi, '$1$1'],
  [/\bdouble\s+you\b/gi, 'w'],
  [/\b(ay|a)\b/gi, 'a'],
  [/\b(bee|b)\b/gi, 'b'],
  [/\b(sea|see|c)\b/gi, 'c'],
  [/\b(dee|d)\b/gi, 'd'],
  [/\b(ee|e)\b/gi, 'e'],
  [/\b(eff|f)\b/gi, 'f'],
  [/\b(jee|g)\b/gi, 'g'],
  [/\b(aitch|h)\b/gi, 'h'],
  [/\b(eye|i)\b/gi, 'i'],
  [/\b(jay|j)\b/gi, 'j'],
  [/\b(kay|k)\b/gi, 'k'],
  [/\b(el|l)\b/gi, 'l'],
  [/\b(em|m)\b/gi, 'm'],
  [/\b(en|n)\b/gi, 'n'],
  [/\b(oh|o)\b/gi, 'o'],
  [/\b(pee|p)\b/gi, 'p'],
  [/\b(cue|queue|q)\b/gi, 'q'],
  [/\b(ar|r)\b/gi, 'r'],
  [/\b(ess|s)\b/gi, 's'],
  [/\b(tee|t)\b/gi, 't'],
  [/\b(you|u)\b/gi, 'u'],
  [/\b(vee|v)\b/gi, 'v'],
  [/\b(eks|ex|x)\b/gi, 'x'],
  [/\b(wise|y)\b/gi, 'y'],
  [/\b(zed|zee|z)\b/gi, 'z'],
];

/**
 * Turn a raw speech transcript into a letter string.
 * Handles "a p p l e", "A P P L E", "double p", "apple".
 */
export function transcriptToLetters(raw: string): string {
  let text = raw.toLowerCase().replace(/[^a-z\s]/g, ' ').trim();
  if (!text) return '';

  // Apply multi-word rules first (double p, letter names).
  for (const [re, replacement] of LETTER_NAMES) text = text.replace(re, replacement);

  const words = text.split(/\s+/).filter(Boolean);
  let out = '';
  for (const token of words) {
    if (token.length === 1) out += token;
    else if (/^[a-z]{1,30}$/.test(token)) out += token; // recognizer returned the whole word
  }
  return out;
}

/** Compare heard letters against the target — position by position. */
export function checkLetters(target: string, heard: string): LetterCheck[] {
  const t = target.toLowerCase().replace(/[^a-z]/g, '');
  const h = heard.toLowerCase().replace(/[^a-z]/g, '');
  return t.split('').map((letter, i) => ({
    target: letter,
    heard: h[i],
    correct: h[i] === letter,
  }));
}

export function isCorrect(target: string, heard: string): boolean {
  const checks = checkLetters(target, heard);
  const t = target.replace(/[^a-z]/gi, '');
  const h = heard.replace(/[^a-z]/gi, '');
  return t.length === h.length && checks.every((c) => c.correct);
}

/** Wrong letters from a check, accumulated for the teacher report. */
export function errorCounts(checks: LetterCheck[]): Record<string, number> {
  const errors: Record<string, number> = {};
  for (const c of checks) {
    if (!c.correct) errors[c.target] = (errors[c.target] ?? 0) + 1;
  }
  return errors;
}

export interface HintInput {
  lesson: WordLesson;
  /** the answer the student gave on the current attempt */
  heard: string;
  checks: LetterCheck[];
  /** 1-based attempt number that just failed */
  attempt: number;
}

/**
 * Escalating hint ladder (offline). The AI coach re-words these when a key
 * is configured, but the *content* of each level is decided here so hints
 * are always fair and consistent.
 *
 *  1 — how many letters, and the first letter
 *  2 — the first syllable is spelled for you
 *  3 — the pattern with the first wrong position + opening sound
 *  4 — reveal
 */
export function buildLocalHint({ lesson, checks, attempt }: HintInput): Hint {
  const level = Math.min(attempt, 4) as HintLevel;
  const word = lesson.word;
  const syllables = lesson.syllables;

  switch (level) {
    case 1:
      return {
        level,
        fromAi: false,
        text: `"${word}" has ${word.length} letters and ${syllables.length} syllable${syllables.length > 1 ? 's' : ''}. It starts with the letter "${word[0].toUpperCase()}". Listen: ${syllables.map((s) => s.spoken).join(' · ')}.`,
      };
    case 2: {
      const first = syllables[0];
      return {
        level,
        fromAi: false,
        text: `The first syllable is "${first.text}" — say it: ${first.blend} → "${first.spoken}". Now add the rest.`,
      };
    }
    case 3: {
      const wrongIndex = checks.findIndex((c) => !c.correct);
      const pattern = checks.map((c) => (c.correct ? c.target : '_')).join(' ');
      const opening = syllables[0]?.blend ?? '';
      return {
        level,
        fromAi: false,
        text:
          `Look at the pattern: ${pattern}. ` +
          (wrongIndex >= 0 ? `Check position ${wrongIndex + 1} — that should be "${checks[wrongIndex].target.toUpperCase()}". ` : '') +
          `The word opens with ${opening}.`,
      };
    }
    default:
      return {
        level: 4,
        fromAi: false,
        text: `The word is: ${word.toUpperCase()} — ${syllables.map((s) => s.text).join(' · ')}. Say each syllable, then the whole word.`,
      };
  }
}
