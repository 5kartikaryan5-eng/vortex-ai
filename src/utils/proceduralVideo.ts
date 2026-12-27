import type {
  BackdropType,
  CameraMotionKind,
  ForegroundSubjectKind,
  ParticleKind,
  ProceduralSubtitleBeat,
  ProceduralVideoPalette,
  ProceduralVideoSpec,
} from '../types/chat.ts';
import { DEFAULT_MEDIA_NEGATIVE_PROMPT, resolveMediaAspectRatio } from './chatUtils.ts';

export const PROCEDURAL_CANVAS_WIDTH = 1280;
export const PROCEDURAL_CANVAS_HEIGHT = 720;
export const PROCEDURAL_VIDEO_DURATION_SEC = 10;
export const PROCEDURAL_RECORD_FPS = 30;

export function getVideoCanvasDimensions(aspectRatio?: '16:9' | '9:16'): {
  width: number;
  height: number;
} {
  if (aspectRatio === '9:16') {
    return { width: 720, height: 1280 };
  }
  return { width: PROCEDURAL_CANVAS_WIDTH, height: PROCEDURAL_CANVAS_HEIGHT };
}

const VALID_BACKDROPS: BackdropType[] = [
  'stadium',
  'anime_dojo',
  'cyber_city',
  'cosmos',
  'nature_wild',
  'ocean',
  'stage_concert',
  'aerial_sky',
];

const VALID_SUBJECTS: ForegroundSubjectKind[] = [
  'trophy_players',
  'anime_swordsman',
  'cyber_vehicle',
  'running_creature',
  'astronaut',
  'rocket',
  'dancer',
  'mecha',
];

const VALID_PARTICLES: ParticleKind[] = [
  'confetti',
  'embers',
  'rain_streaks',
  'star_dust',
  'petals',
  'lightning',
  'bubbles',
];

const VALID_CAMERAS: CameraMotionKind[] = [
  'pan_zoom',
  'dolly_push',
  'orbit_sweep',
  'action_shake',
];

const DEFAULT_PALETTES: Record<BackdropType, ProceduralVideoPalette> = {
  stadium: {
    skyTop: '#040B24',
    skyBottom: '#0E2454',
    horizonGlow: '#38BDF8',
    primary: '#FACC15',
    secondary: '#38BDF8',
    accent: '#F97316',
    highlight: '#FEF08A',
    groundTop: '#0F4D2A',
    groundBottom: '#062614',
    silhouette: '#0B132B',
  },
  anime_dojo: {
    skyTop: '#0A0618',
    skyBottom: '#2A0F24',
    horizonGlow: '#FB7185',
    primary: '#FF5E1A',
    secondary: '#38BDF8',
    accent: '#FACC15',
    highlight: '#FFF7ED',
    groundTop: '#160B18',
    groundBottom: '#070409',
    silhouette: '#08070F',
  },
  cyber_city: {
    skyTop: '#040615',
    skyBottom: '#160B36',
    horizonGlow: '#D946EF',
    primary: '#00E5FF',
    secondary: '#A855F7',
    accent: '#F43F5E',
    highlight: '#ECFEFF',
    groundTop: '#0C1226',
    groundBottom: '#040610',
    silhouette: '#070A17',
  },
  cosmos: {
    skyTop: '#020410',
    skyBottom: '#110A2E',
    horizonGlow: '#7C3AED',
    primary: '#22D3EE',
    secondary: '#A855F7',
    accent: '#F59E0B',
    highlight: '#F0F9FF',
    groundTop: '#171234',
    groundBottom: '#070514',
    silhouette: '#0B091B',
  },
  nature_wild: {
    skyTop: '#09181D',
    skyBottom: '#1E3F35',
    horizonGlow: '#F59E0B',
    primary: '#F59E0B',
    secondary: '#34D399',
    accent: '#FBBF24',
    highlight: '#FEF3C7',
    groundTop: '#132B1D',
    groundBottom: '#07140D',
    silhouette: '#08120D',
  },
  ocean: {
    skyTop: '#031326',
    skyBottom: '#0B3654',
    horizonGlow: '#22D3EE',
    primary: '#06B6D4',
    secondary: '#3B82F6',
    accent: '#A5F3FC',
    highlight: '#F0FDFA',
    groundTop: '#064E6B',
    groundBottom: '#022336',
    silhouette: '#041421',
  },
  stage_concert: {
    skyTop: '#0A041C',
    skyBottom: '#2B093D',
    horizonGlow: '#EC4899',
    primary: '#EC4899',
    secondary: '#00E5FF',
    accent: '#FACC15',
    highlight: '#FDF2F8',
    groundTop: '#1C0D2E',
    groundBottom: '#090414',
    silhouette: '#090512',
  },
  aerial_sky: {
    skyTop: '#081B3A',
    skyBottom: '#2B4C7E',
    horizonGlow: '#FDE047',
    primary: '#38BDF8',
    secondary: '#F97316',
    accent: '#FACC15',
    highlight: '#FFFFFF',
    groundTop: '#1E293B',
    groundBottom: '#0F172A',
    silhouette: '#09111E',
  },
};

export function cleanVideoTopicPrompt(rawPrompt: string): string {
  const normalized = rawPrompt
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
  if (!normalized) return '';
  const stripped = normalized
    .replace(
      /^(?:(?:please|kindly|can you|could you)\s+)*(?:generate|create|make|render|produce|animate|build)\s+(?:(?:me\s+)?(?:an?\s+)?(?:short\s+|cinematic\s+|stunning\s+|futuristic\s+|hd\s+|ai\s+)?(?:video|short\s+clip|clip|reel|animation)\s+(?:of|about|for|on|showing|depicting)\s+)?/i,
      '',
    )
    .trim();
  return stripped || normalized;
}

export function sanitizeHexColor(candidate: unknown, fallback: string): string {
  if (typeof candidate !== 'string') return fallback;
  const trimmed = candidate.trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export function buildProceduralDirectorInstruction(): string {
  return `You are Vortex Cinema Director, designing a 10-second, 60fps HTML5 Canvas procedural animation tailored strictly to the user's prompt (in English, Hindi, or Hinglish).
Return a valid JSON script matching the schema so the procedural renderer brings the exact user scene to life!

STRICT CHOICES:
- "backdropType": one of "stadium" (sports, cricket, football, world cup, victory), "anime_dojo" (samurai, demon slayer, ninja, katana, martial arts), "cyber_city" (cyberpunk, neon street, racing cars, metropolis), "cosmos" (space, astronaut, rocket, planet, galaxy), "nature_wild" (lion, jungle, forest, mountains, wildlife), "ocean" (sea, ship, underwater, waves, dolphin), "stage_concert" (dance, DJ, music festival, party), "aerial_sky" (jet, dragon, eagle, skydiving, clouds).
- "subjectKind": one of "trophy_players" (athletes/team celebrating & lifting a trophy), "anime_swordsman" (warrior dashing & slashing), "cyber_vehicle" (futuristic car/bike speeding), "running_creature" (fast running animal/lion/horse/dog), "astronaut" (floating space explorer), "rocket" (launching spacecraft), "dancer" (energetic performer), "mecha" (giant mech/robot).
- "subjectCount": integer 1 to 5 (e.g. 3 for celebrating team, 1 for solo hero/rocket).
- "particleKind": one of "confetti", "embers", "rain_streaks", "star_dust", "petals", "lightning", "bubbles".
- "cameraMotion": one of "pan_zoom", "dolly_push", "orbit_sweep", "action_shake".
- "hasFireworks", "hasStadiumLights", "hasRain", "hasStars", "hasSpeedLines": booleans matching the scene.
- "hasCelestialBody": "moon", "sun", "planet", or "none".
- "palette": 10 valid #RRGGBB hex colors with rich contrast (keep "silhouette" dark #04060E - #141828).
- "subtitles": array of EXACTLY 3 short cinematic story captions (max 11 words each) matching the user's language (English if English prompt; Hinglish/Hindi if requested) covering Beginning, Climax, and Finale across 10 seconds.
- "narrationScript": one crisp, dramatic 2-sentence voiceover script (~22-32 words) matching the scene and subtitles.`;
}

export function inferSceneDefaultsFromPrompt(prompt: string): {
  backdropType: BackdropType;
  subjectKind: ForegroundSubjectKind;
  subjectCount: number;
  particleKind: ParticleKind;
  cameraMotion: CameraMotionKind;
  hasFireworks: boolean;
  hasStadiumLights: boolean;
  hasRain: boolean;
  hasStars: boolean;
  hasSpeedLines: boolean;
  hasCelestialBody: 'moon' | 'sun' | 'planet' | 'none';
  mood: string;
} {
  const p = prompt.toLowerCase();

  if (/\b(?:world\s*cup|cricket|football|soccer|trophy|champion|goal|stadium|match|ipl|victory|win)\b/i.test(p)) {
    return {
      backdropType: 'stadium',
      subjectKind: 'trophy_players',
      subjectCount: 3,
      particleKind: 'confetti',
      cameraMotion: 'dolly_push',
      hasFireworks: true,
      hasStadiumLights: true,
      hasRain: false,
      hasStars: true,
      hasSpeedLines: false,
      hasCelestialBody: 'moon',
      mood: 'Triumphant Stadium Victory',
    };
  }

  if (/\b(?:demon\s*slayer|tanjiro|rengoku|anime|samurai|katana|sword|ninja|shinobi|slash|breathing)\b/i.test(p)) {
    return {
      backdropType: 'anime_dojo',
      subjectKind: 'anime_swordsman',
      subjectCount: 1,
      particleKind: /\b(?:water|rain|mist)\b/i.test(p) ? 'rain_streaks' : 'embers',
      cameraMotion: 'action_shake',
      hasFireworks: false,
      hasStadiumLights: false,
      hasRain: /\b(?:rain|storm)\b/i.test(p),
      hasStars: true,
      hasSpeedLines: true,
      hasCelestialBody: 'moon',
      mood: 'High-Octane Anime Action',
    };
  }

  if (/\b(?:cyber|neon|city|tokyo|futuristic|car|bike|supercar|highway|drift|race|megacity)\b/i.test(p)) {
    return {
      backdropType: 'cyber_city',
      subjectKind: /\b(?:mecha|robot|gundam|titan)\b/i.test(p) ? 'mecha' : 'cyber_vehicle',
      subjectCount: 1,
      particleKind: /\b(?:rain|storm)\b/i.test(p) ? 'rain_streaks' : 'star_dust',
      cameraMotion: 'orbit_sweep',
      hasFireworks: false,
      hasStadiumLights: false,
      hasRain: /\b(?:rain|wet)\b/i.test(p),
      hasStars: true,
      hasSpeedLines: true,
      hasCelestialBody: 'moon',
      mood: 'Neon Kinetic Rush',
    };
  }

  if (/\b(?:rocket|launch|space|galaxy|astronaut|mars|moon|planet|cosmos|nebula|orbit)\b/i.test(p)) {
    return {
      backdropType: 'cosmos',
      subjectKind: /\b(?:astronaut|spacewalk)\b/i.test(p) ? 'astronaut' : 'rocket',
      subjectCount: 1,
      particleKind: 'star_dust',
      cameraMotion: 'pan_zoom',
      hasFireworks: false,
      hasStadiumLights: false,
      hasRain: false,
      hasStars: true,
      hasSpeedLines: !/\b(?:astronaut)\b/i.test(p),
      hasCelestialBody: 'planet',
      mood: 'Deep Space Odyssey',
    };
  }

  if (/\b(?:concert|dance|dancer|party|festival|dj|diwali|holi|celebrat|stage|music)\b/i.test(p)) {
    return {
      backdropType: 'stage_concert',
      subjectKind: 'dancer',
      subjectCount: 3,
      particleKind: 'confetti',
      cameraMotion: 'orbit_sweep',
      hasFireworks: true,
      hasStadiumLights: true,
      hasRain: false,
      hasStars: true,
      hasSpeedLines: false,
      hasCelestialBody: 'none',
      mood: 'Electric Festival Energy',
    };
  }

  if (/\b(?:ocean|sea|wave|ship|whale|shark|dolphin|underwater|boat|beach)\b/i.test(p)) {
    return {
      backdropType: 'ocean',
      subjectKind: 'running_creature',
      subjectCount: 1,
      particleKind: 'bubbles',
      cameraMotion: 'pan_zoom',
      hasFireworks: false,
      hasStadiumLights: false,
      hasRain: /\b(?:storm|rain)\b/i.test(p),
      hasStars: true,
      hasSpeedLines: false,
      hasCelestialBody: 'moon',
      mood: 'Oceanic Horizon Motion',
    };
  }

  if (/\b(?:lion|tiger|wolf|horse|dog|cheetah|jungle|forest|mountain|wild|run|sprint)\b/i.test(p)) {
    return {
      backdropType: 'nature_wild',
      subjectKind: 'running_creature',
      subjectCount: 1,
      particleKind: 'petals',
      cameraMotion: 'dolly_push',
      hasFireworks: false,
      hasStadiumLights: false,
      hasRain: /\b(?:rain)\b/i.test(p),
      hasStars: false,
      hasSpeedLines: true,
      hasCelestialBody: 'sun',
      mood: 'Untamed Horizon Sprint',
    };
  }

  return {
    backdropType: 'aerial_sky',
    subjectKind: 'anime_swordsman',
    subjectCount: 1,
    particleKind: 'star_dust',
    cameraMotion: 'pan_zoom',
    hasFireworks: false,
    hasStadiumLights: false,
    hasRain: false,
    hasStars: true,
    hasSpeedLines: true,
    hasCelestialBody: 'sun',
    mood: 'Cinematic Motion Sequence',
  };
}

function buildTitleFromTopic(topic: string): string {
  const words = topic.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean).slice(0, 6);
  if (words.length === 0) return 'Vortex Cinematic Scene';
  const joined = words.join(' ');
  return joined.charAt(0).toUpperCase() + joined.slice(1);
}

export function buildFallbackProceduralVideoSpec(
  rawPrompt: string,
  seed = Date.now(),
  requestedAspectRatio?: '16:9' | '9:16',
): ProceduralVideoSpec {
  const topic = cleanVideoTopicPrompt(rawPrompt) || rawPrompt.trim() || 'Cosmic Horizon Odyssey';
  const defaults = inferSceneDefaultsFromPrompt(topic);
  const palette = { ...DEFAULT_PALETTES[defaults.backdropType] };
  const title = buildTitleFromTopic(topic);
  const detectedRatio = resolveMediaAspectRatio(rawPrompt, '16:9');
  const aspectRatio: '16:9' | '9:16' =
    requestedAspectRatio || (detectedRatio === '9:16' ? '9:16' : '16:9');

  const subtitles: [ProceduralSubtitleBeat, ProceduralSubtitleBeat, ProceduralSubtitleBeat] =
    defaults.subjectKind === 'trophy_players'
      ? [
          { startSec: 0, endSec: 3.3, text: `${title} — the final whistle sparks euphoria.` },
          { startSec: 3.3, endSec: 6.7, text: 'Champions raise the golden trophy under blazing lights!' },
          { startSec: 6.7, endSec: 10, text: 'Fireworks paint the night sky for an unforgettable triumph.' },
        ]
      : defaults.subjectKind === 'anime_swordsman'
        ? [
            { startSec: 0, endSec: 3.3, text: `${title} — breath steadies in the stillness.` },
            { startSec: 3.3, endSec: 6.7, text: 'Blazing energy erupts along a lightning-fast dash!' },
            { startSec: 6.7, endSec: 10, text: 'One luminous slash carves cleanly through the night.' },
          ]
        : [
            { startSec: 0, endSec: 3.3, text: `${title} — the scene awakens in motion.` },
            { startSec: 3.3, endSec: 6.7, text: 'Momentum surges forward through glowing light and mist.' },
            { startSec: 6.7, endSec: 10, text: 'A breathtaking finale unfolds across the horizon.' },
          ];

  return {
    title,
    mood: defaults.mood,
    backdropType: defaults.backdropType,
    subjectKind: defaults.subjectKind,
    subjectCount: defaults.subjectCount,
    particleKind: defaults.particleKind,
    cameraMotion: defaults.cameraMotion,
    hasFireworks: defaults.hasFireworks,
    hasStadiumLights: defaults.hasStadiumLights,
    hasRain: defaults.hasRain,
    hasStars: defaults.hasStars,
    hasSpeedLines: defaults.hasSpeedLines,
    hasCelestialBody: defaults.hasCelestialBody,
    palette,
    subtitles,
    narrationScript: `${subtitles[0].text} ${subtitles[1].text} ${subtitles[2].text}`,
    seed,
    aspectRatio,
    negativePrompt: DEFAULT_MEDIA_NEGATIVE_PROMPT,
  };
}

export function parseProceduralVideoScript(
  rawJson: string,
  fallbackPrompt: string,
  seed = Date.now(),
  requestedAspectRatio?: '16:9' | '9:16',
): ProceduralVideoSpec {
  const fallback = buildFallbackProceduralVideoSpec(fallbackPrompt, seed, requestedAspectRatio);

  try {
    const cleaned = rawJson
      .trim()
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    const parsed = JSON.parse(cleaned) as Partial<ProceduralVideoSpec>;

    const backdropType = VALID_BACKDROPS.includes(parsed.backdropType as BackdropType)
      ? (parsed.backdropType as BackdropType)
      : fallback.backdropType;

    const subjectKind = VALID_SUBJECTS.includes(parsed.subjectKind as ForegroundSubjectKind)
      ? (parsed.subjectKind as ForegroundSubjectKind)
      : fallback.subjectKind;

    const particleKind = VALID_PARTICLES.includes(parsed.particleKind as ParticleKind)
      ? (parsed.particleKind as ParticleKind)
      : fallback.particleKind;

    const cameraMotion = VALID_CAMERAS.includes(parsed.cameraMotion as CameraMotionKind)
      ? (parsed.cameraMotion as CameraMotionKind)
      : fallback.cameraMotion;

    const rawCount = Number(parsed.subjectCount);
    const subjectCount = Number.isFinite(rawCount)
      ? Math.min(5, Math.max(1, Math.round(rawCount)))
      : fallback.subjectCount;

    const basePalette = DEFAULT_PALETTES[backdropType];
    const p = parsed.palette;
    const palette: ProceduralVideoPalette = {
      skyTop: sanitizeHexColor(p?.skyTop, basePalette.skyTop),
      skyBottom: sanitizeHexColor(p?.skyBottom, basePalette.skyBottom),
      horizonGlow: sanitizeHexColor(p?.horizonGlow, basePalette.horizonGlow),
      primary: sanitizeHexColor(p?.primary, basePalette.primary),
      secondary: sanitizeHexColor(p?.secondary, basePalette.secondary),
      accent: sanitizeHexColor(p?.accent, basePalette.accent),
      highlight: sanitizeHexColor(p?.highlight, basePalette.highlight),
      groundTop: sanitizeHexColor(p?.groundTop, basePalette.groundTop),
      groundBottom: sanitizeHexColor(p?.groundBottom, basePalette.groundBottom),
      silhouette: sanitizeHexColor(p?.silhouette, basePalette.silhouette),
    };

    const rawSubs = Array.isArray(parsed.subtitles) ? parsed.subtitles : [];
    const subTexts = [0, 1, 2].map((idx) => {
      const candidate = rawSubs[idx];
      const text =
        candidate && typeof candidate.text === 'string' && candidate.text.trim()
          ? candidate.text.trim().slice(0, 96)
          : fallback.subtitles[idx].text;
      return text;
    });

    const subtitles: [ProceduralSubtitleBeat, ProceduralSubtitleBeat, ProceduralSubtitleBeat] = [
      { startSec: 0, endSec: 3.3, text: subTexts[0] },
      { startSec: 3.3, endSec: 6.7, text: subTexts[1] },
      { startSec: 6.7, endSec: 10, text: subTexts[2] },
    ];

    const title =
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 64)
        : fallback.title;

    const mood =
      typeof parsed.mood === 'string' && parsed.mood.trim()
        ? parsed.mood.trim().slice(0, 48)
        : fallback.mood;

    const narrationScript =
      typeof parsed.narrationScript === 'string' && parsed.narrationScript.trim()
        ? parsed.narrationScript.trim().slice(0, 320)
        : `${subtitles[0].text} ${subtitles[1].text} ${subtitles[2].text}`;

    const celestial = parsed.hasCelestialBody;
    const hasCelestialBody =
      celestial === 'moon' || celestial === 'sun' || celestial === 'planet' || celestial === 'none'
        ? celestial
        : fallback.hasCelestialBody;

    return {
      title,
      mood,
      backdropType,
      subjectKind,
      subjectCount,
      particleKind,
      cameraMotion,
      hasFireworks:
        typeof parsed.hasFireworks === 'boolean' ? parsed.hasFireworks : fallback.hasFireworks,
      hasStadiumLights:
        typeof parsed.hasStadiumLights === 'boolean'
          ? parsed.hasStadiumLights
          : fallback.hasStadiumLights,
      hasRain: typeof parsed.hasRain === 'boolean' ? parsed.hasRain : fallback.hasRain,
      hasStars: typeof parsed.hasStars === 'boolean' ? parsed.hasStars : fallback.hasStars,
      hasSpeedLines:
        typeof parsed.hasSpeedLines === 'boolean' ? parsed.hasSpeedLines : fallback.hasSpeedLines,
      hasCelestialBody,
      palette,
      subtitles,
      narrationScript,
      seed,
      aspectRatio: fallback.aspectRatio,
      negativePrompt: DEFAULT_MEDIA_NEGATIVE_PROMPT,
    };
  } catch {
    return fallback;
  }
}

export interface ProceduralParticleSeed {
  id: number;
  baseX: number;
  baseY: number;
  speedX: number;
  speedY: number;
  size: number;
  phase: number;
  colorSlot: 0 | 1 | 2;
}

export function createProceduralParticles(
  count = 72,
  seed = 42,
  canvasWidth = PROCEDURAL_CANVAS_WIDTH,
  canvasHeight = PROCEDURAL_CANVAS_HEIGHT,
): ProceduralParticleSeed[] {
  const list: ProceduralParticleSeed[] = [];
  let s = Math.abs(Math.floor(seed)) || 42;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  for (let i = 0; i < count; i++) {
    list.push({
      id: i,
      baseX: rand() * canvasWidth,
      baseY: rand() * canvasHeight,
      speedX: (rand() - 0.5) * 160,
      speedY: 40 + rand() * 190,
      size: 2.2 + rand() * 5.2,
      phase: rand() * Math.PI * 2,
      colorSlot: (i % 3) as 0 | 1 | 2,
    });
  }
  return list;
}

export interface FireworkBurstState {
  cx: number;
  cy: number;
  age: number;
  colorSlot: 0 | 1 | 2;
  seedOffset: number;
}

export interface ProceduralFrameState {
  timeSec: number;
  progress: number;
  cameraZoom: number;
  cameraPanX: number;
  cameraPanY: number;
  shakeX: number;
  shakeY: number;
  subjectPrimaryX: number;
  subjectPrimaryY: number;
  actionIntensity: number;
  slashPulse: number;
  activeSubtitle: string;
  subtitleOpacity: number;
  fireworks: FireworkBurstState[];
}

export function getActiveSubtitleForTime(
  subtitles: ProceduralSubtitleBeat[],
  timeSec: number,
): { text: string; opacity: number } {
  const t = Math.max(0, Math.min(PROCEDURAL_VIDEO_DURATION_SEC, timeSec));
  for (let i = 0; i < subtitles.length; i++) {
    const beat = subtitles[i];
    const isLast = i === subtitles.length - 1;
    if (t >= beat.startSec && (t < beat.endSec || (isLast && t <= beat.endSec))) {
      const fadeIn = Math.min(1, (t - beat.startSec) / 0.35);
      const fadeOut = isLast ? 1 : Math.min(1, (beat.endSec - t) / 0.3);
      return {
        text: beat.text,
        opacity: Math.max(0, Math.min(1, Math.min(fadeIn, fadeOut))),
      };
    }
  }
  return { text: '', opacity: 0 };
}

export function sampleProceduralFrame(
  spec: ProceduralVideoSpec,
  rawTimeSec: number,
  canvasWidth = PROCEDURAL_CANVAS_WIDTH,
  canvasHeight = PROCEDURAL_CANVAS_HEIGHT,
): ProceduralFrameState {
  const timeSec = Math.max(0, Math.min(PROCEDURAL_VIDEO_DURATION_SEC, rawTimeSec));
  const progress = timeSec / PROCEDURAL_VIDEO_DURATION_SEC;
  const scaleX = canvasWidth / PROCEDURAL_CANVAS_WIDTH;
  const scaleY = canvasHeight / PROCEDURAL_CANVAS_HEIGHT;

  let cameraZoom = 1 + Math.sin(progress * Math.PI) * 0.08;
  let cameraPanX = (progress - 0.5) * -52 * scaleX;
  let cameraPanY = Math.sin(progress * Math.PI * 1.5) * -14 * scaleY;
  let shakeX = 0;
  let shakeY = 0;

  if (spec.cameraMotion === 'dolly_push') {
    cameraZoom = 1 + progress * 0.14;
    cameraPanX = Math.sin(progress * Math.PI) * -22 * scaleX;
  } else if (spec.cameraMotion === 'orbit_sweep') {
    cameraZoom = 1.03 + Math.sin(progress * Math.PI * 2) * 0.05;
    cameraPanX = Math.cos(progress * Math.PI) * 44 * scaleX;
  } else if (spec.cameraMotion === 'action_shake') {
    cameraZoom = 1.02 + Math.sin(progress * Math.PI) * 0.11;
    const climaxPulse = Math.max(0, 1 - Math.abs(timeSec - 6.4) / 1.1);
    shakeX = Math.sin(timeSec * 52) * 10 * climaxPulse;
    shakeY = Math.cos(timeSec * 44) * 7 * climaxPulse;
  }

  let subjectPrimaryX = canvasWidth * 0.5;
  let subjectPrimaryY = canvasHeight * 0.72;
  const actionIntensity = 0.45 + 0.55 * Math.sin(progress * Math.PI);
  const slashPulse =
    spec.subjectKind === 'anime_swordsman'
      ? Math.max(
          Math.exp(-Math.pow((timeSec - 3.6) / 0.55, 2)),
          Math.exp(-Math.pow((timeSec - 6.6) / 0.65, 2)),
        )
      : 0;

  if (spec.subjectKind === 'cyber_vehicle' || spec.subjectKind === 'running_creature') {
    subjectPrimaryX = (250 + progress * 760) * scaleX;
    subjectPrimaryY =
      canvasHeight * 0.75 + Math.abs(Math.sin(timeSec * 6.5)) * -18;
  } else if (spec.subjectKind === 'anime_swordsman') {
    subjectPrimaryX =
      (timeSec < 2.2
        ? 360
        : timeSec < 7.2
          ? 360 + ((timeSec - 2.2) / 5.0) * 520
          : 880) * scaleX;
    subjectPrimaryY =
      canvasHeight * 0.72 -
      Math.max(0, Math.sin(((timeSec - 2.2) / 5.0) * Math.PI)) * 90 * scaleY;
  } else if (spec.subjectKind === 'rocket') {
    subjectPrimaryX = canvasWidth * 0.5 + Math.sin(timeSec * 14) * 4;
    subjectPrimaryY =
      canvasHeight * 0.76 - Math.pow(progress, 1.45) * 440 * scaleY;
  } else if (spec.subjectKind === 'astronaut') {
    subjectPrimaryX = (360 + progress * 460) * scaleX;
    subjectPrimaryY = 340 * scaleY + Math.sin(timeSec * 1.9) * 38;
  }

  const fireworks: FireworkBurstState[] = [];
  if (spec.hasFireworks) {
    const schedule = [
      { start: 0.4, cx: 240, cy: 190, color: 0 as const },
      { start: 1.5, cx: 960, cy: 170, color: 1 as const },
      { start: 2.7, cx: 520, cy: 145, color: 2 as const },
      { start: 4.1, cx: 1050, cy: 220, color: 0 as const },
      { start: 5.3, cx: 340, cy: 160, color: 1 as const },
      { start: 6.5, cx: 760, cy: 150, color: 2 as const },
      { start: 7.7, cx: 210, cy: 210, color: 0 as const },
      { start: 8.7, cx: 880, cy: 180, color: 1 as const },
    ];
    for (let i = 0; i < schedule.length; i++) {
      const fw = schedule[i];
      const age = (timeSec - fw.start) % 3.2;
      if (timeSec >= fw.start && age >= 0 && age <= 1.65) {
        fireworks.push({
          cx: fw.cx * scaleX,
          cy: fw.cy * scaleY,
          age,
          colorSlot: fw.color,
          seedOffset: i * 17,
        });
      }
    }
  }

  const sub = getActiveSubtitleForTime(spec.subtitles, timeSec);

  return {
    timeSec,
    progress,
    cameraZoom,
    cameraPanX,
    cameraPanY,
    shakeX,
    shakeY,
    subjectPrimaryX,
    subjectPrimaryY,
    actionIntensity,
    slashPulse,
    activeSubtitle: sub.text,
    subtitleOpacity: sub.opacity,
    fireworks,
  };
}

export function formatVideoClock(seconds: number): string {
  const safe = Math.max(0, Math.min(PROCEDURAL_VIDEO_DURATION_SEC, Math.floor(seconds + 0.001)));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function pickSupportedWebmMimeType(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return 'video/webm';
  }
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}
