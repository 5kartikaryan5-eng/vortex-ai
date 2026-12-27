import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSY_FRIENDLY_ERROR_MESSAGE,
  MAX_CONTEXT_MESSAGES,
  MAX_SILENT_RETRIES_PER_MODEL,
  SILENT_RETRY_DELAY_MS,
  computeExponentialBackoffMs,
  runWithSilentRetryAndFallback,
  toFriendlyClientErrorMessage,
  trimChatContext,
  withTimeout,
} from './resilience';

test('trimChatContext preserves long histories up to MAX_CONTEXT_MESSAGES and starts on a user turn when trimming', () => {
  assert.equal(MAX_CONTEXT_MESSAGES, 200);

  const history16 = Array.from({ length: 16 }, (_, idx) => ({
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content: `msg-${idx}`,
    isError: false,
  }));
  const kept16 = trimChatContext(history16);
  assert.equal(kept16.length, 16);
  assert.equal(kept16[0].content, 'msg-0');
  assert.equal(kept16[15].content, 'msg-15');

  const hugeHistory = Array.from({ length: MAX_CONTEXT_MESSAGES + 10 }, (_, idx) => ({
    role: idx % 2 === 0 ? 'user' : 'assistant',
    content: `msg-${idx}`,
    isError: false,
  }));
  const trimmedHuge = trimChatContext(hugeHistory);
  assert.equal(trimmedHuge.length, MAX_CONTEXT_MESSAGES);
  assert.equal(trimmedHuge[0].role, 'user');
  assert.equal(trimmedHuge[0].content, 'msg-10');
  assert.equal(trimmedHuge[MAX_CONTEXT_MESSAGES - 1].content, `msg-${MAX_CONTEXT_MESSAGES + 9}`);

  const oddHistory = hugeHistory.slice(0, MAX_CONTEXT_MESSAGES + 9);
  const trimmedOdd = trimChatContext(oddHistory);
  assert.equal(trimmedOdd.length <= MAX_CONTEXT_MESSAGES, true);
  assert.equal(trimmedOdd[0].role, 'user');
  assert.equal(trimmedOdd[trimmedOdd.length - 1].content, `msg-${MAX_CONTEXT_MESSAGES + 8}`);

  const withErrors = [
    { role: 'user', content: 'q1', isError: false },
    { role: 'assistant', content: 'err', isError: true },
    { role: 'user', content: 'q2', isError: false },
  ];
  assert.deepEqual(
    trimChatContext(withErrors).map((m) => m.content),
    ['q1', 'q2'],
  );
});

test('runWithSilentRetryAndFallback retries 503/429 up to 3 times with exponential backoff then switches to backup model', async () => {
  const waits: number[] = [];
  const callLog: string[] = [];

  assert.equal(MAX_SILENT_RETRIES_PER_MODEL, 3);
  assert.equal(computeExponentialBackoffMs(1, 750), 750);
  assert.equal(computeExponentialBackoffMs(2, 750), 1500);
  assert.equal(computeExponentialBackoffMs(3, 750), 3000);

  const outcome = await runWithSilentRetryAndFallback({
    attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
    retryDelayMs: SILENT_RETRY_DELAY_MS,
    sleepFn: async (ms) => {
      waits.push(ms);
    },
    execute: async (model, tryIdx) => {
      callLog.push(`${model}:${tryIdx}`);
      if (model === 'gemini-3.5-flash-lite') {
        const err = new Error('503 UNAVAILABLE');
        (err as { status?: number }).status = 503;
        throw err;
      }
      if (model === 'gemini-4-hydrogen' && tryIdx === 0) {
        const err = new Error('429 RESOURCE_EXHAUSTED');
        (err as { status?: number }).status = 429;
        throw err;
      }
      return 'backup-ok';
    },
  });

  assert.equal(outcome.result, 'backup-ok');
  assert.equal(outcome.attempt, 'gemini-4-hydrogen');
  // Primary failed 4 tries (initial + 3 exponential retries = 3 waits), backup succeeded on retry 1 (1 wait)
  assert.deepEqual(callLog, [
    'gemini-3.5-flash-lite:0',
    'gemini-3.5-flash-lite:1',
    'gemini-3.5-flash-lite:2',
    'gemini-3.5-flash-lite:3',
    'gemini-4-hydrogen:0',
    'gemini-4-hydrogen:1',
  ]);
  assert.deepEqual(waits, [750, 1500, 3000, 750]);
});

test('runWithSilentRetryAndFallback retries transient network drops and timeouts seamlessly', async () => {
  const waits: number[] = [];
  let calls = 0;

  const outcome = await runWithSilentRetryAndFallback({
    attempts: ['gemini-3.5-flash-lite'],
    retryDelayMs: 500,
    sleepFn: async (ms) => {
      waits.push(ms);
    },
    execute: async () => {
      calls++;
      if (calls === 1) throw new Error('fetch failed: ECONNRESET');
      if (calls === 2) throw new Error('Request timed out after 15000ms');
      return 'recovered';
    },
  });

  assert.equal(outcome.result, 'recovered');
  assert.equal(calls, 3);
  assert.deepEqual(waits, [500, 1000]);
  assert.equal(toFriendlyClientErrorMessage('fetch failed: ECONNRESET'), BUSY_FRIENDLY_ERROR_MESSAGE);
});

test('runWithSilentRetryAndFallback rejects only after all retries and backup models fail', async () => {
  const callLog: string[] = [];

  await assert.rejects(
    runWithSilentRetryAndFallback({
      attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
      sleepFn: async () => {},
      execute: async (model, tryIdx) => {
        callLog.push(`${model}:${tryIdx}`);
        const err = new Error('503 overloaded');
        (err as { status?: number }).status = 503;
        throw err;
      },
    }),
    /503 overloaded/,
  );

  // Primary (4 tries) + Backup (4 tries) = 8 total tries
  assert.equal(callLog.length, 8);
  assert.equal(
    toFriendlyClientErrorMessage('Gemini is experiencing temporary high demand.'),
    BUSY_FRIENDLY_ERROR_MESSAGE,
  );
  assert.equal(
    toFriendlyClientErrorMessage('429 RESOURCE_EXHAUSTED'),
    BUSY_FRIENDLY_ERROR_MESSAGE,
  );
});

test('runWithSilentRetryAndFallback fast-tracks 429 quota exhaustion when fastFallbackOnQuotaExceeded is true', async () => {
  const waits: number[] = [];
  const callLog: string[] = [];

  const outcome = await runWithSilentRetryAndFallback({
    attempts: ['primary-search', 'backup-search'],
    fastFallbackOnQuotaExceeded: true,
    sleepFn: async (ms) => {
      waits.push(ms);
    },
    execute: async (attempt, tryIdx) => {
      callLog.push(`${attempt}:${tryIdx}`);
      if (attempt === 'primary-search') {
        const err = new Error('429 RESOURCE_EXHAUSTED quota exceeded');
        (err as { status?: number }).status = 429;
        throw err;
      }
      return 'backup-succeeded';
    },
  });

  assert.equal(outcome.result, 'backup-succeeded');
  assert.deepEqual(callLog, ['primary-search:0', 'backup-search:0']);
  assert.equal(waits.length, 0);
});

test('withTimeout resolves fast promises and rejects slow promises with descriptive timeout error', async () => {
  const fast = await withTimeout(Promise.resolve('done'), 500, 'FastOp');
  assert.equal(fast, 'done');

  await assert.rejects(
    withTimeout(new Promise(() => {}), 25, 'SlowOp'),
    /SlowOp timed out after 25ms/,
  );
});
