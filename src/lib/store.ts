/**
 * On-device storage: word lists, session reports, teacher preferences.
 * Everything lives in AsyncStorage — no account, no server.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SessionReport, TeacherSettings, WordEntry, WordList } from './types';

const KEY_LISTS = 'blend.lists';
const KEY_SESSIONS = 'blend.sessions';
const KEY_SETTINGS = 'blend.settings';
const KEY_ACTIVE_LIST = 'blend.activeList';

export const DEFAULT_SETTINGS: TeacherSettings = {
  rate: 0.75,
  language: 'en-US',
  showZh: true,
  studentName: '',
};

export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function write(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full / unavailable — non-fatal
  }
}

/* ------------------------------------------------------------------ lists */

/** Built-in starter list so the app works before any import happens. */
export const SAMPLE_LIST: WordList = {
  id: 'sample',
  name: 'Sample words 示例詞語',
  builtIn: true,
  createdAt: 0,
  words: [
    { word: 'information', zh: '資料' },
    { word: 'apple', zh: '蘋果' },
    { word: 'family', zh: '家庭' },
    { word: 'rabbit', zh: '兔子' },
    { word: 'student', zh: '學生' },
    { word: 'teacher', zh: '老師' },
    { word: 'yellow', zh: '黃色' },
    { word: 'morning', zh: '早晨' },
    { word: 'picture', zh: '圖畫' },
    { word: 'chicken', zh: '雞' },
    { word: 'orange', zh: '橙' },
    { word: 'elephant', zh: '大象' },
    { word: 'different', zh: '不同的' },
    { word: 'birthday', zh: '生日' },
  ],
};

export async function loadLists(): Promise<WordList[]> {
  const stored = await read<WordList[]>(KEY_LISTS, []);
  return [SAMPLE_LIST, ...stored.filter((l) => l.id !== SAMPLE_LIST.id)];
}

export async function saveLists(lists: WordList[]): Promise<void> {
  await write(KEY_LISTS, lists.filter((l) => l.id !== SAMPLE_LIST.id));
}

export async function addList(name: string, words: WordEntry[]): Promise<WordList> {
  const lists = (await read<WordList[]>(KEY_LISTS, [])).filter((l) => l.id !== SAMPLE_LIST.id);
  const list: WordList = { id: uid(), name, words, createdAt: Date.now() };
  await write(KEY_LISTS, [...lists, list]);
  return list;
}

export async function removeList(id: string): Promise<void> {
  const lists = (await read<WordList[]>(KEY_LISTS, [])).filter((l) => l.id !== id);
  await write(KEY_LISTS, lists);
}

export async function loadActiveListId(): Promise<string | null> {
  return read<string | null>(KEY_ACTIVE_LIST, null);
}

export async function saveActiveListId(id: string | null): Promise<void> {
  await write(KEY_ACTIVE_LIST, id);
}

/* ----------------------------------------------------------------- import */

/**
 * Parse a teacher-uploaded list.
 * Accepts: CSV (`word,chinese` per line, header optional), TXT/TSV (one word
 * per line, optional meaning after a comma/tab), and lines separated by
 * commas / semicolons / newlines.
 */
export function parseWordList(raw: string): WordEntry[] {
  const lines = raw.split(/\r?\n/);
  const out: WordEntry[] = [];
  const seen = new Set<string>();

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    const parts = trimmed.split(/[,;\t]/).map((p) => p.trim());
    let word = parts[0];
    const zh = parts[1] || undefined;

    // skip CSV headers
    if (/^(word|english|en|詞|单词|词语)$/i.test(word)) continue;
    // keep letters (and apostrophes) only
    word = word.replace(/[^a-zA-Z'’-]/g, '').replace(/[’']/g, '');
    if (word.length < 2 || word.length > 30) continue;
    if (seen.has(word.toLowerCase())) continue;

    seen.add(word.toLowerCase());
    out.push(zh ? { word: word.toLowerCase(), zh } : { word: word.toLowerCase() });
  }
  return out;
}

/* --------------------------------------------------------------- sessions */

export async function loadSessions(): Promise<SessionReport[]> {
  return read<SessionReport[]>(KEY_SESSIONS, []);
}

export async function saveSession(report: SessionReport): Promise<void> {
  const sessions = await read<SessionReport[]>(KEY_SESSIONS, []);
  await write(KEY_SESSIONS, [report, ...sessions].slice(0, 50));
}

export async function loadSession(id: string): Promise<SessionReport | null> {
  const sessions = await loadSessions();
  return sessions.find((s) => s.id === id) ?? null;
}

/* ---------------------------------------------------------- teacher prefs */

export async function loadTeacherSettings(): Promise<TeacherSettings> {
  const stored = await read<Partial<TeacherSettings>>(KEY_SETTINGS, {});
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function saveTeacherSettings(settings: TeacherSettings): Promise<void> {
  await write(KEY_SETTINGS, settings);
}
