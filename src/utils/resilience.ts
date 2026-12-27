export const MAX_CONTEXT_MESSAGES = 200;
export const SILENT_RETRY_DELAY_MS = 750;
export const MAX_SILENT_RETRY_DELAY_MS = 4500;
export const MAX_SILENT_RETRIES_PER_MODEL = 3;

export const BUSY_FRIENDLY_ERROR_MESSAGE =
  '⚡ Network is momentarily busy—tap Regenerate to continue!';

export interface TrimmableMessage {
  role: string;
  isError?: boolean;
}

/**
 * Keeps the latest `maxMessages` (default 200) non-error turns so long
 * conversations preserve extensive memory, ensuring the slice begins on
 * a `user` turn whenever possible.
 */
export function trimChatContext<T extends TrimmableMessage>(
  messages: T[],
  maxMessages = MAX_CONTEXT_MESSAGES,
): T[] {
  if (!Array.isArray(messages) || messages.length === 0) return [];
  const valid = messages.filter((m) => !m.isError);
  if (valid.length === 0) return [];

  let sliced = valid.slice(-Math.max(1, maxMessages));
  while (sliced.length > 1 && sliced[0].role !== 'user') {
    sliced = sliced.slice(1);
  }
  return sliced;
}

export function extractErrorStatusAndMessage(err: unknown): {
  status: number;
  rawMessage: string;
} {
  const errObj = err as { status?: number; message?: string; code?: string };
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const statusMatch = rawMessage.match(
    /"code"\s*:\s*(\d{3})|\b(400|401|403|404|408|429|500|502|503|504)\b/,
  );
  const matchedCode = statusMatch ? Number(statusMatch[1] || statusMatch[2]) : undefined;
  const status = typeof errObj?.status === 'number' ? errObj.status : (matchedCode ?? 500);
  return { status, rawMessage };
}

export function isOverloadOrRateLimitError(status: number, rawMessage: string): boolean {
  if (status === 503 || status === 429 || status === 502 || status === 504 || status === 408) {
    return true;
  }
  return /\b(?:503|429|502|504|408)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|rate\s*limit|too many requests|temporarily busy/i.test(
    rawMessage,
  );
}

export function isTransientNetworkOrTimeoutError(status: number, rawMessage: string): boolean {
  if (status === 500 && /empty response|network|timed?\s*out|econn|etimedout|socket/i.test(rawMessage)) {
    return true;
  }
  return /ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|UND_ERR_CONNECT_TIMEOUT|UND_ERR_HEADERS_TIMEOUT|socket hang up|fetch failed|failed to fetch|network\s*error|network connection|timed?\s*out|timeout|empty response|stream.*interrupted|premature close/i.test(
    rawMessage,
  );
}

export function isQuotaExhaustedError(status: number, rawMessage: string): boolean {
  if (status === 429) return true;
  return /\b429\b|RESOURCE_EXHAUSTED|quota\s*exceeded|rateLimitExceeded/i.test(rawMessage);
}

export function isModelUnavailableError(status: number, rawMessage: string): boolean {
  if (status === 404) return true;
  return /NOT_FOUND|no longer available|not found for API version/i.test(rawMessage);
}

export function computeExponentialBackoffMs(
  retryIndex: number,
  baseDelayMs = SILENT_RETRY_DELAY_MS,
  maxDelayMs = MAX_SILENT_RETRY_DELAY_MS,
): number {
  const safeRetry = Math.max(1, retryIndex);
  const computed = baseDelayMs * Math.pow(2, safeRetry - 1);
  return Math.min(maxDelayMs, Math.round(computed));
}

export function toFriendlyClientErrorMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) return BUSY_FRIENDLY_ERROR_MESSAGE;
  if (
    isOverloadOrRateLimitError(500, trimmed) ||
    isTransientNetworkOrTimeoutError(500, trimmed)
  ) {
    return BUSY_FRIENDLY_ERROR_MESSAGE;
  }
  return trimmed;
}

export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label = 'Request',
): Promise<T> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return promise;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`${label} timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export interface RetryFallbackOptions<TAttempt, TResult> {
  attempts: TAttempt[];
  execute: (attempt: TAttempt, tryIndex: number) => Promise<TResult>;
  maxRetriesPerModel?: number;
  retryDelayMs?: number;
  maxRetryDelayMs?: number;
  exponentialBackoff?: boolean;
  fastFallbackOnQuotaExceeded?: boolean;
  fastFallbackOnTimeout?: boolean;
  signal?: AbortSignal;
  sleepFn?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function runWithSilentRetryAndFallback<TAttempt, TResult>(
  options: RetryFallbackOptions<TAttempt, TResult>,
): Promise<{ result: TResult; attempt: TAttempt; retriesUsed: number }> {
  const {
    attempts,
    execute,
    maxRetriesPerModel = MAX_SILENT_RETRIES_PER_MODEL,
    retryDelayMs = SILENT_RETRY_DELAY_MS,
    maxRetryDelayMs = MAX_SILENT_RETRY_DELAY_MS,
    exponentialBackoff = true,
    fastFallbackOnQuotaExceeded = false,
    fastFallbackOnTimeout = false,
    signal,
    sleepFn = defaultSleep,
  } = options;

  let lastErr: unknown;
  let retriesUsed = 0;

  for (const attempt of attempts) {
    const totalTries = Math.max(1, 1 + maxRetriesPerModel);
    for (let tryIdx = 0; tryIdx < totalTries; tryIdx++) {
      if (signal?.aborted) {
        const abortErr = new Error('Operation aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      if (tryIdx > 0) {
        retriesUsed++;
        const waitMs = exponentialBackoff
          ? computeExponentialBackoffMs(tryIdx, retryDelayMs, maxRetryDelayMs)
          : retryDelayMs;
        await sleepFn(waitMs);
        if (signal?.aborted) {
          const abortErr = new Error('Operation aborted');
          abortErr.name = 'AbortError';
          throw abortErr;
        }
      }

      try {
        const result = await execute(attempt, tryIdx);
        return { result, attempt, retriesUsed };
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError' || signal?.aborted) {
          throw err;
        }
        lastErr = err;
        const { status, rawMessage } = extractErrorStatusAndMessage(err);

        if (fastFallbackOnQuotaExceeded && isQuotaExhaustedError(status, rawMessage)) {
          // Immediately move to backup model / live web fallback on 429 quota limit
          break;
        }
        if (fastFallbackOnTimeout && /timed?\s*out|timeout/i.test(rawMessage)) {
          // Immediately try backup model when a model stalls past timeout
          break;
        }
        if (
          isOverloadOrRateLimitError(status, rawMessage) ||
          isTransientNetworkOrTimeoutError(status, rawMessage)
        ) {
          // Exponentially back off and silently retry up to maxRetriesPerModel, then fall back
          continue;
        }
        if (isModelUnavailableError(status, rawMessage)) {
          // Switch immediately to next backup model
          break;
        }
        throw err;
      }
    }
  }

  throw lastErr ?? new Error(BUSY_FRIENDLY_ERROR_MESSAGE);
}

/**
 * Client-side fetch wrapper with up to 3 silent retries + exponential backoff on
 * transient network drops, 429s, 5xx responses, and request timeouts.
 */
export async function fetchWithAutoRetry(
  url: string,
  init: RequestInit = {},
  options: {
    maxRetries?: number;
    baseDelayMs?: number;
    timeoutMs?: number;
    sleepFn?: (ms: number) => Promise<void>;
  } = {},
): Promise<Response> {
  const {
    maxRetries = MAX_SILENT_RETRIES_PER_MODEL,
    baseDelayMs = 600,
    timeoutMs = 35000,
    sleepFn = defaultSleep,
  } = options;

  let lastErr: unknown;
  const totalTries = Math.max(1, 1 + maxRetries);

  for (let tryIdx = 0; tryIdx < totalTries; tryIdx++) {
    if (init.signal?.aborted) {
      const abortErr = new Error('Request aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }

    if (tryIdx > 0) {
      await sleepFn(computeExponentialBackoffMs(tryIdx, baseDelayMs, MAX_SILENT_RETRY_DELAY_MS));
      if (init.signal?.aborted) {
        const abortErr = new Error('Request aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
    }

    const timeoutController = new AbortController();
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timeoutController.abort(new Error(`Request timed out after ${timeoutMs}ms`));
          }, timeoutMs)
        : undefined;

    const onExternalAbort = () => {
      timeoutController.abort(init.signal?.reason);
    };
    init.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const res = await fetch(url, { ...init, signal: timeoutController.signal });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429)) {
        return res;
      }
      // Retry on 408, 429, or 5xx
      const errBody = (await res.clone().json().catch(() => ({}))) as { error?: string };
      const retryErr = new Error(errBody.error || `Request failed with status ${res.status}.`);
      (retryErr as { status?: number }).status = res.status;
      lastErr = retryErr;
    } catch (err) {
      if (init.signal?.aborted) {
        throw err;
      }
      if (timeoutController.signal.aborted && !init.signal?.aborted) {
        lastErr = new Error(`Request timed out after ${timeoutMs}ms`);
      } else {
        lastErr = err;
      }
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      init.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  throw lastErr ?? new Error(BUSY_FRIENDLY_ERROR_MESSAGE);
}
