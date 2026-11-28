import JSZip from 'jszip';
import pako from 'pako';
import type { DictationLesson, RevisionNote } from './types';

export interface RecognizedPassage {
  title: string;
  passageText: string;
  words: {
    word: string;
    sentence: string;
    pinyin?: string;
    jyutping?: string;
    selected: boolean;
  }[];
  allWords: string[];
  allCharacters: string[];
  generatedLesson: DictationLesson;
  generatedNote: RevisionNote;
}

// Common Primary Chinese vocabulary keywords
const COMMON_PRIMARY_LEXICON = [
  '春天', '溫暖', '花園', '蝴蝶', '微風', '唱歌', '柳樹', '燕子',
  '校園', '讀書', '美麗', '太陽', '老師', '朋友', '快樂', '歡笑',
  '秋天', '藍天', '白雲', '自然', '大自然', '森林', '清脆', '動聽',
  '聆聽', '漫步', '心曠神怡', '低垂', '閃爍', '穿梭', '繁星', '繽紛',
  '摩天大樓', '果園', '果香', '蘋果', '枝頭', '燈籠', '紅燈籠', '農夫',
  '辛勤', '田間', '收穫', '燦爛', '笑容', '珍惜', '糧食', '感恩',
  '安靜', '明亮', '整潔', '思考', '認真', '學習', '討論', '進步',
  '健康', '運動', '奔跑', '比賽', '堅持', '團結', '互相', '幫助',
  '海洋', '沙灘', '海浪', '貝殼', '陽光', '倒映', '微波', '壯觀',
  '欣賞', '讚美', '觀察', '發現', '奇妙', '秘密', '探索', '保護',
  '誠實', '勇敢', '禮貌', '尊重', '分享', '關懷', '溫馨', '幸福',
  '樹木', '樹葉', '小鳥', '清澈', '小溪', '流淌', '樂曲', '雷聲',
  '雨點', '演奏', '雄壯', '交響樂', '活潑', '可愛', '松鼠', '採集',
  '蜜蜂', '勤勞', '家園', '洋溢', '操場', '玩耍'
];

/**
 * Universal helper to read ArrayBuffer from URI or File
 */
export async function readUriAsArrayBuffer(uri: string, fileObj?: any): Promise<ArrayBuffer> {
  // If fileObj has arrayBuffer (Web File API)
  if (fileObj && typeof fileObj.arrayBuffer === 'function') {
    return await fileObj.arrayBuffer();
  }

  // Try standard fetch
  try {
    const res = await fetch(uri);
    if (res.ok) {
      return await res.arrayBuffer();
    }
  } catch {
    // Fall back to XHR for local file:// or content:// URIs on Android/iOS
  }

  // XHR fallback for React Native content:// and file://
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => {
      if (xhr.status === 200 || xhr.status === 0) {
        resolve(xhr.response as ArrayBuffer);
      } else {
        reject(new Error(`讀取文檔失敗 (HTTP ${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('讀取文檔失敗，請確認檔案存取權限。'));
    xhr.responseType = 'arraybuffer';
    xhr.open('GET', uri, true);
    xhr.send(null);
  });
}

/**
 * Extracts plain text from a Microsoft Word (.docx or .doc) file
 */
export async function extractTextFromDocx(
  data: ArrayBuffer | Uint8Array | string,
): Promise<string> {
  // 1. Try DOCX (ZIP archive containing word/document.xml)
  try {
    const isBase64 = typeof data === 'string';
    const zip = await JSZip.loadAsync(data, isBase64 ? { base64: true } : undefined);
    const documentXml = await zip.file('word/document.xml')?.async('text');

    if (documentXml) {
      const paragraphRegex = /<w:p[\s>][\s\S]*?<\/w:p>/g;
      const textTagRegex = /<w:t[^>]*>([\s\S]*?)<\/w:t>/g;

      const paragraphs: string[] = [];
      const pMatches = documentXml.match(paragraphRegex) || [documentXml];

      for (const p of pMatches) {
        let pText = '';
        let match: RegExpExecArray | null;
        while ((match = textTagRegex.exec(p)) !== null) {
          pText += match[1];
        }
        if (pText.trim()) {
          paragraphs.push(pText.trim());
        }
      }

      if (paragraphs.length > 0) {
        return paragraphs.join('\n');
      }
    }
  } catch {
    // If not a valid zip, might be legacy Word binary (.doc)
  }

  // 2. Fallback for legacy .doc (Binary Word 97-2003)
  const uint8 =
    data instanceof Uint8Array
      ? data
      : typeof data === 'string'
      ? new Uint8Array(Array.from(data).map((c) => c.charCodeAt(0)))
      : new Uint8Array(data);

  const recoveredWords: string[] = [];
  // Scan consecutive 2-byte UTF-16 LE Chinese characters
  for (let i = 0; i < uint8.length - 1; i += 2) {
    const code = uint8[i] | (uint8[i + 1] << 8);
    if (
      (code >= 0x4e00 && code <= 0x9fa5) ||
      code === 0x3002 ||
      code === 0xff0c ||
      code === 0x300a ||
      code === 0x300b
    ) {
      recoveredWords.push(String.fromCharCode(code));
    }
  }

  if (recoveredWords.length >= 10) {
    return recoveredWords.join('');
  }

  throw new Error('未能在 Word 文檔中讀取到中文課文內容，請嘗試轉換為 .docx 或複製文字貼上。');
}

/**
 * Extracts plain text from a PDF file with Flate stream decompression & hex decoding
 */
export async function extractTextFromPdf(data: ArrayBuffer | Uint8Array): Promise<string> {
  const uint8 = data instanceof Uint8Array ? data : new Uint8Array(data);

  // Convert binary to latin1 string for stream pattern matching
  let binaryString = '';
  for (let i = 0; i < uint8.length; i++) {
    binaryString += String.fromCharCode(uint8[i]);
  }

  const streamRegex = /stream[\r\n]+([\s\S]*?)[\r\n]+endstream/g;
  let match: RegExpExecArray | null;
  const extractedLines: string[] = [];

  while ((match = streamRegex.exec(binaryString)) !== null) {
    const rawChunk = match[1];
    const chunkBytes = new Uint8Array(rawChunk.length);
    for (let i = 0; i < rawChunk.length; i++) {
      chunkBytes[i] = rawChunk.charCodeAt(i);
    }

    let decompressedStr = '';
    // Decompress FlateDecode streams using pako
    try {
      const inflated = pako.inflate(chunkBytes);
      decompressedStr = String.fromCharCode.apply(null, inflated as any);
    } catch {
      try {
        const rawInflated = pako.inflateRaw(chunkBytes);
        decompressedStr = String.fromCharCode.apply(null, rawInflated as any);
      } catch {
        decompressedStr = rawChunk;
      }
    }

    // 1. Decode UTF-16 BE Hex Blocks: <7b2c4e03...>
    const hexBlocks = decompressedStr.match(/<([0-9a-fA-F\s]+)>/g) || [];
    for (const hexB of hexBlocks) {
      const cleanHex = hexB.replace(/[<>\s]/g, '');
      let line = '';
      for (let j = 0; j < cleanHex.length; j += 4) {
        const code = cleanHex.slice(j, j + 4);
        if (code.length === 4) {
          const charCode = parseInt(code, 16);
          if (charCode > 31) {
            line += String.fromCharCode(charCode);
          }
        }
      }
      if (line.trim()) {
        extractedLines.push(line.trim());
      }
    }

    // 2. Decode Text Literal Blocks: (...) Tj
    const literalMatches = decompressedStr.match(/\(([^)]+)\)\s*(?:Tj|TJ|')/g) || [];
    for (const lit of literalMatches) {
      const textMatch = lit.match(/\(([^)]+)\)/);
      if (textMatch && textMatch[1].trim()) {
        const unescaped = textMatch[1].replace(/\\([()\\])/g, '$1');
        if (/[\u4e00-\u9fa5]/.test(unescaped) || unescaped.length >= 2) {
          extractedLines.push(unescaped.trim());
        }
      }
    }
  }

  const result = extractedLines.join('\n').trim();
  if (result.length >= 6) {
    return result;
  }

  // Fallback: search raw binary for any UTF-16 BE Chinese characters
  const fallbackChars: string[] = [];
  for (let i = 0; i < uint8.length - 1; i += 2) {
    const code = (uint8[i] << 8) | uint8[i + 1];
    if (
      (code >= 0x4e00 && code <= 0x9fa5) ||
      code === 0x3002 ||
      code === 0xff0c ||
      code === 0x300a ||
      code === 0x300b
    ) {
      fallbackChars.push(String.fromCharCode(code));
    }
  }

  if (fallbackChars.length >= 10) {
    return fallbackChars.join('');
  }

  throw new Error('未能在 PDF 中識別到中文文字（可能是純掃描圖片 PDF），建議使用文字貼上或拍攝照片。');
}

/**
 * Intelligently analyzes Chinese text, extracting passage title, vocabulary, context sentences,
 * and generates matching dictation, stroke, mock exam, and revision note objects.
 */
export function analyzeChinesePassage(
  rawText: string,
  fileName?: string,
): RecognizedPassage {
  const cleanedText = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const lines = cleanedText.split('\n').map((l) => l.trim()).filter(Boolean);

  // 1. Detect Title
  let title = '課文默書練習';
  const bracketMatch = cleanedText.match(/《([^》]+)》/);
  const lessonMatch = cleanedText.match(/(第[一二三四五六七八九十\d]+課[^\n]+)/);

  if (bracketMatch) {
    title = `《${bracketMatch[1]}》`;
  } else if (lessonMatch) {
    title = lessonMatch[1].slice(0, 24);
  } else if (fileName) {
    title = fileName.replace(/\.[^.]+$/, '').slice(0, 24);
  } else if (lines[0]) {
    title = lines[0].slice(0, 24);
  }

  // 2. Split into sentences (by Chinese punctuation)
  const sentences = cleanedText
    .split(/[。！？\n；]/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  // 3. Extract Vocabulary Words
  const detectedWordsSet = new Set<string>();

  // A. Check for explicit vocabulary section
  const vocabSectionMatch = cleanedText.match(
    /(?:生字|詞語|默書|生詞|詞彙|認讀|考詞)[：:\n]([\s\S]+)/,
  );

  if (vocabSectionMatch) {
    const sectionText = vocabSectionMatch[1];
    const explicitWords = sectionText.match(/[\u4e00-\u9fa5]{2,4}/g);
    if (explicitWords) {
      explicitWords.forEach((w) => {
        if (!['詞語', '生字', '默書', '第一', '第二', '第三', '第四'].includes(w)) {
          detectedWordsSet.add(w);
        }
      });
    }
  }

  // B. Scan passage against primary lexicon
  for (const item of COMMON_PRIMARY_LEXICON) {
    if (cleanedText.includes(item)) {
      detectedWordsSet.add(item);
    }
  }

  // C. Fallback: If still under 6 words, extract 2-4 character words
  if (detectedWordsSet.size < 6) {
    const candidateWords = cleanedText.match(/[\u4e00-\u9fa5]{2,4}/g) || [];
    const stopWords = new Set([
      '到了', '一個', '一個個', '我們', '他們', '她們', '甚麼', '什麼',
      '怎樣', '如何', '因為', '所以', '如果', '但是', '而且', '雖然',
      '可以', '沒有', '開始', '看見', '這樣', '那樣', '十分', '非常',
    ]);
    for (const c of candidateWords) {
      if (!stopWords.has(c) && c.length >= 2 && c.length <= 4) {
        detectedWordsSet.add(c);
        if (detectedWordsSet.size >= 8) break;
      }
    }
  }

  const rawWordsList = Array.from(detectedWordsSet).slice(0, 10);
  if (rawWordsList.length === 0) {
    rawWordsList.push('春天', '溫暖', '大自然', '快樂', '美麗', '讀書');
  }

  // 4. Map words to their context sentences
  const wordsWithSentences = rawWordsList.map((word, idx) => {
    const matchingSentence =
      sentences.find((s) => s.includes(word)) ||
      `${word}在課文中有著深刻而美好的寓意。`;
    const cleanSentence = matchingSentence.endsWith('。')
      ? matchingSentence
      : `${matchingSentence}。`;

    return {
      id: `w_uploaded_${word}_${idx}`,
      word,
      pinyin: '',
      jyutping: '',
      sentence: cleanSentence,
      speechText: `${word}。${cleanSentence}。${word}。`,
      characters: Array.from(word),
      selected: true,
    };
  });

  // 5. Generate DictationLesson
  const lessonId = `lesson_up_${Date.now()}`;
  const generatedLesson: DictationLesson = {
    id: lessonId,
    title,
    grade: '小學中文',
    subject: '中文默書',
    sourceImageTitle: fileName || '上載課文文檔',
    coverDesc: `讀到 ${wordsWithSentences.length} 個詞語`,
    isCustom: true,
    createdAt: Date.now(),
    words: wordsWithSentences,
  };

  // 6. Generate RevisionNote
  const generatedNote: RevisionNote = {
    id: `note_up_${Date.now()}`,
    lessonId,
    title: `${title} 溫習重點筆記`,
    grade: '小學中文',
    summary:
      cleanedText.length > 120
        ? cleanedText.slice(0, 110) + '……'
        : cleanedText,
    vocabulary: wordsWithSentences.map((w) => ({
      word: w.word,
      jyutping: '',
      pinyin: '',
      radical: '中',
      strokes: w.word.length * 6,
      meaning: `課文重要詞彙，出現於「${w.sentence}」。`,
      collocation: `${w.word}運用`,
    })),
    strokeTraps: wordsWithSentences.slice(0, 3).map((w) => ({
      char: w.word[0],
      warning: `注意「${w.word[0]}」字形筆順規範！`,
      correctRule: `書寫「${w.word}」時需按標準筆畫先外後內、先橫後豎。`,
    })),
    samplePassage: cleanedText.slice(0, 300),
  };

  // Collect all unique Chinese characters from the passage
  const allCharacters = Array.from(
    new Set(Array.from(cleanedText).filter((c) => /[\u4e00-\u9fa5]/.test(c))),
  );

  // Collect all distinct meaningful words found in passage
  const allWords = Array.from(detectedWordsSet);

  return {
    title,
    passageText: cleanedText,
    words: wordsWithSentences.map((w) => ({
      word: w.word,
      sentence: w.sentence,
      pinyin: w.pinyin,
      jyutping: w.jyutping,
      selected: true,
    })),
    allWords,
    allCharacters,
    generatedLesson,
    generatedNote,
  };
}
