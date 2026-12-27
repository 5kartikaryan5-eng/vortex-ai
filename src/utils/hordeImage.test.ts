import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEmergencyFallbackSvg,
  computeHordeProgress,
  sanitizeSvgIllustration,
  svgToDataUri,
} from './hordeImage';

test('computeHordeProgress produces monotonic bounded percentages across queue and processing phases', () => {
  const initial = computeHordeProgress({ waiting: 1, processing: 0, queue_position: 12 }, 1500, 25000);
  const mid = computeHordeProgress({ waiting: 0, processing: 1, queue_position: 0 }, 11000, 25000);
  const done = computeHordeProgress({ done: true }, 14000, 25000);

  assert.equal(initial >= 10 && initial < mid, true);
  assert.equal(mid >= 48 && mid <= 96, true);
  assert.equal(done, 100);
});

test('sanitizeSvgIllustration cleans fenced SVG, strips scripts/handlers, and enforces 800x800 attributes', () => {
  const dirty = `\`\`\`svg
  <svg viewBox="0 0 800 800" onload="alert(1)">
    <script>console.log("bad")</script>
    <rect width="800" height="800" fill="#05070D" onclick="hack()" />
    <circle cx="400" cy="400" r="180" fill="#00E5FF" />
  </svg>
  \`\`\``;

  const clean = sanitizeSvgIllustration(dirty);
  assert.ok(clean);
  assert.equal(clean.includes('<script'), false);
  assert.equal(clean.includes('onload='), false);
  assert.equal(clean.includes('onclick='), false);
  assert.equal(clean.includes('xmlns="http://www.w3.org/2000/svg"'), true);
  assert.equal(clean.includes('viewBox="0 0 800 800"'), true);
  assert.equal(clean.includes('width="800"'), true);

  const dataUri = svgToDataUri(clean);
  assert.equal(dataUri.startsWith('data:image/svg+xml;base64,'), true);
});

test('buildEmergencyFallbackSvg renders valid escaped SVG markup for any prompt', () => {
  const svg = buildEmergencyFallbackSvg('Golden <Retriever> & Beach');
  const sanitized = sanitizeSvgIllustration(svg);
  assert.ok(sanitized);
  assert.equal(sanitized.includes('&lt;Retriever&gt;'), true);
});
