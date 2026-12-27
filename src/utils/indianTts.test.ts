import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildIndianTtsStreamUrl,
  cleanTextForIndianTts,
  detectSpeechLanguageIntent,
  INDIAN_AUDIO_PLAYBACK_RATE,
  INDIAN_TTS_MAX_CHUNK_CHARS,
  INDIAN_TTS_PITCH,
  INDIAN_TTS_RATE,
  isBlockedBritishVoice,
  isStrictIndianVoice,
  selectIndianSpeechVoice,
  splitTextIntoTtsChunks,
  summarizeAvailableIndianVoices,
  toGoogleNeuralTtsLang,
} from './indianTts';

const MOCK_VOICES = [
  { name: 'Google UK English Female', lang: 'en-GB' },
  { name: 'Google UK English Male', lang: 'en-GB' },
  { name: 'Google US English', lang: 'en-US' },
  { name: 'Microsoft Neerja - English (India)', lang: 'en-IN' },
  { name: 'Microsoft Prabhat - English (India)', lang: 'en-IN' },
  { name: 'Rishi', lang: 'en-IN' },
  { name: 'Google हिन्दी', lang: 'hi-IN' },
  { name: 'Microsoft Madhur - Hindi (India)', lang: 'hi-IN' },
];

test('detectSpeechLanguageIntent identifies Devanagari Hindi, Hinglish, and pure English accurately', () => {
  assert.equal(detectSpeechLanguageIntent('ओम का नियम क्या है?'), 'hi-IN');
  assert.equal(detectSpeechLanguageIntent('Bhai yeh physics kaise solve karo aur batao?'), 'hi-IN');
  assert.equal(detectSpeechLanguageIntent('Iska formula samjhao nahi toh bhool jaunga'), 'hi-IN');
  assert.equal(detectSpeechLanguageIntent('Explain Ohm law cleanly for Class 10.', 'Hinglish'), 'hi-IN');
  assert.equal(detectSpeechLanguageIntent('Ohm law states that V equals I times R at constant temperature.'), 'en-IN');

  assert.equal(toGoogleNeuralTtsLang('hi-IN'), 'hi');
  assert.equal(toGoogleNeuralTtsLang('en-IN'), 'en-IN');
  assert.equal(
    buildIndianTtsStreamUrl('Namaste India', 'hi-IN'),
    '/api/tts?tl=hi&q=Namaste%20India',
  );
  assert.equal(
    buildIndianTtsStreamUrl('Hello India', 'en-IN'),
    '/api/tts?tl=en-IN&q=Hello%20India',
  );
});

test('selectIndianSpeechVoice strictly chooses ONLY en-IN / hi-IN and NEVER selects en-GB or en-US', () => {
  assert.equal(isBlockedBritishVoice({ name: 'Google UK English Female', lang: 'en-GB' }), true);
  assert.equal(isBlockedBritishVoice({ name: 'Google US English', lang: 'en-US' }), true);
  assert.equal(isStrictIndianVoice({ name: 'Google US English', lang: 'en-US' }), false);
  assert.equal(isStrictIndianVoice({ name: 'Microsoft Neerja - English (India)', lang: 'en-IN' }), true);

  const enFemale = selectIndianSpeechVoice(MOCK_VOICES, 'en-IN', 'female');
  assert.equal(enFemale?.name, 'Microsoft Neerja - English (India)');
  assert.equal(enFemale?.lang, 'en-IN');

  const enMale = selectIndianSpeechVoice(MOCK_VOICES, 'en-IN', 'male');
  assert.equal(enMale?.name, 'Microsoft Prabhat - English (India)');
  assert.equal(enMale?.lang, 'en-IN');

  const hiFemale = selectIndianSpeechVoice(MOCK_VOICES, 'hi-IN', 'female');
  assert.equal(hiFemale?.name, 'Google हिन्दी');
  assert.equal(hiFemale?.lang, 'hi-IN');

  const hiMale = selectIndianSpeechVoice(MOCK_VOICES, 'hi-IN', 'male');
  assert.equal(hiMale?.name, 'Microsoft Madhur - Hindi (India)');

  // When NO hi-IN or en-IN voice exists -> strictly returns null (never en-US or en-GB)
  const noIndianVoices = [
    { name: 'Google UK English Female', lang: 'en-GB' },
    { name: 'Google US English', lang: 'en-US' },
  ];
  assert.equal(selectIndianSpeechVoice(noIndianVoices, 'en-IN', 'female'), null);
  assert.equal(selectIndianSpeechVoice(noIndianVoices, 'hi-IN', 'female'), null);
});

test('cleanTextForIndianTts and splitTextIntoTtsChunks clean formatting and chunk <= 180 chars cleanly', () => {
  const dirty =
    '### ⚡ **Ohm’s Law** ✅\n* Formula: `V = I * R` 🔗\nRead more at https://example.com/physics & [NCERT](https://ncert.nic.in) 💡';
  const clean = cleanTextForIndianTts(dirty);
  assert.equal(clean.includes('*'), false);
  assert.equal(clean.includes('#'), false);
  assert.equal(clean.includes('`'), false);
  assert.equal(clean.includes('https://'), false);
  assert.equal(clean.includes('⚡'), false);
  assert.equal(clean.includes('💡'), false);
  assert.equal(clean.includes('Ohm’s Law'), true);
  assert.equal(clean.includes('NCERT'), true);
  assert.equal(INDIAN_TTS_RATE, 1.3);
  assert.equal(INDIAN_AUDIO_PLAYBACK_RATE, 1.3);
  assert.equal(INDIAN_TTS_PITCH, 1.02);

  const longParagraph =
    'Photosynthesis is the biological process used by plants, algae, and cyanobacteria to convert light energy into chemical energy. ' +
    'During this remarkable reaction inside chloroplasts, carbon dioxide and water combine in the presence of chlorophyll and sunlight. ' +
    'This produces glucose for cellular respiration and releases vital oxygen back into Earth atmosphere for living organisms.';
  const chunks = splitTextIntoTtsChunks(longParagraph, INDIAN_TTS_MAX_CHUNK_CHARS);
  assert.equal(chunks.length >= 2, true);
  for (const c of chunks) {
    assert.equal(c.length > 0 && c.length <= INDIAN_TTS_MAX_CHUNK_CHARS, true);
  }

  const summary = summarizeAvailableIndianVoices(MOCK_VOICES);
  assert.equal(summary.hasIndianVoice, true);
  assert.equal(summary.hasIndianFemale, true);
  assert.equal(summary.hasIndianMale, true);
});
