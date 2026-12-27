import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVE_MAX_AUTO_RETRIES,
  computeLiveReconnectDelayMs,
  formatLiveDisconnectMessage,
  isSocketReadyForMedia,
  shouldAutoReconnectLive,
} from './liveReconnect.ts';

test('computeLiveReconnectDelayMs uses exponential backoff capped at maxMs', () => {
  assert.equal(computeLiveReconnectDelayMs(0), 800);
  assert.equal(computeLiveReconnectDelayMs(1), 1600);
  assert.equal(computeLiveReconnectDelayMs(2), 3200);
  assert.equal(computeLiveReconnectDelayMs(5), 4000);
});

test('shouldAutoReconnectLive allows up to 3 silent retries and stops on cancel/user end/clean close', () => {
  assert.equal(LIVE_MAX_AUTO_RETRIES, 3);
  assert.equal(shouldAutoReconnectLive({ cancelled: false, userEnded: false, retryCount: 0, closeCode: 1006 }), true);
  assert.equal(shouldAutoReconnectLive({ cancelled: false, userEnded: false, retryCount: 2, closeCode: 1011 }), true);
  assert.equal(shouldAutoReconnectLive({ cancelled: false, userEnded: false, retryCount: 3, closeCode: 1006 }), false);
  assert.equal(shouldAutoReconnectLive({ cancelled: true, userEnded: false, retryCount: 0, closeCode: 1006 }), false);
  assert.equal(shouldAutoReconnectLive({ cancelled: false, userEnded: true, retryCount: 0, closeCode: 1006 }), false);
  assert.equal(shouldAutoReconnectLive({ cancelled: false, userEnded: false, retryCount: 0, closeCode: 1000 }), false);
});

test('isSocketReadyForMedia only allows sending when socket is OPEN and not backpressured', () => {
  assert.equal(isSocketReadyForMedia(null), false);
  assert.equal(isSocketReadyForMedia({ readyState: 0, bufferedAmount: 0 }), false);
  assert.equal(isSocketReadyForMedia({ readyState: 2, bufferedAmount: 0 }), false);
  assert.equal(isSocketReadyForMedia({ readyState: 3, bufferedAmount: 0 }), false);
  assert.equal(isSocketReadyForMedia({ readyState: 1, bufferedAmount: 1024 }), true);
  assert.equal(isSocketReadyForMedia({ readyState: 1, bufferedAmount: 1024 * 1024 }), false);
});

test('formatLiveDisconnectMessage avoids showing Network is momentarily busy', () => {
  const msg = formatLiveDisconnectMessage('Network is momentarily busy. Please try again.');
  assert.equal(/momentarily busy/i.test(msg), false);
  assert.match(msg, /Reconnect/i);
  assert.match(formatLiveDisconnectMessage('429 quota exceeded'), /capacity/i);
});
