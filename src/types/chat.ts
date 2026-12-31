import type { StudySessionSnapshot } from './study';
import type { CodeSessionSnapshot } from './code';
import type { AppBuilderSessionSnapshot } from './appBuilder';
import type { CinemaSceneSpec } from '../utils/cinemaCanvas';

export type VortexMode = 'chat' | 'image' | 'video';

export type ResponseLengthMode = 'short' | 'medium' | 'brief';

export type MediaAspectRatio = '16:9' | '9:16' | '1:1';

export type BackdropType =
  | 'stadium'
  | 'anime_dojo'
  | 'cyber_city'
  | 'cosmos'
  | 'nature_wild'
  | 'ocean'
  | 'stage_concert'
  | 'aerial_sky';

export type ForegroundSubjectKind =
  | 'trophy_players'
  | 'anime_swordsman'
  | 'cyber_vehicle'
  | 'running_creature'
  | 'astronaut'
  | 'rocket'
  | 'dancer'
  | 'mecha';

export type ParticleKind =
  | 'confetti'
  | 'embers'
  | 'rain_streaks'
  | 'star_dust'
  | 'petals'
  | 'lightning'
  | 'bubbles';

export type CameraMotionKind = 'pan_zoom' | 'dolly_push' | 'orbit_sweep' | 'action_shake';

export interface ProceduralVideoPalette {
  skyTop: string;
  skyBottom: string;
  horizonGlow: string;
  primary: string;
  secondary: string;
  accent: string;
  highlight: string;
  groundTop: string;
  groundBottom: string;
  silhouette: string;
}

export interface ProceduralSubtitleBeat {
  startSec: number;
  endSec: number;
  text: string;
}

export interface ProceduralVideoSpec {
  title: string;
  mood: string;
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
  palette: ProceduralVideoPalette;
  subtitles: [ProceduralSubtitleBeat, ProceduralSubtitleBeat, ProceduralSubtitleBeat];
  narrationScript: string;
  seed: number;
  aspectRatio?: '16:9' | '9:16';
  negativePrompt?: string;
}

export type SpacePreference = 'undecided' | 'keep' | 'clean';

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  base64Data?: string;
  previewUrl?: string;
  textContent?: string;
  kind: 'image' | 'file';
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export type GroundingVerificationMode = 'google_search' | 'live_fallback' | 'offline';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  attachments?: AttachmentItem[];
  generatedImageUrl?: string;
  originalImageUrl?: string;
  fallbackImageUrl?: string;
  enhancedPrompt?: string;
  negativePrompt?: string;
  aspectRatio?: MediaAspectRatio;
  imageSeed?: number;
  imageProgressText?: string;
  imageEngine?: 'openai' | 'flux' | 'gemini' | 'horde' | 'gemini-svg';
  proceduralVideo?: ProceduralVideoSpec;
  cinemaScene?: CinemaSceneSpec;
  generatedVideoUrl?: string;
  animatedPhotoUrl?: string;
  animatedPhotoMotion?: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'orbit';
  videoEngineLabel?: string;
  videoProgressText?: string;
  sources?: GroundingSource[];
  isError?: boolean;
  mode?: VortexMode;
  responseLength?: ResponseLengthMode;
  isLiveSearch?: boolean;
  liveStatusText?: string;
  groundingMode?: GroundingVerificationMode;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  spacePreference?: SpacePreference;
  kind?: 'chat' | 'study' | 'code' | 'app';
  studySnapshot?: StudySessionSnapshot;
  codeSnapshot?: CodeSessionSnapshot;
  appSnapshot?: AppBuilderSessionSnapshot;
}

export interface SseEvent {
  type: 'delta' | 'sources' | 'status' | 'verification' | 'done' | 'error';
  text?: string;
  sources?: GroundingSource[];
  groundingMode?: GroundingVerificationMode;
  error?: string;
  code?: number | string;
}
