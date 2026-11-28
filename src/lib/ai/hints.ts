/**
 * Cloud AI coach: interpret fuzzy speech transcripts and re-word hints.
 *
 * Two hard rules enforced here:
 *  1. The AI NEVER decides correctness — grading.ts does that locally.
 *  2. Every AI call has an offline fallback, so a missing key, a dead
 *     endpoint or a timeout never blocks the lesson.
 */

import type { Hint, LetterCheck } from '../types';
import { buildLocalHint, transcriptToLetters, type HintInput } from '../grading';
import { chatJson } from './client';
import { hasCloudAi, type AiSettings } from './settings';

/**
 * Ask the model to clean up what the microphone heard (letter names, stray
 * words, mixed language). The target word is deliberately NOT provided —
 * the AI extracts letters only, it can never nudge a wrong answer toward
 * the right one. Returns the local parse when no coach is configured.
 */
export async function interpretTranscript(
  raw: string,
  settings: AiSettings,
): Promise<string> {
  const local = transcriptToLetters(raw);
  if (!hasCloudAi(settings) || !raw.trim()) return local;

  try {
    const out = await chatJson(
      settings,
      `You convert what a student said while spelling into plain letters.
They are spelling an English word letter by letter (for example they might say "a p p l e", "double p", or "bee ess").
Do NOT guess or correct the word itself — only convert letter names and words into letters.
Ignore greetings, filler words and noise. Output only the letters heard, lowercase, no spaces.
Return STRICT JSON only: {"letters":"apple"}`,
      `Microphone heard: "${raw}"`,
    );
    const letters = (out as { letters?: unknown })?.letters;
    if (typeof letters === 'string') {
      const cleaned = letters.toLowerCase().replace(/[^a-z]/g, '');
      if (cleaned) return cleaned;
    }
  } catch {
    // fall through to the local parser
  }
  return local;
}

/** Re-word the ladder hint in a warm, child-friendly voice when possible. */
export async function coachHint(
  input: HintInput & { checks: LetterCheck[]; attempt: number; transcript: string },
  settings: AiSettings,
): Promise<Hint> {
  const fallback = buildLocalHint(input);
  if (!hasCloudAi(settings)) return fallback;

  const { lesson, checks, attempt, transcript } = input;
  try {
    const out = await chatJson(
      settings,
      `You are a kind English phonics coach for a Hong Kong primary student.
You receive a target word, its syllables, the student's spoken attempt, and which hint level to give (1-4, escalating).
Write ONE short hint (max 2 sentences) in simple English. Never reveal the full spelling before level 4.
Level 1: letters count + syllables + first letter.
Level 2: give the first syllable only.
Level 3: point at the first wrong position and its correct letter, plus the opening sound.
Level 4: reveal the word and its syllables.
Return STRICT JSON only: {"hint":"..."}`,
      JSON.stringify({
        word: lesson.word,
        syllables: lesson.syllables.map((s) => ({ text: s.text, sounds: s.sounds.map((x) => x.symbol), spoken: s.spoken })),
        attempt,
        heard: transcript,
        wrongPositions: checks.map((c, i) => (c.correct ? null : i + 1)).filter(Boolean),
        pattern: checks.map((c) => (c.correct ? c.target : '_')).join(' '),
      }),
    );
    const text = (out as { hint?: unknown })?.hint;
    if (typeof text === 'string' && text.trim().length > 4) {
      return { ...fallback, text: text.trim(), fromAi: true };
    }
  } catch {
    // keep the offline wording
  }
  return fallback;
}

/** Optional: a one-line encouragement after a correct answer. */
export async function celebrateLine(word: string, attempt: number, settings: AiSettings): Promise<string | null> {
  if (!hasCloudAi(settings)) return null;
  try {
    const out = await chatJson(
      settings,
      'You cheer for primary students. Return STRICT JSON {"line":"..."} with max 8 words.',
      `The student spelled "${word}" correctly ${attempt === 1 ? 'on the FIRST try' : `in ${attempt} tries`}.`,
    );
    const line = (out as { line?: unknown })?.line;
    return typeof line === 'string' && line.trim() ? line.trim() : null;
  } catch {
    return null;
  }
}
