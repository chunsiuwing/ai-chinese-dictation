/**
 * AI coach settings — provider presets + storage.
 *
 * The API key lives in expo-secure-store (never in plain AsyncStorage,
 * never in exports or URLs). Falls back to AsyncStorage on web.
 */

import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export interface AiProviderPreset {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  needsKey: boolean;
  /** can the endpoint transcribe audio (Whisper-style)? */
  transcription: boolean;
}

export const AI_PRESETS: AiProviderPreset[] = [
  { id: 'builtin', label: 'Built-in coach (offline, no key)', baseUrl: '', model: '', needsKey: false, transcription: false },
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', needsKey: true, transcription: true },
  { id: 'gemini', label: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.0-flash', needsKey: true, transcription: false },
  { id: 'deepseek', label: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat', needsKey: true, transcription: false },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', needsKey: true, transcription: true },
  { id: 'custom', label: 'Custom endpoint', baseUrl: '', model: '', needsKey: true, transcription: false },
];

export interface AiSettings {
  provider: string;
  baseUrl: string;
  model: string;
  apiKey: string;
}

export const DEFAULT_AI: AiSettings = {
  provider: 'builtin',
  baseUrl: '',
  model: '',
  apiKey: '',
};

const SETTINGS_KEY = 'blend.ai.settings';

const keyName = (name: string) =>
  Platform.OS === 'web' ? `web.${name}` : name;

export async function loadAiSettings(): Promise<AiSettings> {
  try {
    const json = await AsyncStorage.getItem(SETTINGS_KEY);
    if (!json) return DEFAULT_AI;
    const parsed = JSON.parse(json) as Omit<AiSettings, 'apiKey'>;
    const apiKey = await readSecret();
    return { ...DEFAULT_AI, ...parsed, apiKey };
  } catch {
    return DEFAULT_AI;
  }
}

export async function saveAiSettings(settings: AiSettings): Promise<void> {
  const { apiKey, ...rest } = settings;
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(rest));
  await writeSecret(apiKey);
}

export function hasCloudAi(settings: AiSettings): boolean {
  return Boolean(settings.provider !== 'builtin' && settings.apiKey && settings.baseUrl);
}

export function presetFor(provider: string): AiProviderPreset | undefined {
  return AI_PRESETS.find((p) => p.id === provider);
}

async function readSecret(): Promise<string> {
  try {
    if (Platform.OS === 'web') return (await AsyncStorage.getItem(keyName('blend.ai.key'))) ?? '';
    return (await SecureStore.getItemAsync(keyName('blend_ai_key'))) ?? '';
  } catch {
    return '';
  }
}

async function writeSecret(value: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      await AsyncStorage.setItem(keyName('blend.ai.key'), value);
      return;
    }
    if (value) await SecureStore.setItemAsync(keyName('blend_ai_key'), value);
    else await SecureStore.deleteItemAsync(keyName('blend_ai_key'));
  } catch {
    // storage unavailable — settings simply won't persist
  }
}
