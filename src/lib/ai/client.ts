/**
 * OpenAI-compatible chat + transcription client.
 *
 * Every call: 20s timeout, structured errors, and callers must be written
 * so a failure falls back to the offline path — the lesson never stalls.
 */

import { hasCloudAi, type AiSettings } from './settings';

export class AiError extends Error {
  constructor(message: string, readonly kind: 'network' | 'auth' | 'shape' | 'none') {
    super(message);
  }
}

const TIMEOUT_MS = 20000;

async function withTimeout(input: string, init: RequestInit, ms = numberAsTimeout()): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
function numberAsTimeout() {
  return TIMEOUT_MS;
}

/** Strip ```json fences and parse, tolerating chatty models. */
export function parseJson(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?/i, '')
    .replace(/```$/, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  const body = start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned;
  return JSON.parse(body);
}

/**
 * One-shot chat completion that must return JSON.
 * `schemaHint` describes the shape in plain words.
 */
export async function chatJson(
  settings: AiSettings,
  system: string,
  user: string,
): Promise<unknown> {
  if (!hasCloudAi(settings)) throw new AiError('No AI coach configured', 'none');

  const url = `${settings.baseUrl.replace(/\/$/, '')}/chat/completions`;
  let res: Response;
  try {
    res = await withTimeout(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.apiKey}`,
      },
      body: JSON.stringify({
        model: settings.model,
        temperature: 0.2,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
  } catch (e) {
    throw new AiError(`Network problem: ${(e as Error).message}`, 'network');
  }

  if (res.status === 401 || res.status === 403) throw new AiError('Rejected the API key (HTTP ' + res.status + ')', 'auth');
  if (!res.ok) throw new AiError(`HTTP ${res.status}`, 'network');

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new AiError('Empty response', 'shape');
  try {
    return parseJson(content);
  } catch {
    throw new AiError('Response was not valid JSON', 'shape');
  }
}

/**
 * Transcribe a short voice clip of a student spelling letters.
 * Only providers with a Whisper-style endpoint can do this.
 */
export async function transcribe(
  settings: AiSettings,
  file: Blob | { uri: string; name: string; type: string },
  prompt: string,
): Promise<string> {
  if (!hasCloudAi(settings)) throw new AiError('Voice spelling needs an API key', 'none');

  const url = `${settings.baseUrl.replace(/\/$/, '')}/audio/transcriptions`;
  const form = new FormData();
  // React Native FormData accepts { uri, name, type } blobs directly;
  // on web we pass a real Blob instead.
  form.append('file', file as Blob);
  form.append('model', 'whisper-1');
  form.append('language', 'en');
  form.append('prompt', prompt);

  let res: Response;
  try {
    res = await withTimeout(url, { method: 'POST', headers: { Authorization: `Bearer ${settings.apiKey}` }, body: form });
  } catch (e) {
    throw new AiError(`Network problem: ${(e as Error).message}`, 'network');
  }
  if (res.status === 401 || res.status === 403) throw new AiError('Rejected the API key (HTTP ' + res.status + ')', 'auth');
  if (res.status === 404) throw new AiError('This provider has no transcription endpoint', 'shape');
  if (!res.ok) throw new AiError(`HTTP ${res.status}`, 'network');

  const data = (await res.json()) as { text?: string };
  return (data.text ?? '').trim();
}

/** Cheap "does this work?" check used by the settings screen. */
export async function testConnection(settings: AiSettings): Promise<string> {
  if (!hasCloudAi(settings)) throw new AiError('Pick a provider and paste an API key', 'none');
  const out = await chatJson(
    settings,
    'Reply with strict JSON only.',
    'Return exactly {"ok":true} and nothing else.',
  );
  if (typeof out !== 'object' || out === null) throw new AiError('Unexpected reply', 'shape');
  return `Connected to ${settings.model} ✅`;
}
