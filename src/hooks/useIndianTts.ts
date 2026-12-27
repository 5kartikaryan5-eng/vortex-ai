import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  selectIndianSpeechVoice,
  summarizeAvailableIndianVoices,
} from '../utils/indianTts';
import {
  startIndianTtsPlayback,
  type IndianTtsPlaybackHandle,
} from '../utils/indianTtsPlayer';

export function useIndianTts() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const activePlaybackRef = useRef<IndianTtsPlaybackHandle | null>(null);

  const isSupported =
    typeof window !== 'undefined' &&
    ('Audio' in window || 'speechSynthesis' in window);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;

    const refreshVoices = () => {
      const list = synth.getVoices();
      if (Array.isArray(list) && list.length > 0) {
        setVoices(list);
      }
    };

    refreshVoices();
    synth.addEventListener?.('voiceschanged', refreshVoices);
    const prevHandler = synth.onvoiceschanged;
    synth.onvoiceschanged = () => {
      refreshVoices();
      if (typeof prevHandler === 'function') {
        prevHandler.call(synth, new Event('voiceschanged'));
      }
    };

    return () => {
      synth.removeEventListener?.('voiceschanged', refreshVoices);
      activePlaybackRef.current?.stop();
      activePlaybackRef.current = null;
      synth.cancel();
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    activePlaybackRef.current?.stop();
    activePlaybackRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const speak = useCallback(
    (
      id: string,
      rawText: string,
      options?: { hintLanguage?: 'English' | 'Hinglish' | 'Hindi' },
    ) => {
      if (!isSupported) return;

      if (speakingId === id) {
        stopSpeaking();
        return;
      }

      activePlaybackRef.current?.stop();
      activePlaybackRef.current = null;

      setSpeakingId(id);
      activePlaybackRef.current = startIndianTtsPlayback(rawText, {
        hintLanguage: options?.hintLanguage,
        preferredGender: 'female',
        cachedVoices: voices,
        onComplete: () => {
          activePlaybackRef.current = null;
          setSpeakingId((current) => (current === id ? null : current));
        },
      });
    },
    [isSupported, speakingId, stopSpeaking, voices],
  );

  const voiceAvailability = useMemo(
    () => summarizeAvailableIndianVoices(voices),
    [voices],
  );

  const activeEnglishVoice = useMemo(
    () => selectIndianSpeechVoice(voices, 'en-IN', 'female'),
    [voices],
  );

  const activeHindiVoice = useMemo(
    () => selectIndianSpeechVoice(voices, 'hi-IN', 'female'),
    [voices],
  );

  return {
    isSupported,
    voices,
    speakingId,
    speak,
    stopSpeaking,
    voiceAvailability,
    activeEnglishVoice,
    activeHindiVoice,
  };
}
