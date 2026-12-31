import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSandboxedCinemaSrcDoc,
  inferCinemaAudioMood,
  parseCinemaGenerationPayload,
  sanitizeCinemaCode,
  stripThirdPartyBrands,
} from './cinemaCanvas';

const VALID_SAMPLE_CODE = `
var stars = [];
function setup(W, H, rand) {
  stars = [];
  for (var i = 0; i < 40; i++) {
    stars.push({ x: rand() * W, y: rand() * H, r: 1 + rand() * 2 });
  }
}
function draw(ctx, W, H, t, dt) {
  ctx.fillStyle = '#050814';
  ctx.fillRect(0, 0, W, H);
  for (var i = 0; i < stars.length; i++) {
    var s = stars[i];
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
`;

test('sanitizeCinemaCode accepts clean 60fps canvas animation routines', () => {
  const res = sanitizeCinemaCode(VALID_SAMPLE_CODE);
  assert.equal(res.valid, true);
  assert.match(res.code, /function draw\(/);
});

test('sanitizeCinemaCode extracts script from fenced blocks and rejects unsafe patterns', () => {
  const fenced = '```javascript\n' + VALID_SAMPLE_CODE + '\n```';
  assert.equal(sanitizeCinemaCode(fenced).valid, true);

  assert.equal(
    sanitizeCinemaCode(VALID_SAMPLE_CODE + '\nfetch("https://example.com");').valid,
    false,
  );
  assert.equal(
    sanitizeCinemaCode(VALID_SAMPLE_CODE + '\nlocalStorage.getItem("k");').valid,
    false,
  );
  assert.equal(
    sanitizeCinemaCode(VALID_SAMPLE_CODE + '\ndocument.cookie = "a=b";').valid,
    false,
  );
  assert.equal(
    sanitizeCinemaCode(VALID_SAMPLE_CODE + '\nwindow.parent.postMessage("x","*");').valid,
    false,
  );
  assert.equal(
    sanitizeCinemaCode(VALID_SAMPLE_CODE + '\nwhile(true) {}').valid,
    false,
  );
  assert.equal(
    sanitizeCinemaCode('function setup() { var x = 1; var y = 2; var z = x + y; }').valid,
    false,
  );
});

test('parseCinemaGenerationPayload parses JSON payload and strips third-party branding', () => {
  const raw = JSON.stringify({
    title: 'Gemini Neon Tokyo Rain',
    mood: 'Veo Cyber Storm',
    audioMood: 'cyber',
    enhancedPrompt: 'Rendered with Gemini and OpenAI Sora lighting.',
    code: VALID_SAMPLE_CODE,
  });

  const parsed = parseCinemaGenerationPayload(raw, 'neon cyberpunk city in rain');
  assert.ok(parsed);
  assert.equal(parsed.audioMood, 'cyber');
  assert.doesNotMatch(parsed.title, /gemini|veo|openai|sora/i);
  assert.doesNotMatch(parsed.mood, /gemini|veo|openai|sora/i);
  assert.doesNotMatch(parsed.enhancedPrompt, /gemini|veo|openai|sora/i);
  assert.equal(stripThirdPartyBrands('Made with Flux & Cloudflare'), 'Made with Vortex & Vortex');
});

test('inferCinemaAudioMood maps common prompts accurately', () => {
  assert.equal(inferCinemaAudioMood('neon cyberpunk city in rain'), 'cyber');
  assert.equal(inferCinemaAudioMood('3D animation of solar system'), 'cosmos');
  assert.equal(inferCinemaAudioMood('animate a glowing dragon'), 'fire');
  assert.equal(inferCinemaAudioMood('deep ocean waves'), 'ocean');
  assert.equal(inferCinemaAudioMood('forest sunrise'), 'nature');
  assert.equal(inferCinemaAudioMood('world cup trophy celebration'), 'epic');
});

test('buildSandboxedCinemaSrcDoc includes strict CSP, error relay, and runtime controls', () => {
  const doc = buildSandboxedCinemaSrcDoc({
    code: VALID_SAMPLE_CODE,
    title: 'Cyber Rain City',
    mood: 'Neon Rain Noir',
    audioMood: 'cyber',
    aspectRatio: '16:9',
    seed: 12345,
  });

  assert.match(doc, /Content-Security-Policy/);
  assert.match(doc, /connect-src 'none'/);
  assert.match(doc, /VORTEX_CINEMA_ERROR/);
  assert.match(doc, /VORTEX_CINEMA_READY/);
  assert.match(doc, /VORTEX_CTRL/);
  assert.match(doc, /AudioContext/);
  assert.doesNotMatch(doc, /https?:\/\//i);
});
