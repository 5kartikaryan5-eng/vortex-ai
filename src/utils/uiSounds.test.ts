import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PRIMARY_CHIME_CONFIG,
  TAP_SOUND_CONFIG,
  UI_SOUNDS_MUTED_STORAGE_KEY,
  classifyUiSoundKind,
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

test('tactile sound configs match soft 650->320Hz 35ms tap and two-tone primary chime', () => {
  assert.equal(TAP_SOUND_CONFIG.startFreqHz, 650);
  assert.equal(TAP_SOUND_CONFIG.endFreqHz, 320);
  assert.equal(TAP_SOUND_CONFIG.durationSec, 0.035);
  assert.equal(TAP_SOUND_CONFIG.peakGain, 0.12);
  assert.equal(PRIMARY_CHIME_CONFIG.secondFreqHz > PRIMARY_CHIME_CONFIG.firstFreqHz, true);
});

test('classifyUiSoundKind distinguishes primary actions from standard buttons and tabs', () => {
  assert.equal(classifyUiSoundKind({ ariaLabel: 'Send message', textContent: 'Send' }), 'primary');
  assert.equal(classifyUiSoundKind({ testId: 'vortex-live-button', textContent: 'Live' }), 'primary');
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
