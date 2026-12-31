import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PRIMARY_CHIME_CONFIG,
  SUCCESS_CHIME_CONFIG,
  TAP_SOUND_CONFIG,
  UI_SOUNDS_MUTED_STORAGE_KEY,
  classifyUiSoundKind,
  computePitchMultiplier,
  isUiSoundsMutedRuntime,
  loadUiSoundsMuted,
  saveUiSoundsMuted,
  setUiSoundsMutedRuntime,
  type StorageLike,
} from './uiSounds.ts';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

test('flagship sound configs match warm glass-pop tap, C5->G5 swell, and E5->G5->B5 success chime', () => {
  assert.equal(TAP_SOUND_CONFIG.startFreqHz, 220);
  assert.equal(TAP_SOUND_CONFIG.endFreqHz, 65);
  assert.equal(TAP_SOUND_CONFIG.durationSec, 0.045);
  assert.equal(TAP_SOUND_CONFIG.clickFilterCutoffHz, 1200);
  assert.equal(TAP_SOUND_CONFIG.clickDurationSec, 0.015);
  assert.equal(TAP_SOUND_CONFIG.peakGain, 0.14);
  assert.equal(TAP_SOUND_CONFIG.pitchVariationRatio, 0.03);

  assert.equal(PRIMARY_CHIME_CONFIG.firstFreqHz, 523.25);
  assert.equal(PRIMARY_CHIME_CONFIG.secondFreqHz, 783.99);
  assert.equal(PRIMARY_CHIME_CONFIG.secondDurationSec, 0.09);

  assert.deepEqual(SUCCESS_CHIME_CONFIG.notesHz, [659.25, 783.99, 987.77]);
});

test('computePitchMultiplier produces organic ±3% variation bounds', () => {
  assert.equal(computePitchMultiplier(0), 0.97);
  assert.equal(computePitchMultiplier(0.5), 1);
  assert.equal(computePitchMultiplier(1), 1.03);
});

test('classifyUiSoundKind distinguishes tap, primary, and success actions', () => {
  assert.equal(classifyUiSoundKind({ ariaLabel: 'Send message', textContent: 'Send' }), 'primary');
  assert.equal(classifyUiSoundKind({ testId: 'vortex-live-button', textContent: 'Live' }), 'primary');
  assert.equal(classifyUiSoundKind({ testId: 'app-builder-send-btn', textContent: 'Build' }), 'primary');
  assert.equal(classifyUiSoundKind({ dataSound: 'success', textContent: 'Done' }), 'success');
  assert.equal(classifyUiSoundKind({ dataSound: 'primary', textContent: 'Start' }), 'primary');
  assert.equal(classifyUiSoundKind({ ariaLabel: 'Start focus timer', textContent: 'Start Focus' }), 'primary');

  assert.equal(classifyUiSoundKind({ dataSound: 'tap', ariaLabel: 'Send message' }), 'tap');
  assert.equal(classifyUiSoundKind({ textContent: 'New Chat' }), 'tap');
  assert.equal(classifyUiSoundKind({ testId: 'workspace-toggle-study', textContent: 'Study Hub' }), 'tap');
  assert.equal(classifyUiSoundKind({}), 'tap');
});

test('mute persistence and runtime mute toggle work cleanly', () => {
  const storage = createMemoryStorage();
  assert.equal(loadUiSoundsMuted(storage), false);

  saveUiSoundsMuted(true, storage);
  assert.equal(storage.getItem(UI_SOUNDS_MUTED_STORAGE_KEY), '1');
  assert.equal(loadUiSoundsMuted(storage), true);

  saveUiSoundsMuted(false, storage);
  assert.equal(storage.getItem(UI_SOUNDS_MUTED_STORAGE_KEY), '0');
  assert.equal(loadUiSoundsMuted(storage), false);

  setUiSoundsMutedRuntime(true);
  assert.equal(isUiSoundsMutedRuntime(), true);
  setUiSoundsMutedRuntime(false);
  assert.equal(isUiSoundsMutedRuntime(), false);
});
