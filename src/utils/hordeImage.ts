import { DEFAULT_MEDIA_NEGATIVE_PROMPT } from './chatUtils.ts';

export interface HordeCheckResponse {
  finished?: number;
  processing?: number;
  restarted?: number;
  waiting?: number;
  done?: boolean;
  faulted?: boolean;
  wait_time?: number;
  queue_position?: number;
  is_possible?: boolean;
}

export interface HordeStatusGeneration {
  img?: string;
  seed?: string | number;
  model?: string;
  censored?: boolean;
}

export interface HordeStatusResponse {
  done?: boolean;
  faulted?: boolean;
  generations?: HordeStatusGeneration[];
}

export function computeHordeProgress(
  check: HordeCheckResponse,
  elapsedMs: number,
  timeoutMs = 25000,
): number {
  if (check.done) return 100;
  const timeRatio = Math.min(1, Math.max(0, elapsedMs / Math.max(1000, timeoutMs)));
  let progress = 12 + timeRatio * 68;

  if ((check.processing ?? 0) > 0) {
    progress = Math.max(progress, 48 + timeRatio * 42);
  } else if (typeof check.queue_position === 'number' && check.queue_position <= 2) {
    progress = Math.max(progress, 34 + timeRatio * 40);
  }
  if ((check.finished ?? 0) > 0) {
    progress = Math.max(progress, 92);
  }
  return Math.min(96, Math.max(10, Math.round(progress)));
}

export function sanitizeSvgIllustration(rawInput: string): string | null {
  if (typeof rawInput !== 'string') return null;
  const cleaned = rawInput
    .trim()
    .replace(/^```(?:svg|xml|html)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const match = cleaned.match(/<svg\b[^>]*>[\s\S]*<\/svg>/i);
  if (!match) return null;

  let svg = match[0];

  // Strip scripts, foreignObject, inline event handlers, and unsafe URI schemes
  svg = svg
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/\b(?:href|xlink:href)\s*=\s*(?:"https?:[^"]*"|'https?:[^']*')/gi, '');

  const openTagMatch = svg.match(/^<svg\b([^>]*)>/i);
  if (!openTagMatch) return null;

  let attrs = openTagMatch[1];
  if (!/\bxmlns\s*=/.test(attrs)) {
    attrs += ' xmlns="http://www.w3.org/2000/svg"';
  }
  if (!/\bviewBox\s*=/.test(attrs)) {
    attrs += ' viewBox="0 0 800 800"';
  }
  if (!/\bwidth\s*=/.test(attrs)) {
    attrs += ' width="800"';
  }
  if (!/\bheight\s*=/.test(attrs)) {
    attrs += ' height="800"';
  }

  return svg.replace(/^<svg\b[^>]*>/i, `<svg${attrs}>`);
}

export function svgToDataUri(svgMarkup: string): string {
  if (typeof Buffer !== 'undefined') {
    const b64 = Buffer.from(svgMarkup, 'utf8').toString('base64');
    return `data:image/svg+xml;base64,${b64}`;
  }
  const bytes = new TextEncoder().encode(svgMarkup);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEmergencyFallbackSvg(prompt: string): string {
  const safeLabel = escapeXmlText(prompt.trim().slice(0, 68) || 'Vortex Studio Artwork');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">
  <defs>
    <radialGradient id="bgGrad" cx="50%" cy="42%" r="70%">
      <stop offset="0%" stop-color="#1E1B4B"/>
      <stop offset="52%" stop-color="#0B132B"/>
      <stop offset="100%" stop-color="#030509"/>
    </radialGradient>
    <linearGradient id="aurora" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00E5FF" stop-opacity="0.72"/>
      <stop offset="50%" stop-color="#7C3AED" stop-opacity="0.58"/>
      <stop offset="100%" stop-color="#F59E0B" stop-opacity="0.65"/>
    </linearGradient>
    <radialGradient id="orbCore" cx="38%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#FEF3C7"/>
      <stop offset="35%" stop-color="#38BDF8"/>
      <stop offset="78%" stop-color="#4F46E5"/>
      <stop offset="100%" stop-color="#090D16"/>
    </radialGradient>
    <filter id="glow" x="-30%" y="-30%" width="160%" height="160%">
      <feGaussianBlur stdDeviation="18" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  </defs>
  <rect width="800" height="800" fill="url(#bgGrad)"/>
  <path d="M0,560 Q220,420 420,510 T800,430 L800,800 L0,800 Z" fill="url(#aurora)" opacity="0.28"/>
  <path d="M0,650 Q260,540 520,620 T800,560 L800,800 L0,800 Z" fill="#0F172A" opacity="0.82"/>
  <circle cx="400" cy="340" r="150" fill="url(#orbCore)" filter="url(#glow)"/>
  <ellipse cx="400" cy="340" rx="255" ry="62" transform="rotate(-14 400 340)" fill="none" stroke="url(#aurora)" stroke-width="10" opacity="0.88"/>
  <ellipse cx="400" cy="340" rx="295" ry="74" transform="rotate(-14 400 340)" fill="none" stroke="#BAE6FD" stroke-width="2.5" opacity="0.48"/>
  <circle cx="150" cy="140" r="3" fill="#FFFFFF" opacity="0.9"/>
  <circle cx="640" cy="170" r="4" fill="#BAE6FD" opacity="0.85"/>
  <circle cx="210" cy="240" r="2.5" fill="#FDE047" opacity="0.85"/>
  <circle cx="690" cy="310" r="3" fill="#FFFFFF" opacity="0.8"/>
  <circle cx="120" cy="430" r="2.5" fill="#7DD3FC" opacity="0.8"/>
  <rect x="72" y="655" width="656" height="66" rx="18" fill="#070B14" fill-opacity="0.78" stroke="#38BDF8" stroke-opacity="0.38" stroke-width="1.5"/>
  <text x="400" y="695" text-anchor="middle" fill="#E0F2FE" font-family="system-ui,sans-serif" font-size="22" font-weight="600">${safeLabel}</text>
</svg>`;
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface GenerateHordeOptions {
  onProgress?: (progressText: string, percent: number) => void;
  signal?: AbortSignal;
  timeoutMs?: number;
  pollIntervalMs?: number;
  negativePrompt?: string;
  width?: number;
  height?: number;
}

export async function generateImageViaAiHorde(
  exactCleanPrompt: string,
  options: GenerateHordeOptions = {},
): Promise<{ imageUrl: string; seed?: number }> {
  const timeoutMs = options.timeoutMs ?? 25000;
  const pollIntervalMs = options.pollIntervalMs ?? 2500;
  const startTime = Date.now();
  const width = options.width ?? 512;
  const height = options.height ?? 512;
  const negativePrompt = (options.negativePrompt ?? DEFAULT_MEDIA_NEGATIVE_PROMPT).trim();
  const hordePrompt =
    negativePrompt && !exactCleanPrompt.includes('###')
      ? `${exactCleanPrompt} ### ${negativePrompt}`
      : exactCleanPrompt;

  options.onProgress?.('🎨 Rendering HD Visual... 10%', 10);

  const asyncController = new AbortController();
  const asyncTimeout = window.setTimeout(() => asyncController.abort(), 10000);
  const forwardAbort = () => asyncController.abort();
  options.signal?.addEventListener('abort', forwardAbort, { once: true });

  let jobId = '';
  try {
    const createRes = await fetch('https://aihorde.net/api/v2/generate/async', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: '0000000000',
      },
      body: JSON.stringify({
        prompt: hordePrompt,
        params: {
          width,
          height,
          steps: 20,
          n: 1,
        },
        models: ['Deliberate', 'stable_diffusion'],
      }),
      signal: asyncController.signal,
    });

    if (!createRes.ok) {
      throw new Error(`AI Horde submission returned ${createRes.status}`);
    }
    const created = (await createRes.json()) as { id?: string };
    if (!created.id) {
      throw new Error('AI Horde did not return a generation ID');
    }
    jobId = created.id;
  } finally {
    window.clearTimeout(asyncTimeout);
    options.signal?.removeEventListener('abort', forwardAbort);
  }

  while (Date.now() - startTime < timeoutMs) {
    if (options.signal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    }

    const remainingMs = timeoutMs - (Date.now() - startTime);
    if (remainingMs <= 0) break;

    await sleepAbortable(Math.min(pollIntervalMs, remainingMs), options.signal);

    const checkRes = await fetch(`https://aihorde.net/api/v2/generate/check/${encodeURIComponent(jobId)}`, {
      signal: options.signal,
    });
    if (!checkRes.ok) {
      throw new Error(`AI Horde check failed (${checkRes.status})`);
    }
    const check = (await checkRes.json()) as HordeCheckResponse;

    if (check.faulted || check.is_possible === false) {
      throw new Error('AI Horde generation faulted or unsupported');
    }

    const elapsedMs = Date.now() - startTime;
    const pct = computeHordeProgress(check, elapsedMs, timeoutMs);
    options.onProgress?.(`🎨 Rendering HD Visual... ${pct}%`, pct);

    if (check.done === true) {
      const statusRes = await fetch(
        `https://aihorde.net/api/v2/generate/status/${encodeURIComponent(jobId)}`,
        { signal: options.signal },
      );
      if (!statusRes.ok) {
        throw new Error(`AI Horde status failed (${statusRes.status})`);
      }
      const status = (await statusRes.json()) as HordeStatusResponse;
      const gen = status.generations?.[0];
      const rawImg = gen?.img?.trim();
      if (!rawImg) {
        throw new Error('AI Horde returned empty image result');
      }
      const imageUrl =
        rawImg.startsWith('http://') ||
        rawImg.startsWith('https://') ||
        rawImg.startsWith('data:image/')
          ? rawImg
          : `data:image/webp;base64,${rawImg}`;
      const parsedSeed = Number(gen?.seed);
      return {
        imageUrl,
        seed: Number.isFinite(parsedSeed) ? parsedSeed : Date.now(),
      };
    }
  }

  throw new Error('AI Horde generation timed out after 25s');
}
