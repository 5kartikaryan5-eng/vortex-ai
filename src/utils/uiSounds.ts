/**
 * Lightweight Web Audio API tactile UI sound synthesizer.
 * Zero external audio files, zero latency after first gesture unlock, and zero console errors.
 */

export type UiSoundKind = 'tap' | 'primary';

export const UI_SOUNDS_MUTED_STORAGE_KEY = 'vortex_ui_sounds_muted_v1';

export const TAP_SOUND_CONFIG = {
  waveform: 'triangle' as OscillatorType,
  startFreqHz: 650,
  endFreqHz: 320,
  durationSec: 0.035,
  peakGain: 0.12,
};

export const PRIMARY_CHIME_CONFIG = {
  waveform: 'sine' as OscillatorType,
  firstFreqHz: 523.25, // C5
  secondFreqHz: 783.99, // G5
  secondDelaySec: 0.055,
  firstDurationSec: 0.11,
  secondDurationSec: 0.16,
  peakGain: 0.1,
};

export interface SoundTargetDescriptor {
  dataSound?: string | null;
  testId?: string | null;
  ariaLabel?: string | null;
  textContent?: string | null;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadUiSoundsMuted(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(UI_SOUNDS_MUTED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveUiSoundsMuted(
  muted: boolean,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(UI_SOUNDS_MUTED_STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage errors gracefully
  }
}

/**
 * Classifies an interactive button/tab into either a crisp tactile tap sound or
 * a richer two-tone confirmation chime for primary Vortex actions.
 */
export function classifyUiSoundKind(target: SoundTargetDescriptor): UiSoundKind {
  const explicit = target.dataSound?.trim().toLowerCase();
  if (explicit === 'primary') return 'primary';
  if (explicit === 'tap') return 'tap';

  const testId = (target.testId || '').toLowerCase();
  const label = (target.ariaLabel || '').toLowerCase();
  const text = (target.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();

  if (
    testId === 'vortex-live-button' ||
    testId === 'pomodoro-start-button' ||
    label === 'send message' ||
    label === 'vortex live conversation' ||
    label.includes('start focus') ||
    text === 'send' ||
    text === 'start focus'
  ) {
    return 'primary';
  }

  return 'tap';
}

let sharedAudioCtx: AudioContext | null = null;
let runtimeMuted = false;

export function setUiSoundsMutedRuntime(muted: boolean): void {
  runtimeMuted = Boolean(muted);
}

export function isUiSoundsMutedRuntime(): boolean {
  return runtimeMuted;
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedAudioCtx) return sharedAudioCtx;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    sharedAudioCtx = new Ctor();
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Safely creates and resumes the shared AudioContext on the very first user gesture
 * so subsequent button taps play with zero latency and zero autoplay warnings.
 */
export function unlockUiAudioContext(): void {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {
      // Ignore autoplay resume rejections silently
    });
  }
}

function scheduleTapSound(ctx: AudioContext, now: number): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = TAP_SOUND_CONFIG.waveform;
  osc.frequency.setValueAtTime(TAP_SOUND_CONFIG.startFreqHz, now);
  osc.frequency.exponentialRampToValueAtTime(
    TAP_SOUND_CONFIG.endFreqHz,
    now + TAP_SOUND_CONFIG.durationSec,
  );

  // Soft anti-click envelope peaking at ~0.12 gain
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(TAP_SOUND_CONFIG.peakGain, now + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + TAP_SOUND_CONFIG.durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + TAP_SOUND_CONFIG.durationSec + 0.008);
}

function schedulePrimaryChime(ctx: AudioContext, now: number): void {
  const playTone = (freq: number, startOffset: number, duration: number, peak: number) => {
    const start = now + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = PRIMARY_CHIME_CONFIG.waveform;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.012);
  };

  playTone(
    PRIMARY_CHIME_CONFIG.firstFreqHz,
    0,
    PRIMARY_CHIME_CONFIG.firstDurationSec,
    PRIMARY_CHIME_CONFIG.peakGain * 0.85,
  );
  playTone(
    PRIMARY_CHIME_CONFIG.secondFreqHz,
    PRIMARY_CHIME_CONFIG.secondDelaySec,
    PRIMARY_CHIME_CONFIG.secondDurationSec,
    PRIMARY_CHIME_CONFIG.peakGain,
  );
}

/**
 * Plays a crisp tactile UI sound immediately via the shared Web Audio API context.
 */
export function playUiSound(
  kind: UiSoundKind = 'tap',
  options: { ignoreMute?: boolean } = {},
): void {
  if (runtimeMuted && !options.ignoreMute) return;
  const ctx = getOrCreateAudioContext();
  if (!ctx) return;

  const trigger = () => {
    try {
      const now = ctx.currentTime;
      if (kind === 'primary') {
        schedulePrimaryChime(ctx, now);
      } else {
        scheduleTapSound(ctx, now);
      }
    } catch {
      // Ignore synthesis edge cases silently
    }
  };

  if (ctx.state === 'suspended') {
    void ctx
      .resume()
      .then(trigger)
      .catch(() => {
        // Ignore blocked autoplay gracefully
      });
  } else {
    trigger();
  }
}
