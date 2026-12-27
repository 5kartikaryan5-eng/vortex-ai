import type { MediaAspectRatio } from '../types/chat.ts';
import { getPollinationsDimensionsForAspect } from './chatUtils.ts';

export const PROMPT_DIRECTOR_SYSTEM_INSTRUCTION =
  'Rewrite this user request into a vivid, highly detailed, photorealistic DALL-E 3 / GPT-Image style visual prompt (under 60 words) describing realistic human facial features, natural lighting, cinematic 35mm camera composition, and rich background details. Output ONLY the enhanced prompt text, nothing else.';

export const PRIMARY_POLLINATIONS_MODEL = 'gptimage';
export const FALLBACK_POLLINATIONS_MODEL = 'flux-realism';
export const IMAGE_PRIMARY_TIMEOUT_MS = 15000;
export const IMAGE_FALLBACK_TIMEOUT_MS = 25000;

export function resolveSafeSeed(seed?: number): number {
  const raw = typeof seed === 'number' && Number.isFinite(seed) ? Math.abs(Math.floor(seed)) : Date.now();
  const bounded = raw % 2147483647;
  return bounded > 0 ? bounded : 424242;
}

export function sanitizeEnhancedPrompt(raw: unknown, fallbackPrompt: string): string {
  const fallback = fallbackPrompt.replace(/\s+/g, ' ').trim() || 'Photorealistic cinematic scene';
  if (typeof raw !== 'string') return fallback;
  let cleaned = raw
    .replace(/```[\s\S]*?```/g, '')
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;

  const words = cleaned.split(' ');
  if (words.length > 60) {
    cleaned = words.slice(0, 60).join(' ').replace(/[,;:.!?-]+$/, '').trim();
  }
  return cleaned || fallback;
}

export function isPollinationsImageUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'image.pollinations.ai' &&
      parsed.pathname.startsWith('/prompt/')
    );
  } catch {
    return false;
  }
}

export function buildPollinationsModelUrl(
  prompt: string,
  model: string,
  seed?: number,
  aspectRatio: MediaAspectRatio = '1:1',
): string {
  const cleanPrompt = sanitizeEnhancedPrompt(prompt, prompt);
  const dims = getPollinationsDimensionsForAspect(aspectRatio);
  const safeSeed = resolveSafeSeed(seed);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=${dims.width}&height=${dims.height}&model=${encodeURIComponent(model)}&nologo=true&seed=${safeSeed}`;
}

export function buildGptImageUrl(
  enhancedPrompt: string,
  seed?: number,
  aspectRatio: MediaAspectRatio = '1:1',
): string {
  return buildPollinationsModelUrl(enhancedPrompt, PRIMARY_POLLINATIONS_MODEL, seed, aspectRatio);
}

export function buildFluxRealismUrl(
  enhancedPrompt: string,
  seed?: number,
  aspectRatio: MediaAspectRatio = '1:1',
): string {
  return buildPollinationsModelUrl(enhancedPrompt, FALLBACK_POLLINATIONS_MODEL, seed, aspectRatio);
}

export function isGptImagePollinationsUrl(url: string): boolean {
  if (!isPollinationsImageUrl(url)) return false;
  try {
    const parsed = new URL(url);
    return parsed.searchParams.get('model') === PRIMARY_POLLINATIONS_MODEL;
  } catch {
    return false;
  }
}

export async function enhanceImagePromptViaDirector(
  rawPrompt: string,
  options: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    timeoutMs?: number;
  } = {},
): Promise<{ enhancedPrompt: string; enhanced: boolean }> {
  const cleanRaw = rawPrompt.replace(/\s+/g, ' ').trim();
  if (!cleanRaw) {
    return { enhancedPrompt: 'Photorealistic cinematic scene', enhanced: false };
  }

  const fetchFn = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 5500;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    const res = await fetchFn('/api/enhance-image-prompt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: cleanRaw }),
      signal: controller.signal,
    });
    if (!res.ok) {
      return { enhancedPrompt: cleanRaw, enhanced: false };
    }
    const data = (await res.json()) as { enhancedPrompt?: unknown; enhanced?: boolean };
    const candidate = sanitizeEnhancedPrompt(data?.enhancedPrompt, cleanRaw);
    return {
      enhancedPrompt: candidate,
      enhanced: Boolean(data?.enhanced ?? (candidate !== cleanRaw)),
    };
  } catch (err) {
    if (options.signal?.aborted) {
      const abortErr = new Error('Aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if ((err as { name?: string })?.name === 'AbortError' && options.signal?.aborted) {
      throw err;
    }
    return { enhancedPrompt: cleanRaw, enhanced: false };
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}
