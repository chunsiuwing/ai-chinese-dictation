import AsyncStorage from '@react-native-async-storage/async-storage';
import type { DictationLesson, RevisionNote } from './types';
import {
  DEFAULT_LESSONS,
  DEFAULT_REVISION_NOTES,
} from './data/defaultLessons';

const KEYS = {
  LESSONS: 'deskmate_lessons_v1',
  ACTIVE_LESSON_ID: 'deskmate_active_lesson_id_v1',
  HISTORY: 'deskmate_history_v1',
  WRONG_WORDS: 'deskmate_wrong_words_v1',
  STUDENT_PROFILE: 'deskmate_student_profile_v1',
  SETTINGS: 'deskmate_settings_v1',
  PASSAGE_TEXT: 'deskmate_passage_text_v1',
};

const DEFAULT_PASSAGE_TEXT =
  '春天來了，大自然充滿生機。溫暖的陽光照耀著大地，花園裡開滿了五顏六色的鮮花。美麗的蝴蝶在花叢中翩翩起舞，微風輕輕吹拂著湖水。小鳥在樹枝上快樂地唱歌，河邊的柳樹抽出了嫩綠的新芽。成群結隊的燕子從南方飛回來了。';

export async function saveCurrentPassageText(text: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.PASSAGE_TEXT, text);
}

export async function loadCurrentPassageText(): Promise<string> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.PASSAGE_TEXT);
    return raw || DEFAULT_PASSAGE_TEXT;
  } catch {
    return DEFAULT_PASSAGE_TEXT;
  }
}

export interface StudentProfile {
  name: string;
  grade: string;
}

export interface AppSettings {
  language: 'zh-HK' | 'zh-CN';
  rate: number;
  mode: 'parent' | 'student';
}

export async function loadLessons(): Promise<DictationLesson[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.LESSONS);
    if (!raw) {
      await AsyncStorage.setItem(KEYS.LESSONS, JSON.stringify(DEFAULT_LESSONS));
      return DEFAULT_LESSONS;
    }
    return JSON.parse(raw);
  } catch {
    return DEFAULT_LESSONS;
  }
}

export async function saveLessons(lessons: DictationLesson[]): Promise<void> {
  await AsyncStorage.setItem(KEYS.LESSONS, JSON.stringify(lessons));
}

export async function loadActiveLessonId(): Promise<string> {
  try {
    const id = await AsyncStorage.getItem(KEYS.ACTIVE_LESSON_ID);
    return id ?? DEFAULT_LESSONS[0].id;
  } catch {
    return DEFAULT_LESSONS[0].id;
  }
}

export async function saveActiveLessonId(id: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.ACTIVE_LESSON_ID, id);
}

export async function loadActiveLesson(): Promise<DictationLesson> {
  const lessons = await loadLessons();
  const activeId = await loadActiveLessonId();
  return lessons.find((l) => l.id === activeId) ?? lessons[0] ?? DEFAULT_LESSONS[0];
}

export async function addCustomLesson(
  title: string,
  words: { word: string; sentence: string; pinyin?: string; jyutping?: string }[],
  coverImage?: string,
): Promise<DictationLesson> {
  const lessons = await loadLessons();
  const newLesson: DictationLesson = {
    id: 'lesson_' + Date.now(),
    title: title.trim() || '自訂默書',
    grade: '小三',
    subject: '中文',
    sourceImageTitle: coverImage ? '課本自選相片' : '自訂課文',
    coverDesc: `讀到 ${words.length} 個詞語`,
    isCustom: true,
    createdAt: Date.now(),
    words: words.map((w, idx) => ({
      id: `w_custom_${Date.now()}_${idx}`,
      word: w.word.trim(),
      pinyin: w.pinyin || '',
      jyutping: w.jyutping || '',
      sentence: w.sentence.trim() || `${w.word}。`,
      speechText: `${w.word}。${w.sentence || w.word}。${w.word}。`,
      characters: Array.from(w.word.trim()),
      selected: true,
    })),
  };
  const updated = [newLesson, ...lessons];
  await saveLessons(updated);
  await saveActiveLessonId(newLesson.id);
  return newLesson;
}

export async function loadWrongWords(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.WRONG_WORDS);
    return raw ? JSON.parse(raw) : ['暖', '燕', '微'];
  } catch {
    return ['暖', '燕', '微'];
  }
}

export async function addWrongWords(words: string[]): Promise<void> {
  const current = await loadWrongWords();
  const set = new Set([...words, ...current]);
  await AsyncStorage.setItem(KEYS.WRONG_WORDS, JSON.stringify(Array.from(set)));
}

export async function removeWrongWord(word: string): Promise<void> {
  const current = await loadWrongWords();
  const filtered = current.filter((w) => w !== word);
  await AsyncStorage.setItem(KEYS.WRONG_WORDS, JSON.stringify(filtered));
}

export async function loadStudentProfile(): Promise<StudentProfile> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.STUDENT_PROFILE);
    return raw ? JSON.parse(raw) : { name: '樂樂', grade: '小三' };
  } catch {
    return { name: '樂樂', grade: '小三' };
  }
}

export async function saveStudentProfile(profile: StudentProfile): Promise<void> {
  await AsyncStorage.setItem(KEYS.STUDENT_PROFILE, JSON.stringify(profile));
}

export async function loadAppSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEYS.SETTINGS);
    return raw ? JSON.parse(raw) : { language: 'zh-HK', rate: 0.85, mode: 'parent' };
  } catch {
    return { language: 'zh-HK', rate: 0.85, mode: 'parent' };
  }
}

export async function saveAppSettings(settings: Partial<AppSettings>): Promise<void> {
  const current = await loadAppSettings();
  await AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify({ ...current, ...settings }));
}

export function getRevisionNoteForLesson(lessonId: string): RevisionNote {
  return (
    DEFAULT_REVISION_NOTES[lessonId] ?? {
      id: 'note_' + lessonId,
      lessonId,
      title: '課文溫習筆記',
      grade: '小三中文',
      summary: '本單元包含重要生字詞與造句練習，適合測驗前全面溫習。',
      vocabulary: [],
      strokeTraps: [],
      samplePassage: '',
    }
  );
}

const CUSTOM_NOTES_KEY = 'deskmate_custom_notes_v1';

export async function saveRevisionNote(note: RevisionNote): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_NOTES_KEY);
    const notesMap: Record<string, RevisionNote> = raw ? JSON.parse(raw) : {};
    notesMap[note.lessonId] = note;
    await AsyncStorage.setItem(CUSTOM_NOTES_KEY, JSON.stringify(notesMap));
  } catch {
    // ignore
  }
}

export async function loadCustomRevisionNotes(): Promise<Record<string, RevisionNote>> {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_NOTES_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function saveImportedLesson(
  lesson: DictationLesson,
  note?: RevisionNote,
): Promise<void> {
  const currentLessons = await loadLessons();
  const updated = [lesson, ...currentLessons.filter((l) => l.id !== lesson.id)];
  await saveLessons(updated);
  await saveActiveLessonId(lesson.id);

  if (note) {
    await saveRevisionNote(note);
    if (note.samplePassage) {
      await saveCurrentPassageText(note.samplePassage);
    }
  }
}
