export type SpeechLanguageCode = 'hi-IN' | 'en-IN';
export type VoiceGenderPreference = 'female' | 'male';

export interface SpeechVoiceCandidate {
  name: string;
  lang: string;
  localService?: boolean;
  default?: boolean;
}

export const INDIAN_TTS_RATE = 1.3;
export const INDIAN_AUDIO_PLAYBACK_RATE = 1.3;
export const INDIAN_TTS_PITCH = 1.02;
export const INDIAN_TTS_MAX_CHUNK_CHARS = 180;

const HINGLISH_KEYWORD_PATTERN =
  /\b(?:hai|hain|kya|mein|me|kaise|kaisa|kaisi|aur|nahi|nhi|karo|karen|karna|kijiye|batao|bataiye|samjhao|samjhaun|samajh|aaj|kal|mera|meri|mere|tum|aap|aapko|kyun|kyunki|lekin|toh|yeh|woh|bahut|accha|achha|theek|chahiye|sakte|sakti|wala|wali|wale)\b/i;

const BLOCKED_NON_INDIAN_VOICE_PATTERN =
  /\b(?:en[-_]gb|en[-_]us|uk\s+english|us\s+english|british|great\s+britain|american)\b/i;

const FEMALE_VOICE_PATTERN =
  /\b(?:neerja|heera|swara|aditi|kavya|veena|priya|ananya|lekha|kalpana|sangeeta|asha|shruti|divya|female|woman|girl)\b|हिन्दी/i;

const MALE_VOICE_PATTERN =
  /\b(?:rishi|prabhat|madhur|ravi|hemant|arjun|kabir|neeraj|ankit|male|man|boy)\b/i;

export function detectSpeechLanguageIntent(
  text: string,
  hintLanguage?: 'English' | 'Hinglish' | 'Hindi',
): SpeechLanguageCode {
  if (/[\u0900-\u097F]/.test(text)) {
    return 'hi-IN';
  }
  if (hintLanguage === 'Hindi' || hintLanguage === 'Hinglish') {
    return 'hi-IN';
  }
  if (HINGLISH_KEYWORD_PATTERN.test(text)) {
    return 'hi-IN';
  }
  return 'en-IN';
}

export function toGoogleNeuralTtsLang(lang: SpeechLanguageCode): 'hi' | 'en-IN' {
  return lang === 'hi-IN' ? 'hi' : 'en-IN';
}

export function buildIndianTtsStreamUrl(
  chunk: string,
  lang: SpeechLanguageCode,
): string {
  const tl = toGoogleNeuralTtsLang(lang);
  const safeChunk = chunk.trim().slice(0, INDIAN_TTS_MAX_CHUNK_CHARS);
  return `/api/tts?tl=${encodeURIComponent(tl)}&q=${encodeURIComponent(safeChunk)}`;
}

export function cleanTextForIndianTts(markdown: string): string {
  if (!markdown) return '';

  return markdown
    // Remove fenced code blocks
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    // Strip inline code backticks
    .replace(/`([^`]*)`/g, '$1')
    // Strip markdown images -> keep alt text if non-empty
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    // Strip markdown links -> keep label text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Remove raw http/https/www URLs completely
    .replace(/https?:\/\/[^\s)>\]]+/gi, ' ')
    .replace(/\bwww\.[^\s)>\]]+/gi, ' ')
    // Remove HTML tags
    .replace(/<[^>]+>/g, ' ')
    // Remove headings (#) and blockquotes (>)
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    // Remove list bullets (-, *, +)
    .replace(/^\s*[-*+•]\s+/gm, '')
    // Strip all markdown emphasis/formatting characters (*, #, _, ~, |, `)
    .replace(/[*#_~|`]+/g, ' ')
    // Strip emojis, dingbats, flags, keycaps, variation selectors & ZWJ
    .replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    // Normalize connectors & whitespace
    .replace(/\s*&\s*/g, ' and ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function splitTextIntoTtsChunks(
  cleanedText: string,
  maxLength = INDIAN_TTS_MAX_CHUNK_CHARS,
): string[] {
  const normalized = cleanedText.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const limit = Math.max(40, maxLength);

  // Split by sentence terminators (. ! ? ।) keeping punctuation attached
  const rawSentences = normalized
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const pieces: string[] = [];
  for (const sentence of rawSentences) {
    if (sentence.length <= limit) {
      pieces.push(sentence);
      continue;
    }

    // Break oversized sentence by comma/semicolon/clause boundaries first
    const subClauses = sentence
      .split(/(?<=[,;:])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const clause of subClauses) {
      if (clause.length <= limit) {
        pieces.push(clause);
        continue;
      }

      // Word-wrap anything still longer than limit
      const words = clause.split(/\s+/);
      let current = '';
      for (const word of words) {
        if (word.length > limit) {
          if (current) {
            pieces.push(current);
            current = '';
          }
          for (let i = 0; i < word.length; i += limit) {
            pieces.push(word.slice(i, i + limit));
          }
          continue;
        }
        const candidate = current ? `${current} ${word}` : word;
        if (candidate.length <= limit) {
          current = candidate;
        } else {
          if (current) pieces.push(current);
          current = word;
        }
      }
      if (current) pieces.push(current);
    }
  }

  // Merge adjacent short pieces into bounded chunks <= limit
  const chunks: string[] = [];
  let buffer = '';
  for (const piece of pieces) {
    const candidate = buffer ? `${buffer} ${piece}` : piece;
    if (candidate.length <= limit) {
      buffer = candidate;
    } else {
      if (buffer) chunks.push(buffer);
      buffer = piece;
    }
  }
  if (buffer) chunks.push(buffer);

  return chunks;
}

export function isBlockedBritishVoice(voice: SpeechVoiceCandidate): boolean {
  const normalizedLang = (voice.lang || '').replace(/_/g, '-').toLowerCase();
  if (normalizedLang.startsWith('en-gb') || normalizedLang.startsWith('en-us')) return true;
  return BLOCKED_NON_INDIAN_VOICE_PATTERN.test(`${voice.name} ${normalizedLang}`);
}

export function isStrictIndianVoice(voice: SpeechVoiceCandidate): boolean {
  if (isBlockedBritishVoice(voice)) return false;
  const lang = (voice.lang || '').replace(/_/g, '-').toLowerCase();
  return (
    lang === 'hi-in' ||
    lang.startsWith('hi-in-') ||
    lang === 'en-in' ||
    lang.startsWith('en-in-')
  );
}

export function inferVoiceGender(voiceName: string): 'female' | 'male' | 'unknown' {
  if (MALE_VOICE_PATTERN.test(voiceName)) return 'male';
  if (FEMALE_VOICE_PATTERN.test(voiceName)) return 'female';
  return 'unknown';
}

export function selectIndianSpeechVoice<T extends SpeechVoiceCandidate>(
  voices: T[],
  speechLang: SpeechLanguageCode,
  preferredGender: VoiceGenderPreference = 'female',
): T | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;

  // Strictly filter for v.lang === 'hi-IN' or v.lang === 'en-IN' (NEVER en-GB or en-US)
  const allowed = voices.filter((v) => isStrictIndianVoice(v));
  if (allowed.length === 0) return null;

  const scoreVoice = (voice: T): number => {
    const lang = (voice.lang || '').replace(/_/g, '-').toLowerCase();
    const name = (voice.name || '').toLowerCase();
    const isGoogle = /\bgoogle\b/i.test(name);
    const isMicrosoftNatural = /\bmicrosoft\b/i.test(name) && /\bnatural|online\b/i.test(name);
    const isIndianName = /\b(?:neerja|prabhat|swara|heera|madhur|rishi|veena|lekha|sangeeta|kalpana|ravi|hemant|india|indian|hindi|हिन्दी)\b/i.test(
      voice.name,
    );
    const detectedGender = inferVoiceGender(voice.name);

    let score = -1000;

    if (speechLang === 'hi-IN') {
      if (lang === 'hi-in' || lang.startsWith('hi-in-')) {
        score = 300;
      } else if (lang === 'en-in' || lang.startsWith('en-in-')) {
        score = 200;
      }
    } else {
      if (lang === 'en-in' || lang.startsWith('en-in-')) {
        score = 300;
      } else if (lang === 'hi-in' || lang.startsWith('hi-in-')) {
        score = 100;
      }
    }

    if (score < 0) return score;

    if (detectedGender === preferredGender) {
      score += 60;
    } else if (detectedGender !== 'unknown' && detectedGender !== preferredGender) {
      score -= 10;
    }

    if (isGoogle) score += 25;
    if (isMicrosoftNatural) score += 22;
    if (isIndianName) score += 15;

    return score;
  };

  let bestVoice: T | null = null;
  let bestScore = -Infinity;

  for (const voice of allowed) {
    const s = scoreVoice(voice);
    if (s > bestScore) {
      bestScore = s;
      bestVoice = voice;
    }
  }

  return bestScore > 0 ? bestVoice : null;
}

export function summarizeAvailableIndianVoices(voices: SpeechVoiceCandidate[]): {
  hasIndianVoice: boolean;
  hasIndianFemale: boolean;
  hasIndianMale: boolean;
  primaryIndianVoiceName: string | null;
} {
  const indianVoices = voices.filter((v) => isStrictIndianVoice(v));
  const hasIndianFemale = indianVoices.some((v) => inferVoiceGender(v.name) === 'female');
  const hasIndianMale = indianVoices.some((v) => inferVoiceGender(v.name) === 'male');

  return {
    hasIndianVoice: indianVoices.length > 0,
    hasIndianFemale,
    hasIndianMale,
    primaryIndianVoiceName: indianVoices[0]?.name ?? null,
  };
}
