import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CLOUDFLARE_EDIT_MODELS,
  CLOUDFLARE_GENERATE_MODELS,
  buildImageStudioDirectorInstruction,
  buildImageStudioModelsPlan,
  buildPromptWithStyle,
  diagnoseCloudflareAuthIssue,
  enhanceImagePromptFaithfully,
  extractCloudflareImageDataUrl,
  isCloudflareAuthError,
  isCloudflareQuotaExhaustedError,
  isValidCloudflareAccountId,
  normalizeDataUrlToBinary,
  normalizeImageStudioAspectRatio,
  parseMultipartFormData,
  resolveImageStudioDimensions,
  sanitizeCloudflareAccountId,
  sanitizeCloudflareToken,
  stripImageCommandPrefix,
} from './imageStudio.ts';

test('resolveImageStudioDimensions maps 1:1, 16:9, and 9:16 to multiples of 16', () => {
  assert.deepEqual(resolveImageStudioDimensions('1:1'), { width: 1024, height: 1024 });
  assert.deepEqual(resolveImageStudioDimensions('16:9'), { width: 1280, height: 720 });
  assert.deepEqual(resolveImageStudioDimensions('9:16'), { width: 720, height: 1280 });
  assert.deepEqual(resolveImageStudioDimensions('unknown'), { width: 1024, height: 1024 });
  assert.equal(normalizeImageStudioAspectRatio('16:9'), '16:9');
  assert.equal(normalizeImageStudioAspectRatio('invalid'), '1:1');
});

test('buildImageStudioModelsPlan selects exact primary and fallback models', () => {
  assert.deepEqual(buildImageStudioModelsPlan(true), CLOUDFLARE_EDIT_MODELS);
  assert.deepEqual(buildImageStudioModelsPlan(false), CLOUDFLARE_GENERATE_MODELS);
  assert.equal(CLOUDFLARE_EDIT_MODELS[0], '@cf/black-forest-labs/flux-2-klein-4b');
  assert.equal(CLOUDFLARE_EDIT_MODELS[1], '@cf/black-forest-labs/flux-2-dev');
  assert.equal(CLOUDFLARE_GENERATE_MODELS[0], '@cf/black-forest-labs/flux-1-schnell');
  assert.equal(CLOUDFLARE_GENERATE_MODELS[1], '@cf/black-forest-labs/flux-2-dev');
});

test('isValidCloudflareAccountId, secret sanitizers, and auth error detection work cleanly', () => {
  assert.equal(isValidCloudflareAccountId('a1b2c3d4e5f6g7h8'), true);
  assert.equal(isValidCloudflareAccountId('../../../etc/passwd'), false);
  assert.equal(isValidCloudflareAccountId('bad id with spaces'), false);
  assert.equal(sanitizeCloudflareAccountId('  "a1b2c3d4e5f6g7h8"  '), 'a1b2c3d4e5f6g7h8');
  assert.equal(sanitizeCloudflareToken('  "Bearer cf_tok_123" '), 'cf_tok_123');
  assert.equal(sanitizeCloudflareToken("  'cf_tok_456'  "), 'cf_tok_456');
  assert.equal(isCloudflareAuthError(401, ''), true);
  assert.equal(isCloudflareAuthError(403, ''), true);
  assert.equal(
    isCloudflareAuthError(400, '{"errors":[{"code":10000,"message":"Authentication error"}]}'),
    true,
  );
  assert.equal(isCloudflareAuthError(500, 'upstream busy'), false);
  assert.ok(
    diagnoseCloudflareAuthIssue('a'.repeat(32), 'a'.repeat(32)).includes('identical'),
  );
  assert.ok(
    diagnoseCloudflareAuthIssue('not-a-hex-token-1234', 'b'.repeat(32)).includes('swapped'),
  );
  assert.ok(
    diagnoseCloudflareAuthIssue('c'.repeat(32), 'd'.repeat(37)).includes('Global API Key'),
  );
  assert.ok(
    diagnoseCloudflareAuthIssue('c'.repeat(32), 'cfut_validLengthTokenExample12345').includes(
      'Workers AI',
    ),
  );
  assert.equal(isCloudflareQuotaExhaustedError(429, ''), true);
  assert.equal(
    isCloudflareQuotaExhaustedError(
      500,
      'AiError: you have used up your daily free allocation of 10,000 neurons',
    ),
    true,
  );
  assert.equal(isCloudflareQuotaExhaustedError(500, 'temporary error'), false);
});

test('normalizeDataUrlToBinary validates image MIME types and rejects unsafe non-images', () => {
  // Valid 1x1 PNG
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const parsed = normalizeDataUrlToBinary(
    `data:image/png;base64,${tinyPngBase64}`,
    'input_image_0',
  );
  assert.ok(parsed);
  assert.equal(parsed.mimeType, 'image/png');
  assert.equal(parsed.filename, 'input_image_0.png');
  assert.ok(parsed.bytes.length > 0);

  // Rejects SVG/HTML script payloads
  assert.equal(
    normalizeDataUrlToBinary('data:image/svg+xml;base64,PHN2Zz48c2NyaXB0Lz48L3N2Zz4='),
    null,
  );
  assert.equal(normalizeDataUrlToBinary('data:text/html;base64,PGgxPmhpPC9oMT4='), null);
});

test('parseMultipartFormData extracts text fields and allowed image binaries cleanly', () => {
  const boundary = '----VortexTestBoundary123';
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  );
  const parts = [
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="prompt"\r\n\r\nMake the sky aurora borealis\r\n`,
    ),
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="enhancePrompt"\r\n\r\ntrue\r\n`,
    ),
    Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="input_image_0"; filename="photo.png"\r\nContent-Type: image/png\r\n\r\n`,
    ),
    pngBytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ];
  const fullBody = Buffer.concat(parts);
  const parsed = parseMultipartFormData(
    fullBody,
    `multipart/form-data; boundary=${boundary}`,
  );

  assert.equal(parsed.fields.prompt, 'Make the sky aurora borealis');
  assert.equal(parsed.fields.enhancePrompt, 'true');
  assert.ok(parsed.files.input_image_0);
  assert.equal(parsed.files.input_image_0.mimeType, 'image/png');
  assert.equal(parsed.files.input_image_0.bytes.length, pngBytes.length);
});

test('extractCloudflareImageDataUrl handles both JSON base64 and raw PNG bytes', () => {
  const tinyPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const jsonBytes = Buffer.from(
    JSON.stringify({ success: true, result: { image: tinyPngBase64 } }),
  );
  assert.equal(
    extractCloudflareImageDataUrl('application/json', jsonBytes),
    `data:image/png;base64,${tinyPngBase64}`,
  );

  const rawPngBytes = new Uint8Array(Buffer.from(tinyPngBase64, 'base64'));
  assert.equal(
    extractCloudflareImageDataUrl('image/png', rawPngBytes),
    `data:image/png;base64,${tinyPngBase64}`,
  );

  assert.equal(
    extractCloudflareImageDataUrl('application/json', Buffer.from('{"success":false}')),
    null,
  );
});

test('buildImageStudioDirectorInstruction and buildPromptWithStyle work cleanly', () => {
  const editInstr = buildImageStudioDirectorInstruction(true, '16:9');
  assert.ok(editInstr.includes('CRITICAL IDENTITY & MODESTY LOCK'));
  assert.ok(editInstr.includes('respectful full clothing'));
  assert.ok(editInstr.includes('16:9'));

  const genInstr = buildImageStudioDirectorInstruction(false, '9:16');
  assert.ok(genInstr.includes('STRICT SUBJECT FIDELITY'));
  assert.ok(genInstr.includes('NEVER add people, human faces, or portraits'));
  assert.ok(genInstr.includes('accurate typography'));
  assert.ok(genInstr.includes('double quotes'));

  assert.equal(
    buildPromptWithStyle('make beautiful img of nature', 'auto'),
    'make beautiful img of nature',
  );
  assert.equal(
    buildPromptWithStyle('A cozy cafe in Tokyo', null),
    'A cozy cafe in Tokyo',
  );
  assert.ok(
    buildPromptWithStyle('A cozy cafe in Tokyo', 'cinematic').includes('anamorphic'),
  );
  assert.equal(
    buildPromptWithStyle('Cinematic shot of rain', 'cinematic'),
    'Cinematic shot of rain',
  );
});

test('stripImageCommandPrefix cleans command prefixes while keeping the exact visual subject', () => {
  assert.equal(stripImageCommandPrefix('create an image of MS Dhoni hitting a six'), 'MS Dhoni hitting a six');
  assert.equal(stripImageCommandPrefix('create a img of dhoni'), 'dhoni');
  assert.equal(stripImageCommandPrefix('generate photo of a snow leopard'), 'a snow leopard');
  assert.equal(stripImageCommandPrefix('make a picture of sunset over Taj Mahal'), 'sunset over Taj Mahal');
  assert.equal(stripImageCommandPrefix('please draw a serene mountain lake'), 'serene mountain lake');
  assert.equal(stripImageCommandPrefix('ek futuristic neon city ka photo banao'), 'futuristic neon city');
  assert.equal(stripImageCommandPrefix('mountain lake at sunrise'), 'mountain lake at sunrise');
});

test('enhanceImagePromptFaithfully enriches short prompts without overriding subject or adding people', () => {
  const natureEnhanced = enhanceImagePromptFaithfully('quiet mountain lake', false, '16:9');
  assert.ok(natureEnhanced.startsWith('quiet mountain lake'));
  assert.ok(natureEnhanced.includes('16:9'));
  assert.ok(!/\b(?:person|portrait|face|human|man|woman)\b/i.test(natureEnhanced));

  const logoEnhanced = enhanceImagePromptFaithfully('minimalist blue neon logo', false, '1:1');
  assert.ok(logoEnhanced.startsWith('minimalist blue neon logo'));
  assert.ok(!logoEnhanced.includes('35mm lens'));

  const editEnhanced = enhanceImagePromptFaithfully('change background to snowy Alps', true, '1:1');
  assert.ok(editEnhanced.includes('Preserve the exact person'));
  assert.ok(editEnhanced.includes('respectful full clothing'));
  assert.ok(editEnhanced.includes('change background to snowy Alps'));
});
