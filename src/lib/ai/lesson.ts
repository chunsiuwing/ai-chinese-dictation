/**
 * AI verification pass for the blending lesson.
 *
 * The local engine gives an instant first draft; when a cloud coach is
 * configured we ask it to check the syllable split and the sounds — this is
 * what fixes odd cases like "elephant" or "coming". Results are cached per
 * word so each word costs one API call ever.
 *
 * The response is validated structurally before it replaces anything, and
 * the lesson stays on screen while the check runs.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SyllableKind, SyllableLesson, WordLesson } from '../types';
import { buildLocalLesson } from '../phonics/lesson';
import { chatJson } from './client';
import { hasCloudAi, type AiSettings } from './settings';

const CACHE_PREFIX = 'blend.lesson.';
const KINDS: SyllableKind[] = ['open', 'closed', 'rcontrolled', 'vowelteam', 'magice', 'chunk', 'ysound'];

interface AiSyllable {
  text?: unknown;
  kind?: unknown;
  sounds?: unknown;
  blend?: unknown;
  spoken?: unknown;
  rule?: unknown;
  chunkRule?: unknown;
}

function sanitize(word: string, raw: unknown): WordLesson | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const list = (raw as { syllables?: unknown }).syllables;
  if (!Array.isArray(list) || list.length === 0 || list.length > 8) return null;

  const cleaned: SyllableLesson[] = [];
  for (const item of list as AiSyllable[]) {
    if (typeof item !== 'object' || item === null) return null;
    const text = typeof item.text === 'string' ? item.text.trim().toLowerCase().replace(/[^a-z-]/g, '') : '';
    if (!text) return null;

    const kind = KINDS.includes(item.kind as SyllableKind) ? (item.kind as SyllableKind) : 'closed';
    const sounds = Array.isArray(item.sounds)
      ? item.sounds
          .map((s) => (typeof s === 'string' ? s : typeof (s as { symbol?: unknown })?.symbol === 'string' ? (s as { symbol: string }).symbol : ''))
          .filter(Boolean)
          .map((symbol) => ({ symbol: symbol.startsWith('/') ? symbol : `/${symbol}/` }))
      : [];
    if (sounds.length === 0) return null;

    const joined = sounds.map((s) => s.symbol.replace(/\//g, '')).join('');
    const isChunk = kind === 'chunk';
    cleaned.push({
      text,
      kind,
      sounds,
      blend: typeof item.blend === 'string' && item.blend ? item.blend : `/${isChunk ? joined : sounds.map((s) => s.symbol.replace(/\//g, '')).join('-')}/`,
      spoken: typeof item.spoken === 'string' && item.spoken ? item.spoken : text,
      rule: typeof item.rule === 'string' ? item.rule : undefined,
      chunkRule: typeof item.chunkRule === 'string' ? item.chunkRule : undefined,
    });
  }

  const stitched = cleaned.map((s) => s.spoken).join('');
  const letters = word.toLowerCase().replace(/[^a-z]/g, '');
  const target = letters;
  const heard = stitched.replace(/[^a-z]/g, '');
  // Stitched spoken parts must reproduce the word (shun === tion allowance).
  const equivalent = heard === target || heard.replace(/shun$/, 'tion') === target;
  if (!equivalent) return null;

  return { word, syllables: cleaned, stitch: cleaned.map((s) => s.spoken), source: 'ai' };
}

const SYSTEM = `You are a phonics teacher for Hong Kong primary school students (ages 6-12).
Split the given word into syllables exactly as a teacher would say it, and give the sounds of each syllable.

Rules:
- Use school notation for sounds: short vowels /ă/ /ĕ/ /ĭ/ /ŏ/ /ŭ/, long vowels /ā/ /ē/ /ī/ /ō/ /yoo/, consonants /p/ /b/ /t/ /d/ /k/ /g/ /m/ /n/ /s/ /z/ /f/ /v/ /h/ /r/ /l/ /w/ /y/ /sh/ /ch/ /th/ /j/ /ŋ/ /ks/.
- Suffix chunks: -tion => /sh/+/ŭ/+/n/ spoken "shun"; -sion => /zh/+/ŭ/+/n/ spoken "zhun"; -ture => /ch/+/ŭ/+/r/ spoken "chur"; -le endings => onset+/ŭl/ spoken "<onset>ul".
- kind must be one of: open, closed, rcontrolled, vowelteam, magice, chunk, ysound.
- "spoken" is how the syllable sounds when stitching the word together (e.g. "shun" for -tion, otherwise the syllable text).
- The spoken parts joined together MUST spell the word (with tion/shun style substitutions).

Return STRICT JSON only, no prose:
{"syllables":[{"text":"in","kind":"closed","sounds":["/ĭ/","/n/"],"blend":"/ĭ-n/","spoken":"in","rule":"closed syllable — short vowel"},{"text":"tion","kind":"chunk","sounds":["/sh/","/ŭ/","/n/"],"blend":"/shŭn/","spoken":"shun","chunkRule":"The ending -tion makes the /shun/ sound."}]}`;

/** Local first, then an optional background AI correction (cached). */
export async function getWordLesson(
  word: string,
  settings: AiSettings,
): Promise<{ lesson: WordLesson; fromCache: boolean }> {
  const key = CACHE_PREFIX + word.toLowerCase().replace(/[^a-z]/g, '');
  try {
    const cached = await AsyncStorage.getItem(key);
    if (cached) {
      const parsed = sanitize(word, JSON.parse(cached));
      if (parsed) return { lesson: parsed, fromCache: true };
    }
  } catch {
    // ignore corrupt cache
  }
  return { lesson: buildLocalLesson(word), fromCache: false };
}

/** Ask the coach to verify; resolves with null on any failure (keep local). */
export async function verifyWordLesson(word: string, settings: AiSettings): Promise<WordLesson | null> {
  if (!hasCloudAi(settings)) return null;
  try {
    const out = await chatJson(
      settings,
      SYSTEM,
      `Word: "${word}"\nSplit it into syllables and give each syllable's sounds. JSON only.`,
    );
    const lesson = sanitize(word, out);
    if (!lesson) return null;
    try {
      await AsyncStorage.setItem(keyFor(word), JSON.stringify(lesson.syllables));
    } catch {
      // cache write failure is fine
    }
    return lesson;
  } catch {
    return null;
  }
}

export async function invalidateLesson(word: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(word));
  } catch {
    /* noop */
  }
}

function keyFor(word: string): string {
  return CACHE_PREFIX + word.toLowerCase().replace(/[^a-z]/g, '');
}
