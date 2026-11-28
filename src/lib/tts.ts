/**
 * Text-to-speech helpers built on expo-speech (works in Expo Go).
 *
 * Used for: reading the word, playing each syllable's sounds, and the
 * Step 3 stitch ("in" … "for" … "ma" … "shun" … then the whole word).
 */

import * as Speech from 'expo-speech';

export interface SpeakOptions {
  language?: string;
  rate?: number;
  onDone?: () => void;
}

let cancelled = false;

/** Cancel anything currently being read (called when the student moves on). */
export function stopSpeaking(): void {
  cancelled = true;
  Speech.stop();
}

export function speak(text: string, options: SpeakOptions = {}): void {
  cancelled = false;
  Speech.speak(text, {
    language: options.language ?? 'en-US',
    rate: options.rate ?? 0.75,
    pitch: 1.05,
    onDone: () => options.onDone?.(),
    onError: () => options.onDone?.(),
  });
}

/**
 * Speak a list of parts in order, with an optional gap between them so a
 * child can hear each beat (syllable) separately. Safe to interrupt.
 */
export function speakSequence(
  parts: string[],
  options: SpeakOptions & { gapMs?: number } = {},
): void {
  cancelled = false;
  const gap = options.gapMs ?? 380;

  const next = (index: number) => {
    if (cancelled) return;
    if (index >= parts.length) {
      options.onDone?.();
      return;
    }
    Speech.speak(parts[index], {
      language: options.language ?? 'en-US',
      rate: options.rate ?? 0.7,
      pitch: 1.05,
      onDone: () => {
        if (cancelled) return;
        setTimeout(() => next(index + 1), gap);
      },
      onError: () => {
        if (cancelled) return;
        setTimeout(() => next(index + 1), gap);
      },
    });
  };

  next(0);
}
