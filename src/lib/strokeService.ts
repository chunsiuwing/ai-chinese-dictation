import AsyncStorage from '@react-native-async-storage/async-storage';
import bundledData from './data/characterStrokes.json';

export interface CharStrokeData {
  strokes: string[];
  radStrokes?: number[];
  medians?: number[][][];
}

const CACHE_PREFIX = 'deskmate_stroke_';

// Common stroke name heuristic based on position or type
const STROKE_NAMES_MAP: Record<string, string[]> = {
  暖: ['豎', '橫折', '橫', '橫', '撇', '點', '點', '撇', '橫', '橫折', '橫', '撇', '捺'],
  春: ['橫', '橫', '橫', '撇', '捺', '豎', '橫折', '橫', '橫'],
  天: ['橫', '橫', '撇', '捺'],
  溫: ['點', '點', '提', '豎', '橫折', '橫', '豎', '橫折', '豎', '豎', '橫', '橫'],
  花: ['橫', '豎', '豎', '撇', '豎', '撇', '豎彎鉤'],
  園: ['豎', '橫折', '橫', '橫', '豎', '橫折', '橫', '撇', '豎彎鉤', '點', '橫', '橫', '橫'],
  蝴: ['豎', '橫折', '橫', '豎', '橫', '點', '橫', '豎', '豎', '橫折', '橫', '撇', '橫折鉤', '橫', '橫'],
  蝶: ['豎', '橫折', '橫', '豎', '橫', '點', '橫', '豎', '豎', '橫', '豎', '橫折', '橫', '豎', '撇', '捺'],
  微: ['撇', '撇', '豎', '橫', '豎', '提', '撇', '橫折鉤', '點', '撇', '橫', '撇', '捺'],
  風: ['撇', '橫斜鉤', '撇', '點', '豎', '橫折', '橫', '豎', '點'],
  唱: ['豎', '橫折', '橫', '豎', '橫折', '橫', '橫', '豎', '橫折', '橫', '橫'],
  歌: ['橫', '豎', '橫折', '橫', '豎', '橫折', '橫', '撇', '橫折鉤', '撇', '橫', '撇', '捺'],
  柳: ['橫', '豎', '撇', '點', '撇', '橫折鉤', '豎', '撇', '點'],
  樹: ['橫', '豎', '撇', '點', '橫', '豎', '豎', '橫', '豎', '提', '撇', '豎', '點', '橫', '豎鉤', '點'],
  燕: ['橫', '豎', '豎', '橫', '豎', '橫折', '橫', '撇', '豎彎鉤', '點', '點', '點', '點', '撇', '橫', '捺'],
  子: ['橫撇', '豎鉤', '橫'],
};

// Known character stroke counts and details
const CHAR_META: Record<
  string,
  { strokes: number; radical: string; pinyin: string; jyutping: string }
> = {
  春: { strokes: 9, radical: '日', pinyin: 'chūn', jyutping: 'ceon1' },
  天: { strokes: 4, radical: '大', pinyin: 'tiān', jyutping: 'tin1' },
  溫: { strokes: 12, radical: '水', pinyin: 'wēn', jyutping: 'wan1' },
  暖: { strokes: 13, radical: '日', pinyin: 'nuǎn', jyutping: 'nyun5' },
  花: { strokes: 7, radical: '艸', pinyin: 'huā', jyutping: 'faa1' },
  園: { strokes: 13, radical: '囗', pinyin: 'yuán', jyutping: 'jyun4' },
  蝴: { strokes: 15, radical: '虫', pinyin: 'hú', jyutping: 'wu4' },
  蝶: { strokes: 15, radical: '虫', pinyin: 'dié', jyutping: 'dip6' },
  微: { strokes: 13, radical: '彳', pinyin: 'wēi', jyutping: 'mei4' },
  風: { strokes: 9, radical: '風', pinyin: 'fēng', jyutping: 'fung1' },
  唱: { strokes: 11, radical: '口', pinyin: 'chàng', jyutping: 'coeng3' },
  歌: { strokes: 14, radical: '欠', pinyin: 'gē', jyutping: 'go1' },
  柳: { strokes: 9, radical: '木', pinyin: 'liǔ', jyutping: 'lau5' },
  樹: { strokes: 16, radical: '木', pinyin: 'shù', jyutping: 'syu6' },
  燕: { strokes: 16, radical: '灬', pinyin: 'yàn', jyutping: 'jin3' },
  子: { strokes: 3, radical: '子', pinyin: 'zǐ', jyutping: 'zi2' },
  校: { strokes: 10, radical: '木', pinyin: 'xiào', jyutping: 'haau6' },
  讀: { strokes: 22, radical: '言', pinyin: 'dú', jyutping: 'duk6' },
  書: { strokes: 10, radical: '曰', pinyin: 'shū', jyutping: 'syu1' },
  美: { strokes: 9, radical: '羊', pinyin: 'měi', jyutping: 'mei5' },
  麗: { strokes: 19, radical: '鹿', pinyin: 'lì', jyutping: 'lai6' },
  太: { strokes: 4, radical: '大', pinyin: 'tài', jyutping: 'taai3' },
  陽: { strokes: 12, radical: '阜', pinyin: 'yáng', jyutping: 'joeng4' },
  老: { strokes: 6, radical: '老', pinyin: 'lǎo', jyutping: 'lou5' },
  師: { strokes: 10, radical: '巾', pinyin: 'shī', jyutping: 'si1' },
  朋: { strokes: 8, radical: '月', pinyin: 'péng', jyutping: 'pang4' },
  友: { strokes: 4, radical: '又', pinyin: 'yǒu', jyutping: 'jau5' },
  快: { strokes: 7, radical: '心', pinyin: 'kuài', jyutping: 'faai3' },
  樂: { strokes: 15, radical: '木', pinyin: 'lè', jyutping: 'lok6' },
  分: { strokes: 4, radical: '刀', pinyin: 'fēn', jyutping: 'fan1' },
  數: { strokes: 15, radical: '攴', pinyin: 'shù', jyutping: 'sou3' },
  小: { strokes: 3, radical: '小', pinyin: 'xiǎo', jyutping: 'siu2' },
  測: { strokes: 12, radical: '水', pinyin: 'cè', jyutping: 'cak1' },
};

export async function getCharacterStrokeData(char: string): Promise<CharStrokeData | null> {
  if (!char) return null;

  // 1. Check local pre-bundled data
  const bundled = (bundledData as Record<string, CharStrokeData>)[char];
  if (bundled && bundled.strokes && bundled.strokes.length > 0) {
    return bundled;
  }

  // 2. Check AsyncStorage cache
  try {
    const cached = await AsyncStorage.getItem(CACHE_PREFIX + char);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed.strokes && parsed.strokes.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore storage error
  }

  // 3. Fetch from CDN
  try {
    const url = `https://cdn.jsdelivr.net/npm/hanzi-writer-data@2.0/${encodeURIComponent(char)}.json`;
    const res = await fetch(url);
    if (res.ok) {
      const json = await res.json();
      const strokeData: CharStrokeData = {
        strokes: json.strokes || [],
        radStrokes: json.radStrokes || [],
        medians: json.medians || [],
      };
      if (strokeData.strokes.length > 0) {
        AsyncStorage.setItem(CACHE_PREFIX + char, JSON.stringify(strokeData)).catch(() => {});
        return strokeData;
      }
    }
  } catch {
    // network unavailable
  }

  return null;
}

export function getCharacterMeta(char: string) {
  return (
    CHAR_META[char] ?? {
      strokes: 0,
      radical: '—',
      pinyin: '',
      jyutping: '',
    }
  );
}

export function getStrokeName(char: string, strokeIndex: number): string {
  const names = STROKE_NAMES_MAP[char];
  if (names && names[strokeIndex]) {
    return names[strokeIndex];
  }
  const defaultNames = ['橫', '豎', '撇', '捺', '點', '提', '折', '鉤', '彎', '斜'];
  return defaultNames[strokeIndex % defaultNames.length];
}
