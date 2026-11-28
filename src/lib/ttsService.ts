import * as Speech from 'expo-speech';

export type SpeechLanguage = 'zh-HK' | 'zh-CN' | 'zh-TW';

export interface TTSOptions {
  language?: SpeechLanguage;
  rate?: number; // 0.65 for slower, 0.85 for normal
  pitch?: number;
  onStart?: () => void;
  onDone?: () => void;
}

let isCancelled = false;

export function stopSpeech(): void {
  isCancelled = true;
  Speech.stop();
}

export function speakSingle(text: string, options: TTSOptions = {}): void {
  isCancelled = false;
  options.onStart?.();

  Speech.speak(text, {
    language: options.language ?? 'zh-HK',
    rate: options.rate ?? 0.85,
    pitch: 1.0,
    onDone: () => {
      if (!isCancelled) {
        options.onDone?.();
      }
    },
    onError: () => {
      // If zh-HK voice is not installed on this specific device, fallback to zh-CN or default
      if (options.language === 'zh-HK') {
        Speech.speak(text, {
          language: 'zh-CN',
          rate: options.rate ?? 0.85,
          onDone: () => options.onDone?.(),
          onError: () => options.onDone?.(),
        });
      } else {
        options.onDone?.();
      }
    },
  });
}

/**
 * Standard Deskmate Dictation Pattern:
 * 1. Read word: "溫暖"
 * 2. Short pause (600ms)
 * 3. Read example sentence: "春天的陽光很溫暖"
 * 4. Short pause (600ms)
 * 5. Read word again: "溫暖"
 */
export function speakDictationTriple(
  word: string,
  sentence: string,
  options: TTSOptions = {},
): void {
  isCancelled = false;
  options.onStart?.();

  const lang = options.language ?? 'zh-HK';
  const rate = options.rate ?? 0.82;
  const gapMs = 600;

  // Step 1: Word
  Speech.speak(word, {
    language: lang,
    rate,
    pitch: 1.0,
    onDone: () => {
      if (isCancelled) return;
      setTimeout(() => {
        if (isCancelled) return;
        // Step 2: Sentence
        Speech.speak(sentence, {
          language: lang,
          rate: rate * 0.95,
          pitch: 1.0,
          onDone: () => {
            if (isCancelled) return;
            setTimeout(() => {
              if (isCancelled) return;
              // Step 3: Word again
              Speech.speak(word, {
                language: lang,
                rate,
                pitch: 1.0,
                onDone: () => {
                  if (!isCancelled) {
                    options.onDone?.();
                  }
                },
                onError: () => options.onDone?.(),
              });
            }, gapMs);
          },
          onError: () => options.onDone?.(),
        });
      }, gapMs);
    },
    onError: () => {
      // Fallback to zh-CN if zh-HK voice isn't ready
      Speech.speak(`${word}。${sentence}。${word}`, {
        language: 'zh-CN',
        rate,
        onDone: () => options.onDone?.(),
        onError: () => options.onDone?.(),
      });
    },
  });
}
