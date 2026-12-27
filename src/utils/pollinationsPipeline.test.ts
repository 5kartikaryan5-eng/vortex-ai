import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FALLBACK_POLLINATIONS_MODEL,
  PRIMARY_POLLINATIONS_MODEL,
  PROMPT_DIRECTOR_SYSTEM_INSTRUCTION,
  buildFluxRealismUrl,
  buildGptImageUrl,
  enhanceImagePromptViaDirector,
  isGptImagePollinationsUrl,
  isPollinationsImageUrl,
  resolveSafeSeed,
  sanitizeEnhancedPrompt,
} from './pollinationsPipeline.ts';

test('PROMPT_DIRECTOR_SYSTEM_INSTRUCTION contains photorealistic 35mm DALL-E/GPT-Image rules', () => {
  assert.match(PROMPT_DIRECTOR_SYSTEM_INSTRUCTION, /under 60 words/i);
  assert.match(PROMPT_DIRECTOR_SYSTEM_INSTRUCTION, /35mm camera/i);
  assert.match(PROMPT_DIRECTOR_SYSTEM_INSTRUCTION, /Output ONLY the enhanced prompt text/i);
});

test('resolveSafeSeed clamps large Date.now() timestamps into positive 32-bit integers', () => {
  const bigTs = 1797867817123;
  const safe = resolveSafeSeed(bigTs);
  assert.equal(safe > 0 && safe < 2147483647, true);
  assert.equal(resolveSafeSeed(42), 42);
  assert.equal(resolveSafeSeed(0), 424242);
});

test('sanitizeEnhancedPrompt strips quotes, limits to 60 words, and falls back safely', () => {
  assert.equal(sanitizeEnhancedPrompt('"A sunlit cricket stadium at dusk"', 'dhoni'), 'A sunlit cricket stadium at dusk');
  assert.equal(sanitizeEnhancedPrompt('   ', 'original prompt'), 'original prompt');
  const eightyWords = Array.from({ length: 80 }, (_, i) => `word${i}`).join(' ');
  const trimmed = sanitizeEnhancedPrompt(eightyWords, 'fallback');
  assert.equal(trimmed.split(' ').length, 60);
});

test('buildGptImageUrl and buildFluxRealismUrl produce valid encoded Pollinations URLs', () => {
  const gptUrl = buildGptImageUrl('MS Dhoni entering stadium', 1797867817123, '1:1');
  const fluxUrl = buildFluxRealismUrl('MS Dhoni entering stadium', 1797867817124, '1:1');

  assert.equal(isPollinationsImageUrl(gptUrl), true);
  assert.equal(isPollinationsImageUrl(fluxUrl), true);
  assert.equal(isGptImagePollinationsUrl(gptUrl), true);
  assert.equal(isGptImagePollinationsUrl(fluxUrl), false);

  assert.match(gptUrl, new RegExp(`model=${PRIMARY_POLLINATIONS_MODEL}`));
  assert.match(gptUrl, /width=1024&height=1024/);
  assert.match(gptUrl, /nologo=true/);

  assert.match(fluxUrl, new RegExp(`model=${FALLBACK_POLLINATIONS_MODEL}`));
  assert.match(fluxUrl, /width=1024&height=1024/);
  assert.match(fluxUrl, /nologo=true/);
});

test('enhanceImagePromptViaDirector returns enhanced prompt on 200 and falls back to raw prompt on 429 or network error', async () => {
  const okRes = await enhanceImagePromptViaDirector('dhoni entering stadium', {
    fetchImpl: (async () =>
      new Response(
        JSON.stringify({
          enhancedPrompt: 'MS Dhoni walking into a packed stadium under golden floodlights, 35mm cinematic portrait',
          enhanced: true,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )) as typeof fetch,
  });
  assert.equal(okRes.enhanced, true);
  assert.match(okRes.enhancedPrompt, /MS Dhoni walking/);

  const limitedRes = await enhanceImagePromptViaDirector('dhoni entering stadium', {
    fetchImpl: (async () =>
      new Response(JSON.stringify({ error: 'Rate limit' }), { status: 429 })) as typeof fetch,
  });
  assert.equal(limitedRes.enhanced, false);
  assert.equal(limitedRes.enhancedPrompt, 'dhoni entering stadium');

  const netErrRes = await enhanceImagePromptViaDirector('dhoni entering stadium', {
    fetchImpl: (async () => {
      throw new Error('Network down');
    }) as typeof fetch,
  });
  assert.equal(netErrRes.enhanced, false);
  assert.equal(netErrRes.enhancedPrompt, 'dhoni entering stadium');
});

test('enhanceImagePromptViaDirector rethrows AbortError when caller aborts', async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    enhanceImagePromptViaDirector('sunset', {
      signal: controller.signal,
      fetchImpl: (async () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        throw err;
      }) as typeof fetch,
    }),
    (err: Error) => err.name === 'AbortError',
  );
});
