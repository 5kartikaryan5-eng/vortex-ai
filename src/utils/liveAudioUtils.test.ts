import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIVE_INPUT_SAMPLE_RATE,
  base64ToInt16Pcm,
  buildLiveWebSocketUrl,
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16Pcm,
  int16PcmToBase64,
  int16PcmToFloat32,
  stripBase64DataUrlPrefix,
} from './liveAudioUtils.ts';

test('buildLiveWebSocketUrl selects wss for https and ws for http cleanly', () => {
  assert.equal(buildLiveWebSocketUrl('https:', 'vortex.run.app'), 'wss://vortex.run.app/api/live');
  assert.equal(buildLiveWebSocketUrl('http:', 'localhost:3000'), 'ws://localhost:3000/api/live');
});

test('float32ToInt16Pcm, int16PcmToBase64, base64ToInt16Pcm, and int16PcmToFloat32 round-trip accurately', () => {
  const input = new Float32Array([-1, -0.5, 0, 0.5, 1]);
  const pcm = float32ToInt16Pcm(input);
  assert.deepEqual(Array.from(pcm), [-32768, -16384, 0, 16384, 32767]);

  const encoded = int16PcmToBase64(pcm);
  const decoded = base64ToInt16Pcm(encoded);
  assert.deepEqual(Array.from(decoded), Array.from(pcm));

  const restored = int16PcmToFloat32(decoded);
  for (let i = 0; i < input.length; i++) {
    assert.ok(Math.abs(restored[i] - input[i]) < 0.0001);
  }
});

test('downsampleFloat32 converts 48kHz audio cleanly down to 16kHz target length', () => {
  const src = new Float32Array(480);
  for (let i = 0; i < src.length; i++) {
    src[i] = Math.sin((i / src.length) * Math.PI * 2);
  }
  const down = downsampleFloat32(src, 48000, LIVE_INPUT_SAMPLE_RATE);
  assert.equal(down.length, 160);
  assert.ok(Math.abs(down[0] - src[0]) < 0.0001);
});

test('computeRmsLevel bounds normalized energy between 0 and 1 and strips data URL prefix', () => {
  assert.equal(computeRmsLevel(new Float32Array([0, 0, 0])), 0);
  assert.equal(computeRmsLevel(new Float32Array([1, -1, 1, -1])), 1);
  assert.equal(stripBase64DataUrlPrefix('data:image/jpeg;base64,/9j/4AAQ'), '/9j/4AAQ');
});
