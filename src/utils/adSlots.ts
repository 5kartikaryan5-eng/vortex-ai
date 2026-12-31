/**
 * Pure helpers and constants for Vortex's single slim 320x50 top banner ad.
 * Strictly zero inline chat ads, popups, overlays, popunders, or redirects.
 */

export const AD_REFRESH_WORD_THRESHOLD = 50;
export const AD_REFRESH_COOLDOWN_MS = 25_000;
export const AD_ACTIVE_MODE_INTERVAL_MS = 30_000;

/** Temporary 1-hour ad-free window end (2026-12-26 00:59:21 -08:00 + 1h = 2026-12-26 09:59:21 UTC). */
export const AD_PAUSE_UNTIL_ISO = '2026-12-26T09:59:21.000Z';
export const AD_PAUSE_UNTIL_MS = Date.parse(AD_PAUSE_UNTIL_ISO);

/**
 * Returns true while inside the temporary 1-hour ad-free window.
 * Automatically returns false after AD_PAUSE_UNTIL_ISO so all ads resume identically.
 */
export function isAdsTemporarilyPaused(nowMs = Date.now(), pauseUntilMs = AD_PAUSE_UNTIL_MS): boolean {
  if (!Number.isFinite(nowMs) || !Number.isFinite(pauseUntilMs)) return false;
  return nowMs < pauseUntilMs;
}

/**
 * Returns milliseconds remaining until ads automatically resume (0 once expired).
 */
export function computeMsUntilAdsResume(nowMs = Date.now(), pauseUntilMs = AD_PAUSE_UNTIL_MS): number {
  if (!Number.isFinite(nowMs) || !Number.isFinite(pauseUntilMs)) return 0;
  return Math.max(0, pauseUntilMs - nowMs);
}

export const SLIM_STRIP_AD_KEY = '40b28b9b525557466eb2545277742ac3';
export const SLIM_STRIP_AD_WIDTH_PX = 320;
export const SLIM_STRIP_AD_HEIGHT_PX = 50;
export const SLIM_STRIP_AD_SCRIPT_SRC = 'https://bauval.org/22/40b28b9b525557466eb2545277742ac3';

export interface AdsterraAtOptions {
  key: string;
  format: 'iframe';
  height: number;
  width: number;
  params: Record<string, never>;
}

export interface AdMessageCandidate {
  id: string;
  role: string;
  content?: string;
  isError?: boolean;
}

export interface SlimStripRefreshInput {
  totalWords: number;
  lastCycle: number;
  lastRefreshAtMs: number;
  nowMs: number;
  wordThreshold?: number;
  cooldownMs?: number;
}

export interface SlimStripRefreshResult {
  shouldRefresh: boolean;
  targetCycle: number;
  remainingCooldownMs: number;
}

/**
 * Counts whitespace-delimited words in a message body.
 */
export function countWords(text?: string | null): number {
  if (typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Sums words across all user messages and non-error AI replies in a session.
 */
export function countConversationWords(messages: readonly AdMessageCandidate[]): number {
  if (!Array.isArray(messages) || messages.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < messages.length; i += 1) {
    const item = messages[i];
    if (!item || item.isError) continue;
    total += countWords(item.content);
  }
  return total;
}

/**
 * Returns the refresh cycle index for the single slim top banner ad
 * (0 for 0–49 words, 1 for 50–99, 2 for 100–149, 3 for 150–199, ...).
 */
export function computeAdRefreshCycle(
  totalWords: number,
  wordThreshold = AD_REFRESH_WORD_THRESHOLD,
): number {
  if (!Number.isFinite(totalWords) || totalWords <= 0) return 0;
  const safeThreshold = Math.max(1, Math.floor(wordThreshold));
  return Math.floor(totalWords / safeThreshold);
}

/**
 * Evaluates whether the single top slim banner should silently refresh now:
 * requires crossing a new 50-word milestone (50, 100, 150, 200, ...) AND
 * at least 25 seconds having elapsed since the previous ad load.
 */
export function evaluateSlimStripRefresh({
  totalWords,
  lastCycle,
  lastRefreshAtMs,
  nowMs,
  wordThreshold = AD_REFRESH_WORD_THRESHOLD,
  cooldownMs = AD_REFRESH_COOLDOWN_MS,
}: SlimStripRefreshInput): SlimStripRefreshResult {
  const safeLastCycle = Number.isFinite(lastCycle) && lastCycle > 0 ? Math.floor(lastCycle) : 0;
  const targetCycle = computeAdRefreshCycle(totalWords, wordThreshold);

  if (targetCycle <= safeLastCycle) {
    return {
      shouldRefresh: false,
      targetCycle: safeLastCycle,
      remainingCooldownMs: 0,
    };
  }

  const safeCooldown = Number.isFinite(cooldownMs) && cooldownMs > 0 ? cooldownMs : 0;
  const elapsed =
    Number.isFinite(nowMs) && Number.isFinite(lastRefreshAtMs)
      ? Math.max(0, nowMs - lastRefreshAtMs)
      : safeCooldown;

  if (elapsed < safeCooldown) {
    return {
      shouldRefresh: false,
      targetCycle,
      remainingCooldownMs: Math.ceil(safeCooldown - elapsed),
    };
  }

  return {
    shouldRefresh: true,
    targetCycle,
    remainingCooldownMs: 0,
  };
}

/**
 * Returns the exact Adsterra configuration object required for the 320x50
 * slim top strip banner script.
 */
export function createSlimStripAtOptions(): AdsterraAtOptions {
  return {
    key: SLIM_STRIP_AD_KEY,
    format: 'iframe',
    height: SLIM_STRIP_AD_HEIGHT_PX,
    width: SLIM_STRIP_AD_WIDTH_PX,
    params: {},
  };
}

/**
 * Computes a proportional scale factor (never exceeding 1) so the fixed 320x50
 * banner fits cleanly inside narrower viewports with zero clipping or overflow.
 */
export function computeBannerScale(
  containerWidth: number,
  containerHeight: number,
  bannerWidth = SLIM_STRIP_AD_WIDTH_PX,
  bannerHeight = SLIM_STRIP_AD_HEIGHT_PX,
): number {
  if (
    !Number.isFinite(containerWidth) ||
    !Number.isFinite(containerHeight) ||
    containerWidth <= 0 ||
    containerHeight <= 0 ||
    bannerWidth <= 0 ||
    bannerHeight <= 0
  ) {
    return 1;
  }
  const scale = Math.min(1, containerWidth / bannerWidth, containerHeight / bannerHeight);
  return Math.max(0.1, Number(scale.toFixed(4)));
}

export interface ActiveModeTimerInput {
  liveModalOpen: boolean;
  isSpaceActive: boolean;
  workspaceView: string;
  pageVisible: boolean;
}

/**
 * Returns true when the global top strip should silently refresh on the
 * 30-second active-mode interval (Live Conversation, 3D Space, or Study Hub)
 * while the page is visible.
 */
export function shouldRunActiveModeAdTimer({
  liveModalOpen,
  isSpaceActive,
  workspaceView,
  pageVisible,
}: ActiveModeTimerInput): boolean {
  if (!pageVisible) return false;
  return Boolean(
    liveModalOpen || isSpaceActive || workspaceView === 'study' || workspaceView === 'code',
  );
}

/**
 * Computes milliseconds remaining until the next 30-second active-mode refresh,
 * accounting for the most recent ad load timestamp so refreshes never stack.
 */
export function computeNextActiveModeDelayMs(
  lastRefreshAtMs: number,
  nowMs: number,
  intervalMs = AD_ACTIVE_MODE_INTERVAL_MS,
): number {
  const safeInterval = Number.isFinite(intervalMs) && intervalMs > 0 ? intervalMs : AD_ACTIVE_MODE_INTERVAL_MS;
  if (!Number.isFinite(lastRefreshAtMs) || !Number.isFinite(nowMs)) {
    return safeInterval;
  }
  const elapsed = Math.max(0, nowMs - lastRefreshAtMs);
  return Math.max(0, safeInterval - elapsed);
}
