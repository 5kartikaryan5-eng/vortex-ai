import {
  buildIndianTtsStreamUrl,
  cleanTextForIndianTts,
  detectSpeechLanguageIntent,
  INDIAN_AUDIO_PLAYBACK_RATE,
  INDIAN_TTS_MAX_CHUNK_CHARS,
  INDIAN_TTS_PITCH,
  INDIAN_TTS_RATE,
  selectIndianSpeechVoice,
  splitTextIntoTtsChunks,
  type SpeechLanguageCode,
  type VoiceGenderPreference,
} from './indianTts';

export interface IndianTtsPlaybackOptions {
  hintLanguage?: 'English' | 'Hinglish' | 'Hindi';
  preferredGender?: VoiceGenderPreference;
  cachedVoices?: SpeechSynthesisVoice[];
  onEngineResolved?: (engine: 'neural-audio' | 'local-indian-fallback') => void;
  onComplete?: () => void;
}

export interface IndianTtsPlaybackHandle {
  stop: () => void;
}

function speakWithStrictLocalIndianFallback(
  text: string,
  targetLang: SpeechLanguageCode,
  preferredGender: VoiceGenderPreference,
  cachedVoices: SpeechSynthesisVoice[],
  isCancelled: () => boolean,
  onComplete: () => void,
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || isCancelled()) {
    onComplete();
    return;
  }

  const synth = window.speechSynthesis;
  synth.cancel();

  const liveVoices = synth.getVoices();
  const pool = liveVoices.length > 0 ? liveVoices : cachedVoices;
  // Strictly filters ONLY for v.lang === 'hi-IN' or 'en-IN' (never en-GB or en-US)
  const strictIndianVoice = selectIndianSpeechVoice(pool, targetLang, preferredGender);

  const utterance = new SpeechSynthesisUtterance(text);
  if (strictIndianVoice) {
    utterance.lang = strictIndianVoice.lang || targetLang;
    try {
      utterance.voice = strictIndianVoice;
    } catch {
      // Keep utterance.lang fallback in non-standard WebIDL environments
    }
  } else {
    utterance.lang = targetLang;
  }

  utterance.rate = INDIAN_TTS_RATE;
  utterance.pitch = INDIAN_TTS_PITCH;
  utterance.onend = () => {
    if (!isCancelled()) onComplete();
  };
  utterance.onerror = () => {
    if (!isCancelled()) onComplete();
  };

  synth.speak(utterance);
}

export function startIndianTtsPlayback(
  rawText: string,
  options: IndianTtsPlaybackOptions = {},
): IndianTtsPlaybackHandle {
  const cleaned = cleanTextForIndianTts(rawText);
  const onComplete = options.onComplete ?? (() => {});
  const preferredGender = options.preferredGender ?? 'female';
  const cachedVoices = options.cachedVoices ?? [];

  if (!cleaned || typeof window === 'undefined') {
    onComplete();
    return { stop: () => {} };
  }

  const targetLang = detectSpeechLanguageIntent(rawText, options.hintLanguage);
  const chunks = splitTextIntoTtsChunks(cleaned, INDIAN_TTS_MAX_CHUNK_CHARS);
  if (chunks.length === 0) {
    onComplete();
    return { stop: () => {} };
  }

  let cancelled = false;
  const abortController = new AbortController();
  let activeAudio: HTMLAudioElement | null = null;
  let resolveWaiter: (() => void) | null = null;
  const allocatedUrls = new Set<string>();

  const cleanupMedia = () => {
    if (activeAudio) {
      try {
        activeAudio.onended = null;
        activeAudio.onerror = null;
        activeAudio.pause();
        activeAudio.src = '';
      } catch {
        // Ignore cleanup errors
      }
      activeAudio = null;
    }
    for (const url of allocatedUrls) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore URL revoke errors
      }
    }
    allocatedUrls.clear();
  };

  const stop = () => {
    if (cancelled) return;
    cancelled = true;
    abortController.abort();
    if (resolveWaiter) {
      resolveWaiter();
      resolveWaiter = null;
    }
    cleanupMedia();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const fetchAudioChunkUrl = async (chunk: string): Promise<string> => {
    const endpoint = buildIndianTtsStreamUrl(chunk, targetLang);
    const res = await fetch(endpoint, { signal: abortController.signal });
    if (!res.ok) {
      throw new Error(`Indian neural TTS returned status ${res.status}`);
    }
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('audio/')) {
      throw new Error('Indian neural TTS returned non-audio content.');
    }
    const blob = await res.blob();
    if (blob.size < 64) {
      throw new Error('Indian neural TTS returned empty audio.');
    }
    const objectUrl = URL.createObjectURL(blob);
    allocatedUrls.add(objectUrl);
    return objectUrl;
  };

  const playAudioUrl = (objectUrl: string): Promise<void> =>
    new Promise((resolve, reject) => {
      if (cancelled) {
        resolve();
        return;
      }
      const audio = new Audio(objectUrl);
      const pitchAudio = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      pitchAudio.preservesPitch = true;
      pitchAudio.mozPreservesPitch = true;
      pitchAudio.webkitPreservesPitch = true;
      audio.playbackRate = INDIAN_AUDIO_PLAYBACK_RATE;
      activeAudio = audio;

      let settled = false;
      const finish = (err?: unknown) => {
        if (settled) return;
        settled = true;
        resolveWaiter = null;
        audio.onended = null;
        audio.onerror = null;
        if (activeAudio === audio) {
          activeAudio = null;
        }
        try {
          URL.revokeObjectURL(objectUrl);
          allocatedUrls.delete(objectUrl);
        } catch {
          // Ignore revoke error
        }
        if (err && !cancelled) {
          reject(err);
        } else {
          resolve();
        }
      };

      resolveWaiter = () => finish();
      audio.onended = () => finish();
      audio.onerror = () => finish(new Error('HTML5 Audio playback failed.'));

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err) => finish(err));
      }
    });

  type PrefetchResult =
    | { ok: true; url: string }
    | { ok: false; err: unknown };

  const fetchAudioChunkSafe = (chunk: string): Promise<PrefetchResult> =>
    fetchAudioChunkUrl(chunk).then(
      (url) => ({ ok: true as const, url }),
      (err) => ({ ok: false as const, err }),
    );

  void (async () => {
    let prefetchedPromise: Promise<PrefetchResult> | null = fetchAudioChunkSafe(chunks[0]);

    for (let i = 0; i < chunks.length; i++) {
      if (cancelled) return;

      try {
        const currentPromise = prefetchedPromise ?? fetchAudioChunkSafe(chunks[i]);
        prefetchedPromise =
          i + 1 < chunks.length ? fetchAudioChunkSafe(chunks[i + 1]) : null;

        const fetched = await currentPromise;
        if (cancelled) {
          if (fetched.ok) {
            URL.revokeObjectURL(fetched.url);
            allocatedUrls.delete(fetched.url);
          }
          return;
        }
        if (!fetched.ok) {
          throw fetched.err;
        }

        if (i === 0) {
          options.onEngineResolved?.('neural-audio');
        }
        await playAudioUrl(fetched.url);
      } catch {
        if (cancelled) return;

        // Only if the Audio() stream fails (e.g., offline), fall back strictly to hi-IN / en-IN
        cleanupMedia();
        options.onEngineResolved?.('local-indian-fallback');
        const remainingText = chunks.slice(i).join(' ');
        speakWithStrictLocalIndianFallback(
          remainingText,
          targetLang,
          preferredGender,
          cachedVoices,
          () => cancelled,
          onComplete,
        );
        return;
      }
    }

    if (!cancelled) {
      cleanupMedia();
      onComplete();
    }
  })();

  return { stop };
}
