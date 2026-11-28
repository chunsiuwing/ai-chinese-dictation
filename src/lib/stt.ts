/**
 * Voice spelling: record the student's answer, send the short clip to the
 * coach's transcription endpoint, get the letters back.
 *
 * The recorder itself is created with `useAudioRecorder` inside the session
 * screen (it is a React hook) and passed into these helpers.
 */

import { Platform } from 'react-native';
import {
  AudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { AiError, transcribe } from './ai/client';
import type { AiSettings } from './ai/settings';

export async function ensureMicPermission(): Promise<boolean> {
  try {
    const res = await requestRecordingPermissionsAsync();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function startRecording(recorder: AudioRecorder): Promise<void> {
  try {
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
  } catch {
    // not fatal — some platforms reject mode changes
  }
  await recorder.prepareToRecordAsync(RecordingPresets.HIGH_QUALITY);
  recorder.record();
}

/** Stops and returns the local file uri, or null when nothing was captured. */
export async function stopRecording(recorder: AudioRecorder): Promise<string | null> {
  try {
    await recorder.stop();
    return recorder.uri ?? null;
  } catch {
    return null;
  }
}

export interface Clip {
  uri: string;
  name: string;
  type: string;
}

/** Transcribe a clip into what the student said (raw text, not letters yet). */
export async function transcribeClip(clip: Clip, settings: AiSettings, prompt: string): Promise<string> {
  const payload: Blob | { uri: string; name: string; type: string } =
    Platform.OS === 'web' ? await (await fetch(clip.uri)).blob() : clip;
  const text = await transcribe(settings, payload, prompt);
  if (!text) throw new AiError('Could not hear any letters — please try again', 'shape');
  return text;
}

/** True when this provider can transcribe audio at all. */
export function voiceAvailable(settings: AiSettings): boolean {
  return Boolean(
    settings.provider !== 'builtin' &&
      settings.apiKey &&
      settings.baseUrl &&
      !['gemini', 'deepseek', 'custom'].includes(settings.provider),
  );
}
