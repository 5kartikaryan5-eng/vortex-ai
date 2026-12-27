import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AD_ACTIVE_MODE_INTERVAL_MS,
  AD_PAUSE_UNTIL_ISO,
  AD_PAUSE_UNTIL_MS,
  AD_REFRESH_COOLDOWN_MS,
  AD_REFRESH_WORD_THRESHOLD,
  SLIM_STRIP_AD_HEIGHT_PX,
  SLIM_STRIP_AD_KEY,
  SLIM_STRIP_AD_SCRIPT_SRC,
  SLIM_STRIP_AD_WIDTH_PX,
  computeAdRefreshCycle,
  computeBannerScale,
  computeMsUntilAdsResume,
  computeNextActiveModeDelayMs,
  countConversationWords,
  countWords,
  createSlimStripAtOptions,
  evaluateSlimStripRefresh,
  isAdsTemporarilyPaused,
  shouldRunActiveModeAdTimer,
  type AdMessageCandidate,
} from './adSlots.ts';

function makeWords(count: number): string {
  return Array.from({ length: count }, (_, i) => `word${i + 1}`).join(' ');
}

test('slim strip constants and createSlimStripAtOptions match the 320x50 banner config', () => {
  assert.equal(AD_REFRESH_WORD_THRESHOLD, 50);
  assert.equal(AD_REFRESH_COOLDOWN_MS, 25_000);
  assert.equal(AD_ACTIVE_MODE_INTERVAL_MS, 30_000);
  assert.equal(SLIM_STRIP_AD_KEY, '40b28b9b525557466eb2545277742ac3');
  assert.equal(SLIM_STRIP_AD_SCRIPT_SRC, 'https://bauval.org/22/40b28b9b525557466eb2545277742ac3');

  assert.deepEqual(createSlimStripAtOptions(), {
    key: '40b28b9b525557466eb2545277742ac3',
    format: 'iframe',
    height: SLIM_STRIP_AD_HEIGHT_PX,
    width: SLIM_STRIP_AD_WIDTH_PX,
    params: {},
  });
});

test('computeBannerScale scales proportionally on narrow widths and caps at 1', () => {
  assert.equal(computeBannerScale(896, 64), 1);
  assert.equal(computeBannerScale(320, 50), 1);
  assert.equal(computeBannerScale(241, 84), 0.7531);
  assert.equal(computeBannerScale(0, 50), 1);
});

test('countWords counts whitespace-separated words accurately', () => {
  assert.equal(countWords(''), 0);
  assert.equal(countWords('   \n\t  '), 0);
  assert.equal(countWords(undefined), 0);
  assert.equal(countWords('hello   world\nfrom  vortex'), 4);
});

test('countConversationWords ignores error messages and computeAdRefreshCycle advances every 50 words', () => {
  const messages: AdMessageCandidate[] = [
    { id: 'u-1', role: 'user', content: makeWords(20) },
    { id: 'a-err', role: 'assistant', isError: true, content: makeWords(200) },
    { id: 'a-1', role: 'assistant', content: makeWords(29) },
  ];
  assert.equal(countConversationWords(messages), 49);
  assert.equal(computeAdRefreshCycle(countConversationWords(messages)), 0);

  messages.push({ id: 'u-2', role: 'user', content: 'go' }); // 50
  assert.equal(countConversationWords(messages), 50);
  assert.equal(computeAdRefreshCycle(countConversationWords(messages)), 1);

  assert.equal(computeAdRefreshCycle(99), 1);
  assert.equal(computeAdRefreshCycle(100), 2);
  assert.equal(computeAdRefreshCycle(150), 3);
  assert.equal(computeAdRefreshCycle(200), 4);
  assert.equal(computeAdRefreshCycle(-5), 0);
});

test('evaluateSlimStripRefresh enforces both 50-word milestones and 25-second cooldown', () => {
  // Below 50 words -> never refresh even if cooldown elapsed.
  assert.deepEqual(
    evaluateSlimStripRefresh({
      totalWords: 49,
      lastCycle: 0,
      lastRefreshAtMs: 0,
      nowMs: 60_000,
    }),
    { shouldRefresh: false, targetCycle: 0, remainingCooldownMs: 0 },
  );

  // Crossed 50 words, but only 10s elapsed -> block and report 15s remaining.
  assert.deepEqual(
    evaluateSlimStripRefresh({
      totalWords: 55,
      lastCycle: 0,
      lastRefreshAtMs: 1_000,
      nowMs: 11_000,
    }),
    { shouldRefresh: false, targetCycle: 1, remainingCooldownMs: 15_000 },
  );

  // Crossed 50 words and exactly 25s elapsed -> allow refresh.
  assert.deepEqual(
    evaluateSlimStripRefresh({
      totalWords: 55,
      lastCycle: 0,
      lastRefreshAtMs: 1_000,
      nowMs: 26_000,
    }),
    { shouldRefresh: true, targetCycle: 1, remainingCooldownMs: 0 },
  );

  // Staying inside the same 50-99 word bucket -> do not refresh again.
  assert.deepEqual(
    evaluateSlimStripRefresh({
      totalWords: 99,
      lastCycle: 1,
      lastRefreshAtMs: 26_000,
      nowMs: 120_000,
    }),
    { shouldRefresh: false, targetCycle: 1, remainingCooldownMs: 0 },
  );

  // Crossing 100 words after 25s+ -> refresh cycle 2.
  assert.deepEqual(
    evaluateSlimStripRefresh({
      totalWords: 100,
      lastCycle: 1,
      lastRefreshAtMs: 26_000,
      nowMs: 55_000,
    }),
    { shouldRefresh: true, targetCycle: 2, remainingCooldownMs: 0 },
  );

  // Single large reply jumping from 0 to 160 words respects cooldown, then refreshes once to cycle 3.
  assert.deepEqual(
    evaluateSlimStripRefresh({
      totalWords: 160,
      lastCycle: 0,
      lastRefreshAtMs: 10_000,
      nowMs: 20_500,
    }),
    { shouldRefresh: false, targetCycle: 3, remainingCooldownMs: 14_500 },
  );
  assert.deepEqual(
    evaluateSlimStripRefresh({
      totalWords: 160,
      lastCycle: 0,
      lastRefreshAtMs: 10_000,
      nowMs: 36_000,
    }),
    { shouldRefresh: true, targetCycle: 3, remainingCooldownMs: 0 },
  );
});

test('shouldRunActiveModeAdTimer and computeNextActiveModeDelayMs handle Live, 3D Space, Study Hub, and visibility', () => {
  assert.equal(
    shouldRunActiveModeAdTimer({
      liveModalOpen: true,
      isSpaceActive: false,
      workspaceView: 'chat',
      pageVisible: true,
    }),
    true,
  );
  assert.equal(
    shouldRunActiveModeAdTimer({
      liveModalOpen: false,
      isSpaceActive: true,
      workspaceView: 'chat',
      pageVisible: true,
    }),
    true,
  );
  assert.equal(
    shouldRunActiveModeAdTimer({
      liveModalOpen: false,
      isSpaceActive: false,
      workspaceView: 'study',
      pageVisible: true,
    }),
    true,
  );
  assert.equal(
    shouldRunActiveModeAdTimer({
      liveModalOpen: false,
      isSpaceActive: false,
      workspaceView: 'chat',
      pageVisible: true,
    }),
    false,
  );
  assert.equal(
    shouldRunActiveModeAdTimer({
      liveModalOpen: true,
      isSpaceActive: true,
      workspaceView: 'study',
      pageVisible: false,
    }),
    false,
  );

  assert.equal(computeNextActiveModeDelayMs(10_000, 10_000), 30_000);
  assert.equal(computeNextActiveModeDelayMs(10_000, 22_000), 18_000);
  assert.equal(computeNextActiveModeDelayMs(10_000, 45_000), 0);
});

test('isAdsTemporarilyPaused suppresses ads for exactly 1 hour and resets automatically afterward', () => {
  assert.equal(AD_PAUSE_UNTIL_ISO, '2026-12-26T09:59:21.000Z');
  assert.equal(AD_PAUSE_UNTIL_MS, Date.parse('2026-12-26T09:59:21.000Z'));

  const startMs = Date.parse('2026-12-26T08:59:21.000Z');
  assert.equal(AD_PAUSE_UNTIL_MS - startMs, 1 * 60 * 60 * 1000);
  assert.equal(isAdsTemporarilyPaused(startMs), true);
  assert.equal(isAdsTemporarilyPaused(AD_PAUSE_UNTIL_MS - 1), true);
  assert.equal(isAdsTemporarilyPaused(AD_PAUSE_UNTIL_MS), false);
  assert.equal(isAdsTemporarilyPaused(AD_PAUSE_UNTIL_MS + 10_000), false);

  assert.equal(computeMsUntilAdsResume(startMs), 1 * 60 * 60 * 1000);
  assert.equal(computeMsUntilAdsResume(AD_PAUSE_UNTIL_MS - 5000), 5000);
  assert.equal(computeMsUntilAdsResume(AD_PAUSE_UNTIL_MS), 0);
  assert.equal(computeMsUntilAdsResume(AD_PAUSE_UNTIL_MS + 60_000), 0);
});
