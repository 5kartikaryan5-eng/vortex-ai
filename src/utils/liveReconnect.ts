export const LIVE_MAX_AUTO_RETRIES = 3;
export const LIVE_BASE_BACKOFF_MS = 800;
export const LIVE_MAX_BACKOFF_MS = 4000;
export const LIVE_HEARTBEAT_INTERVAL_MS = 15000;
export const LIVE_MAX_BUFFERED_BYTES = 512 * 1024;

export function computeLiveReconnectDelayMs(
  attemptIndex: number,
  baseMs = LIVE_BASE_BACKOFF_MS,
  maxMs = LIVE_MAX_BACKOFF_MS,
): number {
  const safeAttempt = Math.max(0, Math.floor(attemptIndex));
  return Math.min(maxMs, baseMs * Math.pow(2, safeAttempt));
}

export function shouldAutoReconnectLive(options: {
  cancelled: boolean;
  userEnded: boolean;
  retryCount: number;
  maxRetries?: number;
  closeCode?: number;
}): boolean {
  if (options.cancelled || options.userEnded) return false;
  // Clean intentional close by user/server (1000) should not loop unless triggered by error
  if (options.closeCode === 1000) return false;
  const maxRetries = options.maxRetries ?? LIVE_MAX_AUTO_RETRIES;
  return options.retryCount < maxRetries;
}

export function isSocketReadyForMedia(
  ws: { readyState: number; bufferedAmount?: number } | null | undefined,
  openState = 1,
  maxBufferedBytes = LIVE_MAX_BUFFERED_BYTES,
): boolean {
  if (!ws || ws.readyState !== openState) return false;
  if (typeof ws.bufferedAmount === 'number' && ws.bufferedAmount > maxBufferedBytes) {
    return false;
  }
  return true;
}

export function formatLiveDisconnectMessage(rawMessage?: string | null): string {
  const raw = (rawMessage || '').trim();
  const lower = raw.toLowerCase();
  if (!raw || lower.includes('momentarily busy') || lower.includes('abnormal')) {
    return 'Live connection dropped. Tap Reconnect to continue.';
  }
  if (lower.includes('missing api key') || lower.includes('api key')) {
    return raw;
  }
  if (lower.includes('quota') || lower.includes('rate limit') || lower.includes('429')) {
    return 'Live voice server is temporarily at capacity. Please wait a moment and tap Reconnect.';
  }
  return raw;
}
