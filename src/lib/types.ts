/**
 * Data definitions for Deskmate Chinese Word Dictation App
 * and shared legacy types for backwards compatibility.
 */

export interface CharacterDetail {
  char: string;
  strokesCount: number;
  radical?: string;
  pinyin?: string;
  jyutping?: string;
  strokeNames?: string[];
}

export interface WordItem {
  id: string;
  word: string;
  pinyin: string;
  jyutping: string;
  sentence: string;
  speechText?: string;
  characters?: string[];
  selected?: boolean;
}

export interface DictationLesson {
  id: string;
  title: string;
  grade: string; // e.g. "小三"
  subject: string; // e.g. "中文"
  sourceImageTitle: string; // "課本相片 1"
  coverDesc?: string;
  words: WordItem[];
  isCustom?: boolean;
  createdAt: number;
}

export interface DictationRecord {
  id: string;
  lessonId: string;
  lessonTitle: string;
  date: number;
  totalWords: number;
  correctWords: string[];
  wrongWords: string[];
  speechMode: string;
}

export interface RevisionNoteSection {
  title: string;
  content: string;
  items?: { term: string; explanation: string; example?: string }[];
}

export interface RevisionNote {
  id: string;
  lessonId: string;
  title: string;
  grade: string;
  summary: string;
  vocabulary: {
    word: string;
    jyutping: string;
    pinyin: string;
    radical: string;
    strokes: number;
    meaning: string;
    collocation: string;
    commonErrorNote?: string;
  }[];
  strokeTraps: {
    char: string;
    warning: string;
    correctRule: string;
  }[];
  samplePassage: string;
}

/* =========================================================================
   Legacy Types for existing modules
   ========================================================================= */

export interface WordEntry {
  word: string;
  zh?: string;
}

export interface WordList {
  id: string;
  name: string;
  words: WordEntry[];
  builtIn?: boolean;
  createdAt: number;
}

export interface SoundChip {
  symbol: string;
  note?: string;
}

export type SyllableKind =
  | 'open'
  | 'closed'
  | 'rcontrolled'
  | 'vowelteam'
  | 'magice'
  | 'chunk'
  | 'ysound';

export interface SyllableLesson {
  text: string;
  kind: SyllableKind;
  sounds: SoundChip[];
  blend: string;
  spoken: string;
  rule?: string;
  chunkRule?: string;
}

export interface WordLesson {
  word: string;
  syllables: SyllableLesson[];
  stitch: string[];
  source: 'local' | 'ai';
}

export interface LetterCheck {
  target: string;
  heard?: string;
  correct: boolean;
}

export type HintLevel = 1 | 2 | 3 | 4;

export interface Hint {
  level: HintLevel;
  text: string;
  fromAi: boolean;
}

export interface WordAttempt {
  word: string;
  zh?: string;
  transcript: string;
  attempts: number;
  correct: boolean;
  checks: LetterCheck[];
  letterErrors: Record<string, number>;
  durationMs: number;
}

export interface AttentionEvent {
  kind: string;
  label: string;
  at: number;
  durationMs?: number;
}

export interface SessionReport {
  id: string;
  listId: string;
  listName: string;
  date?: number;
  totalWords?: number;
  firstTryCorrect?: number;
  totalAttempts?: number;
  accuracy?: number;
  words?: WordAttempt[];
  attempts: WordAttempt[];
  topMistakes?: { letter: string; count: number }[];
  attentionEvents: AttentionEvent[];
  attentionSummary?: string;
  aiEncouragement?: string;
  startedAt: number;
  endedAt: number;
  stars: number;
  attentionPct?: number | null;
  gazeMode?: string;
}

export interface TeacherSettings {
  autoAdvance?: boolean;
  repeatAudioOnWrong?: boolean;
  maxAttemptsPerWord?: number;
  attentionCheckIntervalSec?: number;
  speechRate?: number;
  cloudCoachEnabled?: boolean;
  language: string;
  rate: number;
  showZh: boolean;
  studentName?: string;
}
