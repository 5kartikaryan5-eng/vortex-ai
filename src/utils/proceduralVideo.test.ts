import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROCEDURAL_CANVAS_HEIGHT,
  PROCEDURAL_CANVAS_WIDTH,
  PROCEDURAL_RECORD_FPS,
  PROCEDURAL_VIDEO_DURATION_SEC,
  buildFallbackProceduralVideoSpec,
  cleanVideoTopicPrompt,
  createProceduralParticles,
  formatVideoClock,
  getActiveSubtitleForTime,
  getVideoCanvasDimensions,
  parseProceduralVideoScript,
  sampleProceduralFrame,
} from './proceduralVideo';
import { DEFAULT_MEDIA_NEGATIVE_PROMPT } from './chatUtils';

test('buildFallbackProceduralVideoSpec detects World Cup stadium celebration accurately', () => {
  const spec = buildFallbackProceduralVideoSpec('create a video of India celebrating World Cup victory', 777);
  assert.equal(spec.backdropType, 'stadium');
  assert.equal(spec.subjectKind, 'trophy_players');
  assert.equal(spec.particleKind, 'confetti');
  assert.equal(spec.hasFireworks, true);
  assert.equal(spec.hasStadiumLights, true);
  assert.equal(spec.subtitles.length, 3);
  assert.ok(spec.narrationScript.length > 20);
});

test('buildFallbackProceduralVideoSpec detects Demon Slayer anime slash & cyber city prompts', () => {
  const animeSpec = buildFallbackProceduralVideoSpec('Demon Slayer anime slash under full moon', 1);
  assert.equal(animeSpec.backdropType, 'anime_dojo');
  assert.equal(animeSpec.subjectKind, 'anime_swordsman');
  assert.equal(animeSpec.hasSpeedLines, true);

  const cyberSpec = buildFallbackProceduralVideoSpec('futuristic cyber city racing in rain', 2);
  assert.equal(cyberSpec.backdropType, 'cyber_city');
  assert.equal(cyberSpec.subjectKind, 'cyber_vehicle');
  assert.equal(cyberSpec.particleKind, 'rain_streaks');
});

test('parseProceduralVideoScript parses Gemini JSON cleanly and sanitizes invalid fields', () => {
  const rawJson = JSON.stringify({
    title: 'Champions Lift Gold',
    mood: 'Electric Celebration',
    backdropType: 'stadium',
    subjectKind: 'trophy_players',
    subjectCount: 4,
    particleKind: 'confetti',
    cameraMotion: 'dolly_push',
    hasFireworks: true,
    hasStadiumLights: true,
    hasRain: false,
    hasStars: true,
    hasSpeedLines: false,
    hasCelestialBody: 'moon',
    palette: {
      skyTop: '#040B24',
      skyBottom: '#0F2A66',
      horizonGlow: '#38BDF8',
      primary: '#FACC15',
      secondary: '#38BDF8',
      accent: '#F97316',
      highlight: '#FEF08A',
      groundTop: '#0F4D2A',
      groundBottom: '#062614',
      silhouette: 'invalid-color',
    },
    subtitles: [
      { startSec: 0, endSec: 3.3, text: 'The stadium erupts as the final ball settles.' },
      { startSec: 3.3, endSec: 6.7, text: 'Champions hoist the trophy high into golden confetti.' },
      { startSec: 6.7, endSec: 10, text: 'Fireworks crown a historic World Cup night.' },
    ],
    narrationScript: 'The stadium erupts! Champions hoist the trophy as fireworks light the sky.',
  });

  const spec = parseProceduralVideoScript(rawJson, 'world cup celebration', 888);
  assert.equal(spec.title, 'Champions Lift Gold');
  assert.equal(spec.subjectCount, 4);
  assert.equal(spec.palette.primary, '#FACC15');
  assert.equal(spec.palette.silhouette, '#0B132B');
  assert.equal(spec.subtitles[1].text, 'Champions hoist the trophy high into golden confetti.');
  assert.equal(spec.seed, 888);
});

test('sampleProceduralFrame spans 10 seconds with dynamic subject motion, camera, fireworks, and 3 subtitles', () => {
  const spec = buildFallbackProceduralVideoSpec('celebrating World Cup', 100);
  const fStart = sampleProceduralFrame(spec, 1.0);
  const fMid = sampleProceduralFrame(spec, 5.2);
  const fEnd = sampleProceduralFrame(spec, 9.0);

  assert.equal(PROCEDURAL_CANVAS_WIDTH, 1280);
  assert.equal(PROCEDURAL_CANVAS_HEIGHT, 720);
  assert.equal(PROCEDURAL_VIDEO_DURATION_SEC, 10);
  assert.equal(PROCEDURAL_RECORD_FPS, 30);

  assert.notEqual(fStart.activeSubtitle, fMid.activeSubtitle);
  assert.notEqual(fMid.activeSubtitle, fEnd.activeSubtitle);
  assert.ok(fMid.fireworks.length > 0);
  assert.ok(fEnd.cameraZoom > fStart.cameraZoom);
});

test('createProceduralParticles, getActiveSubtitleForTime, cleanVideoTopicPrompt, and formatVideoClock behave cleanly', () => {
  assert.equal(cleanVideoTopicPrompt('create a video of celebrating World Cup'), 'celebrating World Cup');
  assert.equal(formatVideoClock(0), '00:00');
  assert.equal(formatVideoClock(10), '00:10');
  assert.equal(formatVideoClock(4.9), '00:04');

  const particles = createProceduralParticles(40, 12);
  assert.equal(particles.length, 40);

  const spec = buildFallbackProceduralVideoSpec('rocket launch', 5);
  const sub = getActiveSubtitleForTime(spec.subtitles, 8.2);
  assert.equal(sub.text, spec.subtitles[2].text);
  assert.ok(sub.opacity > 0.5);
});

test('proceduralVideo locks 16:9 and 9:16 aspect ratios, attaches built-in negativePrompt, and scales portrait frames cleanly', () => {
  assert.deepEqual(getVideoCanvasDimensions('16:9'), { width: 1280, height: 720 });
  assert.deepEqual(getVideoCanvasDimensions('9:16'), { width: 720, height: 1280 });

  const portraitSpec = buildFallbackProceduralVideoSpec('vertical 9:16 reels clip of rocket launch', 99);
  assert.equal(portraitSpec.aspectRatio, '9:16');
  assert.equal(portraitSpec.negativePrompt, DEFAULT_MEDIA_NEGATIVE_PROMPT);

  const portraitFrame = sampleProceduralFrame(portraitSpec, 5.0, 720, 1280);
  assert.ok(portraitFrame.subjectPrimaryX > 200 && portraitFrame.subjectPrimaryX < 520);
  assert.ok(portraitFrame.subjectPrimaryY > 0 && portraitFrame.subjectPrimaryY < 1280);
});

