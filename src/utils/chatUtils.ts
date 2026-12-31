import type {
  ChatMessage,
  ChatSession,
  GroundingSource,
  MediaAspectRatio,
  SpacePreference,
  SseEvent,
} from '../types/chat';

const IMAGE_INTENT_PATTERNS = [
  /^(?:(?:hey|hi|hello|yo|bro|bhai|yaar|yr|vortex|please|pls|plz|kindly|just|now|can\s+(?:you|u)|could\s+(?:you|u)|would\s+(?:you|u))\s+)*(?:draw|paint|sketch|illustrate|render|visualize|imagine)\b/i,
  /\b(?:generate|genrate|gnerate|generat|gen|create|crete|craete|make|mak|design|produce|imagine|craft|build|draw|paint|sketch)\s+(?!(?:an?\s+|me\s+an?\s+)?(?:app|website|site|webpage|page|component|script|code|function|program|api|backend|server|database|quiz|flashcards|notes|summary|essay|story|poem|email|letter|list|table|plan|roadmap|schedule|routine|recipe|slide|presentation|video|videos|vid|vdio|vedio|clip|clips|reel|reels|movie|animation)\b)(?:[a-z0-9':-]+\s+){0,6}(?:ai\s+)?(?:image|images|img|imgs|imge|iamge|picture|pictures|pictur|pictr|photo|photos|phto|foto|photograph|pic|pics|pik|portrait|illustration|artwork|art|drawing|sketch|painting|poster|wallpaper|logo|logos|icon|sticker|mascot|emblem|badge|cover|flyer|graphic|diagram|infographic|concept\s+art|avatar|dp|pfp|selfie|headshot|cartoon|anime|meme|render|scene|thumbnail|banner)\b(?!\s*(?:gallery|uploader|upload|viewer|editor|picker|slider|carousel|component|library|api|format|compression|processing|recognition|detection|classifier|model|tutorial|guide|generator|app|website|page))/i,
  /\b(?:show|send|give)\s+me\s+(?:[a-z0-9':-]+\s+){0,5}(?:image|images|img|imge|iamge|picture|pictur|photo|phto|foto|photograph|pic|pik|wallpaper|logo|poster|artwork|drawing|painting|cartoon|anime|illustration|icon|avatar|dp|pfp|banner|thumbnail)\s+(?:of|for)\b/i,
  /\b(?:image|img|imge|iamge|picture|pictur|photo|phto|foto|photograph|pic|pik|artwork|illustration|drawing|painting|cartoon|anime|wallpaper|logo|poster|thumbnail|banner|icon|dp|pfp)\s+(?:of|for)\b/i,
  /^(?!.*\b(?:what|how|why|when|where|who|which|explain|define|describe|summarize|compare|tutorial|guide|format|size|resolution|quality|ratio|upload|uploader|gallery|viewer|editor|picker|slider|carousel|component|library|api|code|script|html|css|react|python|compression|processing|recognition|detection|classifier|model|metadata|exif|file|error|bug|issue|fix|solve|read|translate|transcribe|analyze|analyse|in\s+canva|in\s+photoshop|in\s+figma)\b)(?!(?:this|that|the|my|your|his|her|our|their|a|an|one)\s+)(?:[a-z0-9'.-]+\s+){1,6}(?:image|img|imge|iamge|photo|phto|foto|photograph|pic|pik|portrait|wallpaper|logo|poster|thumbnail|banner|drawing|sketch|painting|cartoon|anime|artwork|avatar|dp|pfp)\s*[.!?]*$/i,
  /(?:तस्वीर|चित्र|इमेज|फोटो|वॉलपेपर|लोगो|पोस्टर)\s*(?:बनाओ|बनाएं|जनरेट|दिखाओ|करो)/i,
  /\b(?:ek\s+|meri\s+|koi\s+)?(?:[a-z0-9\s]{0,36}\s+)?(?:image|img|photo|foto|pic|tasveer|wallpaper|logo|art|poster|banner|thumbnail|drawing|dp|cartoon|anime)\s+(?:banao|banado|bana\s+do|generate\s+karo|dikhao|create\s+karo)\b/i,
  /\b(?:banao|banado|bana\s+do)\s+(?:ek\s+)?(?:image|img|photo|foto|pic|tasveer|wallpaper|logo|art|poster|banner|thumbnail|drawing|dp|cartoon|anime)\b/i,
];

const NON_IMAGE_EXPLANATION_PATTERN =
  /^(?:explain|what\s+(?:is|are|was|were)|how\s+(?:to|does|do|can|did)|why\s+(?:does|do|is|are)|define|summarize|compare|list|describe|solve|read|transcribe|translate|identify|analyze|analyse)\b/i;

const IMAGE_EDIT_INTENT_PATTERNS = [
  /^(?:(?:hey|hi|hello|yo|bro|bhai|yaar|yr|vortex|please|pls|plz|kindly|just|now|can\s+(?:you|u)|could\s+(?:you|u)|would\s+(?:you|u))\s+)*(?:edit|modify|restyle|retouch|transform|remake|recreate|photoshop|enhance|colorize|stylize|cartoonify|cartoonize|convert|turn)\b/i,
  /\b(?:edit|modify|restyle|retouch|transform|change|replace|swap|remove|erase|delete)\s+(?:this|the|my|his|her|its)?\s*(?:photo|image|img|pic|pik|picture|portrait|background|sky|outfit|clothes|dress|shirt|hair|face|lighting|style|scene|weather|color|colour)\b/i,
  /\b(?:change|replace|swap|switch)\s+(?:the\s+|my\s+|its\s+)?(?:background|bg|backdrop|sky|scene|outfit|clothes|shirt|dress|jacket|hair|style)\s+(?:to|into|with|for)\b/i,
  /\b(?:add|put|place|give|wear)\s+(?:a|an|some|the|me|him|her|them|it)?\s*[a-z0-9\s-]{1,30}?(?:sunglasses|glasses|shades|hat|cap|crown|suit|jacket|helmet|beard|mustache|snow|rain|fire|wings|neon|halo|background|effect|filter)\b/i,
  /\b(?:make|turn|convert)\s+(?:it|this|me|him|her|them|the\s+(?:photo|image|img|pic|portrait))\s+(?:look\s+like\s+|into\s+)?(?:a\s+|an\s+)?(?:cyberpunk|anime|cartoon|ghibli|pixar|oil\s+painting|watercolor|pencil\s+sketch|3d\s+render|cinematic|vintage|retro|futuristic|noir|snowy|winter|beach|space|royalty|superhero)\b/i,
  /\b(?:make|turn)\s+(?:the|this|my|its)\s+(?:background|bg|sky|photo|image|img|pic|picture|portrait|hair|clothes|outfit|shirt|dress|jacket|lighting|colou?rs?|scene|weather)\b/i,
  /\b(?:remove|erase)\s+(?:the\s+)?[a-z0-9\s-]{1,28}\b/i,
  /\b(?:in|into)\s+(?:a|an)?\s*(?:cyberpunk|anime|ghibli|cartoon|sketch|oil\s+painting|snowy|winter|neon|futuristic)\s*(?:style|aesthetic|look|theme|setting|world|background)\b/i,
  /\b(?:badlo|badal\s+do|badal\s+de|edit\s+karo|change\s+karo|change\s+kar\s+do|laga\s+do|lagao|hata\s+do|hatao|pehna\s+do|pehnado|restyle\s+karo|banao)\b/i,
  /(?:बदलो|बदल\s*दो|एडिट\s*करो|लगा\s*दो|हटा\s*दो|हटाओ)/i,
];

const ANALYTICAL_VISION_QUESTION_PATTERN =
  /^(?:what|why|how|when|where|who|which|explain|summarize|describe|read|transcribe|translate|solve|calculate|debug|list|identify)\b/i;

export function detectImageEditIntent(
  prompt: string,
  hasImageAttachment: boolean,
  imageModeActive: boolean,
): boolean {
  if (!hasImageAttachment) return false;
  if (imageModeActive) return true;
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (
    ANALYTICAL_VISION_QUESTION_PATTERN.test(trimmed) &&
    !/\b(?:edit|modify|restyle|make\s+it|add\s+|remove\s+|change\s+(?:the\s+)?background)\b/i.test(
      trimmed,
    )
  ) {
    return false;
  }
  return (
    IMAGE_EDIT_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed)) ||
    (!NON_IMAGE_EXPLANATION_PATTERN.test(trimmed) &&
      IMAGE_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed)))
  );
}

const VIDEO_INTENT_PATTERNS = [
  /^(?:(?:hey|hi|hello|yo|bro|bhai|yaar|yr|vortex|please|pls|plz|kindly|just|now|can\s+(?:you|u)|could\s+(?:you|u)|would\s+(?:you|u))\s+)*(?:animate|animte)\b/i,
  /\b(?:generate|genrate|gnerate|gen|create|crete|craete|make|mak|render|produce|animate|animte|build|craft)\s+(?!(?:an?\s+|me\s+an?\s+)?(?:app|website|site|webpage|page|component|script|code|function|program|api|backend|server|database|summary|essay|notes|plan|tutorial|guide)\b)(?:[a-z0-9':-]+\s+){0,6}(?:ai\s+|3d\s+|2d\s+)?(?:video|videos|vid|vdio|vedio|vidio|short\s+clip|clip|clips|movie|animation|animtion|reel|reels)\b(?!\s*(?:player|editor|compressor|codec|compression|uploader|upload|downloader|gallery|library|streaming|platform|tutorial|guide|script|summary|transcript|generator|app|website|page))/i,
  /\b(?:show|send|give)\s+me\s+(?:[a-z0-9':-]+\s+){0,5}(?:video|videos|vid|vdio|vedio|short\s+clip|clip|animation|animtion|reel)\s+(?:of|about|for|on|showing)\b/i,
  /\b(?:video|vid|vdio|vedio|short\s+clip|clip|reel|animation|animtion)\s+(?:of|about|for|on|showing)\b/i,
  /\b(?:bring|turn|make)\s+(?:this|the|my)\s+(?:photo|pic|picture|image|img)\s+(?:to\s+life|move|animated|into\s+a\s+video|into\s+an?\s+animation)\b/i,
  /\b(?:ek\s+)?(?:[a-z0-9\s]{0,36}\s+)?(?:video|vid|vdio|vedio|clip|reel|animation|movie)\s+(?:banao|banado|bana\s+do|generate\s+karo|create\s+karo|dikhao)\b/i,
  /(?:वीडियो|क्लिप|रील|एनीमेशन)\s*(?:बनाओ|बनाएं|जनरेट|दिखाओ|करो)/i,
  /\b(?:banao|banado|bana\s+do)\s+(?:ek\s+)?(?:video|vid|vdio|vedio|clip|reel|animation|movie)\b/i,
];

const ANIMATE_PHOTO_INTENT_PATTERNS = [
  /^(?:(?:hey|hi|hello|vortex|please|pls|plz|kindly|can\s+(?:you|u)|could\s+(?:you|u))\s+)*(?:animate|animte)\b/i,
  /\b(?:animate|animte)\s+(?:this|the|my)?\s*(?:photo|pic|picture|image|img|portrait|it)\b/i,
  /\b(?:turn|make|convert)\s+(?:this|the|my|it)\s*(?:photo|pic|picture|image|img)?\s*(?:into\s+a\s+video|into\s+an?\s+animation|come\s+to\s+life|move)\b/i,
  /\b(?:bring\s+(?:this|the|my)\s+(?:photo|pic|picture|image|img)\s+to\s+life)\b/i,
  /\b(?:is\s+(?:photo|pic|image)\s+ko\s+animate\s+karo|video\s+banao|hila\s+do)\b/i,
];

const NON_VIDEO_EXPLANATION_PATTERN =
  /^(?:explain|what\s+(?:is|are|was|were)|how\s+(?:to|does|do|can|did)|why\s+(?:does|do|is|are)|define|summarize|compare|list)\b/i;

export function detectAnimatePhotoIntent(
  prompt: string,
  hasImageAttachment: boolean,
): boolean {
  if (!hasImageAttachment) return false;
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (NON_VIDEO_EXPLANATION_PATTERN.test(trimmed)) return false;
  return ANIMATE_PHOTO_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function detectVideoIntent(prompt: string, videoModeActive: boolean): boolean {
  if (videoModeActive) return true;
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (NON_VIDEO_EXPLANATION_PATTERN.test(trimmed)) {
    return false;
  }
  return VIDEO_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function cleanExactVideoPrompt(rawPrompt: string): string {
  const normalized = rawPrompt
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
  if (!normalized) return '';
  const stripped = normalized
    .replace(
      /^(?:(?:hey|hi|hello|yo|bro|bhai|vortex|please|pls|plz|kindly|can\s+(?:you|u)|could\s+(?:you|u)|would\s+(?:you|u))\s+)*/i,
      '',
    )
    .replace(
      /^(?:generate|genrate|gnerate|gen|create|crete|craete|make|mak|render|produce|animate|animte|build|craft|show|send|give)\s+(?:me\s+)?(?:(?:an?|the|this|my)\s+)?(?:(?:short|long|cinematic|stunning|futuristic|hd|4k|8k|ai|3d|2d|realistic|cool)\s+)*(?:video|videos|vid|vdio|vedio|short\s+clip|clip|clips|reel|reels|animation|animtion|movie|photo|pic|image|img)?\s*(?:(?:of|about|for|on|showing|depicting|with)\s+)?/i,
      '',
    )
    .replace(/^(?:ek|koi)\s+/i, '')
    .replace(
      /\s+(?:ka|ki|ke)?\s*(?:video|vid|vdio|vedio|clip|reel|animation|movie)\s*(?:banao|banado|bana\s+do|generate\s+karo|create\s+karo|dikhao)\s*[.!?]*$/i,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
  return stripped || normalized;
}

export function detectImageIntent(prompt: string, imageModeActive: boolean): boolean {
  if (imageModeActive) return true;
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (NON_IMAGE_EXPLANATION_PATTERN.test(trimmed)) {
    return false;
  }
  return IMAGE_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed));
}

export function generateImageSeed(excludeSeed?: number): number {
  let seed = Math.floor(100000 + Math.random() * 899999999);
  if (excludeSeed !== undefined && seed === excludeSeed) {
    seed += 1;
  }
  return seed;
}

export function cleanExactImagePrompt(rawPrompt: string): string {
  const normalized = rawPrompt
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
  if (!normalized) return '';

  const stripped = normalized
    .replace(
      /^(?:(?:please|kindly|can you|could you)\s+)*(?:generate|create|make|draw|paint|sketch|render|illustrate|design|produce|visualize)\s+(?:(?:me\s+)?(?:an?\s+)?(?:stunning\s+|futuristic\s+|realistic\s+|ultra[\s-]hd\s+|hd\s+)?(?:ai\s+)?(?:image|picture|photo|photograph|portrait|artwork|illustration|wallpaper|concept\s+art|avatar|render|scene)\s+(?:of|for|showing|depicting)\s+)?/i,
      '',
    )
    .trim();

  return stripped || normalized;
}

export const DEFAULT_MEDIA_NEGATIVE_PROMPT =
  'blurry, distorted, flickering, low quality, deformed, watermark, shaky';

export function resolveMediaAspectRatio(
  prompt: string,
  defaultRatio: MediaAspectRatio = '16:9',
): MediaAspectRatio {
  const lower = prompt.toLowerCase();
  if (
    /\b(?:9\s*:\s*16|vertical|portrait|reels?|youtube\s*shorts?|shorts|tiktok|phone\s*wallpaper|mobile\s*wallpaper|story\s*format)\b/i.test(
      lower,
    )
  ) {
    return '9:16';
  }
  if (
    /\b(?:16\s*:\s*9|widescreen|landscape|horizontal|cinema(?:tic)?\s*frame|youtube\s*(?:banner|video|thumbnail)|desktop\s*wallpaper)\b/i.test(
      lower,
    )
  ) {
    return '16:9';
  }
  if (/\b(?:1\s*:\s*1|square|profile\s*pic(?:ture)?|avatar|logo|icon|dp)\b/i.test(lower)) {
    return '1:1';
  }
  return defaultRatio;
}

export function getHordeDimensionsForAspect(aspectRatio: MediaAspectRatio): {
  width: number;
  height: number;
} {
  if (aspectRatio === '16:9') {
    return { width: 640, height: 384 };
  }
  if (aspectRatio === '9:16') {
    return { width: 384, height: 640 };
  }
  return { width: 512, height: 512 };
}

export function deriveChatTitle(prompt: string, maxLength = 42): string {
  const normalized = prompt.replace(/\s+/g, ' ').trim();
  if (!normalized) return 'New Vortex Chat';
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1).trimEnd()}…`;
}

export interface RawGroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

export function extractGroundingSources(
  chunks: RawGroundingChunk[] | undefined | null,
): GroundingSource[] {
  if (!Array.isArray(chunks)) return [];
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri?.trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    let fallbackTitle = uri;
    try {
      fallbackTitle = new URL(uri).hostname.replace(/^www\./, '');
    } catch {
      // Keep raw uri as title if URL parsing fails
    }
    sources.push({
      uri,
      title: chunk?.web?.title?.trim() || fallbackTitle,
    });
  }
  return sources;
}

export function mergeGroundingSources(
  existing: GroundingSource[],
  incoming: GroundingSource[],
): GroundingSource[] {
  const seen = new Set(existing.map((s) => s.uri));
  const merged = [...existing];
  for (const item of incoming) {
    if (!seen.has(item.uri)) {
      seen.add(item.uri);
      merged.push(item);
    }
  }
  return merged;
}

export function parseSseBuffer(
  incomingChunk: string,
  previousRemainder = '',
): { events: SseEvent[]; remainder: string } {
  const combined = previousRemainder + incomingChunk;
  const lines = combined.split(/\r?\n/);
  const remainder = lines.pop() ?? '';
  const events: SseEvent[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const payload = trimmed.slice(5).trim();
    if (!payload) continue;
    try {
      const parsed = JSON.parse(payload) as SseEvent;
      if (parsed && typeof parsed.type === 'string') {
        events.push(parsed);
      }
    } catch {
      // Ignore incomplete or malformed JSON lines
    }
  }

  return { events, remainder };
}

export function createNewSession(
  id: string,
  title = 'New Vortex Chat',
  now = Date.now(),
  spacePreference: SpacePreference = 'undecided',
): ChatSession {
  return {
    id,
    title,
    createdAt: now,
    updatedAt: now,
    messages: [],
    spacePreference,
  };
}

export function setSessionSpacePreference(
  sessions: ChatSession[],
  sessionId: string,
  preference: SpacePreference,
): ChatSession[] {
  return sessions.map((session) =>
    session.id === sessionId ? { ...session, spacePreference: preference } : session,
  );
}

const KEEP_3D_REPLY_PATTERN =
  /^(?:yes|yeah|yep|yup|sure|ok|okay|haan|ha|han|ji|ji\s+haan|keep|keep\s+it|keep\s+3d|keep\s+3d\s+space|yes\s+keep\s+3d\s+space|yes\s+keep\s+it|3d\s+on|on)$/i;

const CLEAN_DARK_REPLY_PATTERN =
  /^(?:no|nope|nah|nahi|na|no\s+thanks|off|turn\s+off|pause|stop|clean|clean\s+dark\s+mode|dark\s+mode|no\s+clean\s+dark\s+mode)$/i;

export function detectSpacePreferenceReply(prompt: string): 'keep' | 'clean' | null {
  const normalized = prompt
    .trim()
    .replace(/[.!?,।]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return null;
  if (KEEP_3D_REPLY_PATTERN.test(normalized)) return 'keep';
  if (CLEAN_DARK_REPLY_PATTERN.test(normalized)) return 'clean';
  return null;
}

export function upsertMessageInSessions(
  sessions: ChatSession[],
  sessionId: string,
  message: ChatMessage,
  now = Date.now(),
): ChatSession[] {
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    const exists = session.messages.some((m) => m.id === message.id);
    const messages = exists
      ? session.messages.map((m) => (m.id === message.id ? message : m))
      : [...session.messages, message];
    const shouldUpdateTitle =
      session.messages.length === 0 &&
      message.role === 'user' &&
      (session.title === 'New Vortex Chat' || !session.title.trim());

    return {
      ...session,
      title: shouldUpdateTitle ? deriveChatTitle(message.content || 'Attachment analysis') : session.title,
      updatedAt: now,
      messages,
    };
  });
}

export function renameSessionById(
  sessions: ChatSession[],
  sessionId: string,
  newTitle: string,
): ChatSession[] {
  const trimmed = newTitle.trim();
  if (!trimmed) return sessions;
  return sessions.map((session) =>
    session.id === sessionId ? { ...session, title: trimmed } : session,
  );
}

export function deleteSessionById(sessions: ChatSession[], sessionId: string): ChatSession[] {
  return sessions.filter((session) => session.id !== sessionId);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.h',
  '.hpp',
  '.cs',
  '.go',
  '.rs',
  '.rb',
  '.php',
  '.swift',
  '.kt',
  '.json',
  '.yaml',
  '.yml',
  '.toml',
  '.xml',
  '.html',
  '.css',
  '.scss',
  '.sql',
  '.sh',
  '.bash',
  '.csv',
  '.env',
]);

export function isTextCodeFile(filename: string, mimeType: string): boolean {
  if (mimeType.startsWith('text/')) return true;
  if (mimeType === 'application/json' || mimeType === 'application/javascript') return true;
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx === -1) return false;
  return TEXT_EXTENSIONS.has(filename.slice(dotIdx).toLowerCase());
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' Code snippet omitted. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/[^\s)>\]]+/gi, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>-]{1,3}/g, ' ')
    .replace(/\|/g, ' ')
    .replace(/[\uFE0E\uFE0F\u200D\u20E3]/g, '')
    .replace(/\p{Extended_Pictographic}/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const LIVE_SEARCH_INTENT_PATTERNS: RegExp[] = [
  // Air quality, weather, forecast
  /\b(?:aqi|air\s+quality(?:\s+index)?|pm\s*2\.?5|pm\s*10|pollution|smog|weather|temperature|forecast|humidity|heatwave|rain\s+forecast|monsoon|mausam)\b/i,
  /(?:मौसम|प्रदूषण|ताज़ा\s*खबर|ताजा\s*खबर|समाचार|लाइव\s*स्कोर)/i,
  // Current dates, times, right now, latest
  /\b(?:today(?:['’]s)?\s+(?:date|news|weather|aqi|headlines|match|score|price|updates?)|current\s+(?:date|time|year|month|day|aqi|weather|price|president|prime\s+minister|pm|cm|ceo|chief\s+minister|governor|standing|score)|what\s+(?:date|day)\s+is\s+(?:it|today)|aaj\s+ki\s+(?:tarikh|date|news|khabar)|aaj\s+kya\s+date|right\s+now|as\s+of\s+today|latest|breaking\s+news|trending\s+updates?|live\s+(?:score|updates?|news|match|tracking))\b/i,
  // News, recent events
  /\b(?:news|headlines|recent\s+events|what\s+happened\s+(?:today|yesterday|recently|this\s+week)|this\s+(?:week|month|year)(?:['’]s)?\s+news|khabar)\b/i,
  // Sports & live scores (cricket, football, leagues)
  /\b(?:live\s+score|match\s+score|cricket(?:\s+score|\s+match|\s+update)?|cricbuzz|espncricinfo|scoreboard|scorecard|who\s+won|points\s+table|standings|ipl|wpl|bgt|asia\s+cup|champions\s+trophy|world\s+cup|champions\s+league|premier\s+league|nba|nfl|f1|formula\s*1|t20|odi|test\s+match|match\s+today|aaj\s+ka\s+match|match\s+ka\s+score|football\s+score|tennis\s+score|(?:ind|india|aus|australia|eng|england|pak|pakistan|sa|nz|wi|sl|ban|afg)\s+vs\s+(?:ind|india|aus|australia|eng|england|pak|pakistan|sa|nz|wi|sl|ban|afg))\b/i,
  // Markets, stocks, crypto, currency, gold/fuel
  /\b(?:stock\s+price|share\s+price|market\s+cap|nifty\s*50|sensex|nasdaq|dow\s+jones|s&p\s*500|bitcoin|btc|eth|ethereum|crypto\s+price|gold\s+price|silver\s+price|petrol\s+price|diesel\s+price|exchange\s+rate|usd\s+to\s+inr|inr\s+to\s+usd)\b/i,
  // Movies, releases, exams, results, current officeholders
  /\b(?:movie\s+release|release\s+date|box\s+office|exam\s+date|admit\s+card|result\s+date|jee\s+main|neet|upsc|cbse|who\s+is\s+the\s+(?:current\s+)?(?:president|prime\s+minister|pm|cm|ceo|chief\s+minister|chancellor|king|mayor|governor))\b/i,
];

export function detectLiveSearchIntent(prompt: string, webSearchEnabled: boolean): boolean {
  if (webSearchEnabled) return true;
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  return LIVE_SEARCH_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed));
}

const NON_REALTIME_VOCAB_OR_CODE_PATTERN =
  /^(?:what\s+(?:does|is\s+the\s+meaning\s+of|are\s+synonyms\s+for)|define|meaning\s+of|explain\s+(?:the\s+(?:word|term|concept|code|function|algorithm))|write\s+(?:a|an|some)?\s*(?:code|program|function|script|sql|html|css)|debug|fix\s+(?:this|my)\s+code)\b/i;

const EXTRA_REALTIME_PATTERNS: RegExp[] = [
  /\b(?:202[5-9]|this\s+morning|tonight|yesterday|won\s+(?:the|last)|winner\s+of|current\s+(?:price|rate|value|score|status)|price\s+of|near\s+me)\b/i,
];

export function detectRealTimeQuery(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  if (LIVE_SEARCH_INTENT_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return true;
  }
  if (NON_REALTIME_VOCAB_OR_CODE_PATTERN.test(trimmed)) {
    return false;
  }
  return EXTRA_REALTIME_PATTERNS.some((pattern) => pattern.test(trimmed));
}

const ACADEMIC_STUDY_PATTERNS: RegExp[] = [
  /\b(?:ncert|cbse|icse|isc|state\s*board|up\s*board|bihar\s*board|rbse|maharashtra\s*board|syllabus|textbook|curriculum|chapter\s*\d+|ch\.?\s*\d+|unit\s*\d+)\b/i,
  /\b(?:class\s*(?:[1-9]|1[0-2]|ix|x|xi|xii)|grade\s*(?:[1-9]|1[0-2])|std\s*(?:[1-9]|1[0-2])|kaksha\s*(?:[1-9]|1[0-2])|nursery|lkg|ukg)\b/i,
  /\b(?:upsc|jee|neet|cuet|ssc|nda|cds|gate|board\s*exam|sample\s*paper|previous\s*year\s*question|pyq|mcq|numericals?)\b/i,
  /\b(?:sst|social\s*science|physics|chemistry|biology|maths?|mathematics|algebra|trigonometry|calculus|geometry|polynomials?|quadratic|thermodynamics|electrostatics|kinematics|ohm'?s\s*law|newton'?s\s*law|photosynthesis|periodic\s*table|stoichiometry|chemical\s*(?:equation|reaction)|organic\s*chemistry|inorganic|cell\s*division|mitosis|meiosis)\b/i,
  /\b(?:history|geography|polity|civics|economics|constitution|fundamental\s*rights|amendment|article\s*\d+|french\s*revolution|industrial\s*revolution|world\s*war|revolt\s*of\s*1857|independence\s*act|treaty\s*of|dynasty|empire|mughal|maurya)\b/i,
  /\b(?:formula(?:e|s)?|theorem|derivation|define|definition\s+of|prove\s+that|calculate|find\s+the\s+value|solve\s+for|si\s+unit|padhai|padhaai|adhyay|paath|notes?\s+(?:for|of|on|banao|do|de\s*do))\b/i,
  /\b(?:when\s+(?:was|did)|in\s+which\s+year|date\s+of|kab\s+(?:hua|hui|tha|thi)|kis\s+saal)\b/i,
];

export function detectAcademicStudyQuery(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed) return false;
  return ACADEMIC_STUDY_PATTERNS.some((pattern) => pattern.test(trimmed));
}

const CASUAL_CONVERSATION_PATTERN =
  /^(?:hi|hello|hey|namaste|good\s*(?:morning|afternoon|evening|night)|how\s+are\s+you|what'?s\s+up|thanks|thank\s+you|ok|okay|bye|haan|nahi)\b[.!?\s]*$/i;

const FACTUAL_KNOWLEDGE_PATTERNS: RegExp[] = [
  /\b(?:who\s+(?:is|was|are|were|invented|discovered|founded|wrote|directed|starred|won|painted)|what\s+(?:is|was|are|were|causes|happened)|where\s+(?:is|was|are|located)|when\s+(?:did|was|were)|which\s+(?:country|planet|film|movie|book|award|team|element|organ)|how\s+(?:does|do|did|many|far|tall|fast|old))\b/i,
  /\b(?:oscar|grammy|nobel\s*prize|olympics|fifa|icc|cinema|bollywood|hollywood|movie|film|actor|actress|director|box\s*office|space|nasa|isro|spacex|black\s*hole|galaxy|universe|science|history|geography|capital\s+of|president\s+of|prime\s+minister|general\s+knowledge|gk|current\s+affairs|technology|ai\s+model)\b/i,
  /\b(?:kaun\s+(?:hai|tha|the)|kya\s+(?:hai|hota|tha)|kahan\s+(?:hai|tha)|kab\s+(?:hua|bani|bana)|batao|bataiye|samjhao|jaankari|jankari)\b/i,
];

export function detectFactualKnowledgeQuery(prompt: string): boolean {
  const trimmed = prompt.trim();
  if (!trimmed || CASUAL_CONVERSATION_PATTERN.test(trimmed)) return false;
  return FACTUAL_KNOWLEDGE_PATTERNS.some((pattern) => pattern.test(trimmed));
}

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'what', 'who', 'when', 'where', 'why', 'how',
  'tell', 'give', 'show', 'check', 'find', 'get', 'about', 'for', 'and', 'with',
  'from', 'that', 'this', 'right', 'now', 'today', 'live', 'current', 'latest',
  'please', 'can', 'you', 'kya', 'hai', 'ka', 'ki', 'ke', 'mein', 'batao', 'aaj',
]);

export function extractTopicKeywords(prompt: string): string[] {
  return prompt
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

export function filterRelevantNewsItems(
  prompt: string,
  items: LiveNewsItem[],
): LiveNewsItem[] {
  if (items.length === 0) return [];
  const isGeneralNews =
    /\b(?:top|latest|breaking|today'?s?|today’s)\s+(?:global\s+|world\s+|india\s+)?(?:news|headlines|updates)\b/i.test(
      prompt,
    );
  if (isGeneralNews) return items;

  const keywords = extractTopicKeywords(prompt);
  if (keywords.length === 0) return items.slice(0, 3);

  const matched = items.filter((item) => {
    const hay = `${item.title} ${item.publisher}`.toLowerCase();
    return keywords.some((kw) => hay.includes(kw));
  });
  return matched;
}

const TRUSTED_WEATHER_AQI_SOURCE_PATTERN =
  /\b(?:open-meteo|aqi\.in|iqair|cpcb|safar|accuweather|weather\.com|imd|airnow|waqi|air\s*quality|aqi|weather|temperature|forecast|pm2\.5)\b/i;

const TRUSTED_SPORTS_SOURCE_PATTERN =
  /\b(?:espncricinfo|cricinfo|cricbuzz|icc-cricket|bcci|espn|wisden|cricket|scorecard)\b/i;

const TRUSTED_MARKET_SOURCE_PATTERN =
  /\b(?:coingecko|coinmarketcap|exchangerate|xe\.com|nseindia|bseindia|moneycontrol|yahoo\s*finance|bloomberg|reuters|investing\.com|goldprice)\b/i;

export function formatCleanSourceTitle(rawTitle: string, uri: string): string {
  const trimmed = rawTitle.trim();
  const lowerUri = uri.toLowerCase();
  if (/cricinfo\.com|espncricinfo\.com/i.test(lowerUri) || /espncricinfo/i.test(trimmed)) {
    return 'ESPNcricinfo';
  }
  if (/cricbuzz\.com/i.test(lowerUri)) return 'Cricbuzz';
  if (/open-meteo\.com/i.test(lowerUri)) return trimmed.slice(0, 38) || 'Open-Meteo';
  if (/coingecko\.com/i.test(lowerUri)) return 'CoinGecko';
  if (/exchangerate-api\.com/i.test(lowerUri)) return 'ExchangeRate-API';
  if (/wikipedia\.org/i.test(lowerUri)) {
    const cleanWiki = trimmed.replace(/^Wikipedia:\s*/i, '').trim();
    return cleanWiki ? `Wikipedia — ${cleanWiki.slice(0, 26)}` : 'Wikipedia';
  }

  // Extract publisher prefix from "Publisher: Headline"
  const colonIdx = trimmed.indexOf(': ');
  if (colonIdx > 1 && colonIdx <= 28) {
    return trimmed.slice(0, colonIdx).trim();
  }
  if (trimmed && trimmed.length <= 38) {
    return trimmed;
  }
  try {
    const host = new URL(uri).hostname.replace(/^www\./, '');
    return host.slice(0, 38);
  } catch {
    return (trimmed || uri).slice(0, 38);
  }
}

export function filterRelevantSources(
  prompt: string,
  sources: GroundingSource[],
  isRealTime: boolean,
  maxSources = 1,
): GroundingSource[] {
  if (!isRealTime || !Array.isArray(sources) || sources.length === 0) {
    return [];
  }

  const weatherAqi = detectWeatherOrAqiQuery(prompt);
  const lowerPrompt = prompt.toLowerCase();
  const isSportsQuery =
    /\b(?:cricket|live\s+score|match\s+score|cricbuzz|espncricinfo|ipl|wpl|t20|odi|test\s+match|scoreboard|scorecard|ind\s+vs|india\s+vs|aus\s+vs|pak\s+vs|eng\s+vs)\b/i.test(
      lowerPrompt,
    );
  const isMarketQuery =
    /\b(?:bitcoin|btc|eth|ethereum|crypto|stock|share|nifty|sensex|usd|inr|euro|gold|silver|petrol|exchange\s+rate)\b/i.test(
      lowerPrompt,
    );
  const isGeneralNews =
    /\b(?:top|latest|breaking|today'?s?|today’s)\s+(?:global\s+|world\s+|india\s+)?(?:news|headlines|updates)\b/i.test(
      prompt,
    );
  const keywords = extractTopicKeywords(prompt);

  const scored: Array<{ source: GroundingSource; score: number }> = [];
  const seenUris = new Set<string>();

  for (const src of sources) {
    const uri = src.uri?.trim();
    const title = src.title?.trim();
    if (!uri || !title || seenUris.has(uri)) continue;
    seenUris.add(uri);

    const hay = `${title} ${uri}`.toLowerCase();
    let score = 0;

    if (weatherAqi.isWeatherOrAqi) {
      if (TRUSTED_WEATHER_AQI_SOURCE_PATTERN.test(hay)) {
        score += 10;
      }
      if (weatherAqi.city && hay.includes(weatherAqi.city.toLowerCase())) {
        score += 4;
      }
      // Exclude random news articles when user only asked for AQI/weather
      if (score === 0) continue;
    } else if (isSportsQuery) {
      if (/cricinfo\.com|espncricinfo/i.test(hay)) {
        score += 18;
      } else if (TRUSTED_SPORTS_SOURCE_PATTERN.test(hay)) {
        score += 12;
      }
      for (const kw of keywords) {
        if (hay.includes(kw)) score += 3;
      }
      if (score === 0) {
        score = 1;
      }
    } else if (isMarketQuery) {
      if (TRUSTED_MARKET_SOURCE_PATTERN.test(hay)) {
        score += 10;
      }
      for (const kw of keywords) {
        if (hay.includes(kw)) score += 3;
      }
      if (score === 0) continue;
    } else if (isGeneralNews) {
      score += 5;
    } else {
      for (const kw of keywords) {
        if (hay.includes(kw)) score += 4;
      }
      // Drop generic Google News links with zero topic match
      if (score === 0 && /news\.google\.com/i.test(uri)) {
        continue;
      }
      // Native non-news-RSS grounding source gets baseline relevance
      if (score === 0) {
        score = 1;
      }
    }

    scored.push({ source: { uri, title }, score });
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.max(1, maxSources)).map((s) => s.source);
}

export interface WeatherAqiQueryInfo {
  isWeatherOrAqi: boolean;
  wantsAqi: boolean;
  wantsWeather: boolean;
  city: string | null;
}

const AQI_PATTERN = /\b(?:aqi|air\s+quality(?:\s+index)?|pm\s*2\.?5|pm\s*10|pollution|smog)\b|प्रदूषण/i;
const WEATHER_PATTERN =
  /\b(?:weather|temperature|forecast|humidity|rain\s+forecast|heatwave|mausam|temp)\b|मौसम|तापमान/i;

const GENERIC_NON_CITIES = new Set([
  'today',
  'now',
  'right now',
  'currently',
  'live',
  'here',
  'there',
  'my city',
  'my area',
  'this city',
  'weather',
  'aqi',
  'temperature',
  'forecast',
  'air quality',
  'pollution',
  'index',
  'update',
  'updates',
]);

function sanitizeExtractedCity(raw: string): string | null {
  let cleaned = raw
    .replace(/[?!.,।:;()[\]"'`]+$/g, '')
    .replace(
      /\b(?:right\s+now|at\s+the\s+moment|today|tonight|tomorrow|currently|live|please|now|abhi|aaj|kya\s+hai|batao|bataiye|kitna\s+hai|hai)\b/gi,
      ' ',
    )
    .replace(
      /\b(?:and|aur|or|with|ka|ki|ke|mein|me|for|in|of)\s+(?:aqi|air\s+quality|weather|temperature|forecast|pollution|mausam).*$/i,
      ' ',
    )
    .replace(/^(?:the|city\s+of)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned.length < 2 || cleaned.length > 48) {
    return null;
  }
  if (GENERIC_NON_CITIES.has(cleaned.toLowerCase())) {
    return null;
  }
  // Drop trailing ", IN" or ", India" or single-word trailing connector
  cleaned = cleaned.replace(/,\s*$/, '').trim();
  return cleaned || null;
}

export function detectWeatherOrAqiQuery(prompt: string): WeatherAqiQueryInfo {
  const trimmed = prompt.trim();
  const wantsAqi = AQI_PATTERN.test(trimmed);
  const wantsWeather = WEATHER_PATTERN.test(trimmed);
  const isWeatherOrAqi = wantsAqi || wantsWeather;

  if (!isWeatherOrAqi) {
    return { isWeatherOrAqi: false, wantsAqi: false, wantsWeather: false, city: null };
  }

  let candidate: string | null = null;

  // 1. Prepositional pattern: "AQI in Delhi right now", "weather of San Francisco"
  const prepMatch = trimmed.match(
    /(?:\bin|\bof|\bfor|\bat)\s+([a-z\u00C0-\u024F\u0900-\u097F][a-z\u00C0-\u024F\u0900-\u097F\s,.-]{1,48})/i,
  );
  if (prepMatch?.[1]) {
    candidate = sanitizeExtractedCity(prepMatch[1]);
  }

  // 2. Hinglish pattern: "Delhi ka mausam", "Mumbai mein AQI"
  if (!candidate) {
    const hinglishMatch = trimmed.match(
      /(?:^|\b(?:aaj|abhi|live|current)\s+)([a-z\u00C0-\u024F][a-z\u00C0-\u024F\s]{1,32}?)\s+(?:ka|ki|ke|mein|me)\s+(?:aqi|weather|mausam|temperature|pollution|air\s+quality)/i,
    );
    if (hinglishMatch?.[1]) {
      candidate = sanitizeExtractedCity(hinglishMatch[1]);
    }
  }

  // 3. Direct prefix pattern: "Delhi AQI today", "Tokyo weather"
  if (!candidate) {
    const strippedLead = trimmed.replace(
      /^(?:what\s+is\s+(?:the\s+)?|check\s+(?:the\s+)?|get\s+(?:the\s+)?|show\s+(?:me\s+)?(?:the\s+)?|tell\s+me\s+(?:the\s+)?)?(?:current\s+|live\s+|today'?s?\s+)?/i,
      '',
    );
    const directMatch = strippedLead.match(
      /^([a-z\u00C0-\u024F][a-z\u00C0-\u024F\s]{1,32}?)\s+(?:aqi|air\s+quality|weather|temperature|forecast|pollution|mausam)\b/i,
    );
    if (directMatch?.[1]) {
      candidate = sanitizeExtractedCity(directMatch[1]);
    }
  }

  return {
    isWeatherOrAqi: true,
    wantsAqi,
    wantsWeather,
    city: candidate,
  };
}

export function describeUsAqiCategory(usAqi: number | null | undefined): string {
  if (typeof usAqi !== 'number' || !Number.isFinite(usAqi)) return 'Unknown';
  if (usAqi <= 50) return 'Good';
  if (usAqi <= 100) return 'Moderate';
  if (usAqi <= 150) return 'Unhealthy for Sensitive Groups';
  if (usAqi <= 200) return 'Unhealthy';
  if (usAqi <= 300) return 'Very Unhealthy';
  return 'Hazardous';
}

export function describeWmoWeatherCode(code: number | null | undefined): string {
  if (typeof code !== 'number' || !Number.isFinite(code)) return 'Unknown conditions';
  if (code === 0) return 'Clear sky';
  if (code <= 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Foggy';
  if (code >= 51 && code <= 57) return 'Drizzle';
  if (code >= 61 && code <= 67) return 'Rain';
  if (code >= 71 && code <= 77) return 'Snow';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code >= 85 && code <= 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable conditions';
}

export interface LiveNewsItem {
  title: string;
  link: string;
  pubDate: string;
  publisher: string;
  timestampMs: number;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseGoogleNewsRssItems(xml: string, maxItems = 7): LiveNewsItem[] {
  if (!xml) return [];
  const items: LiveNewsItem[] = [];
  const seenTitles = new Set<string>();

  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1] ?? '';
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '';
    const rawLink = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '';
    const rawPubDate = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/)?.[1] ?? '';
    const rawPublisher = block.match(/<source[^>]*>([\s\S]*?)<\/source>/)?.[1] ?? '';

    const title = decodeXmlEntities(rawTitle);
    const link = decodeXmlEntities(rawLink);
    const pubDate = decodeXmlEntities(rawPubDate);
    const publisher = decodeXmlEntities(rawPublisher) || 'Web News';

    if (!title || !link || seenTitles.has(title)) continue;
    seenTitles.add(title);

    const parsedTime = pubDate ? Date.parse(pubDate) : NaN;
    items.push({
      title,
      link,
      pubDate,
      publisher,
      timestampMs: Number.isFinite(parsedTime) ? parsedTime : 0,
    });
  }

  items.sort((a, b) => b.timestampMs - a.timestampMs);
  return items.slice(0, maxItems);
}

const CRICKET_TEAM_ABBR: Record<string, string> = {
  ind: 'india',
  aus: 'australia',
  eng: 'england',
  pak: 'pakistan',
  nz: 'new zealand',
  sa: 'south africa',
  wi: 'west indies',
  sl: 'sri lanka',
  ban: 'bangladesh',
  afg: 'afghanistan',
  ire: 'ireland',
  zim: 'zimbabwe',
  csk: 'chennai',
  mi: 'mumbai',
  rcb: 'bengaluru',
  kkr: 'kolkata',
  srh: 'hyderabad',
  rr: 'rajasthan',
  dc: 'delhi',
  pbks: 'punjab',
  lsg: 'lucknow',
  gt: 'gujarat',
};

export function parseCricinfoRssItems(xml: string, maxItems = 15): LiveNewsItem[] {
  if (!xml) return [];
  const items: LiveNewsItem[] = [];
  const seenTitles = new Set<string>();

  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1] ?? '';
    const rawTitle = block.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '';
    const rawLink = block.match(/<link>([\s\S]*?)<\/link>/)?.[1] ?? '';

    const title = decodeXmlEntities(rawTitle);
    const link = decodeXmlEntities(rawLink) || 'https://www.espncricinfo.com/live-cricket-score';
    if (!title || seenTitles.has(title)) continue;
    seenTitles.add(title);

    items.push({
      title,
      link,
      pubDate: 'Live Match Feed',
      publisher: 'ESPNcricinfo',
      timestampMs: Date.now(),
    });
    if (items.length >= maxItems) break;
  }

  return items;
}

export function filterRelevantCricketItems(
  prompt: string,
  items: LiveNewsItem[],
): LiveNewsItem[] {
  if (items.length === 0) return [];
  const tokens = prompt
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !['vs', 'cricket', 'score', 'match', 'ipl', 't20', 'odi'].includes(t));

  const expandedTerms = new Set<string>();
  for (const token of tokens) {
    expandedTerms.add(token);
    if (CRICKET_TEAM_ABBR[token]) {
      expandedTerms.add(CRICKET_TEAM_ABBR[token]);
    }
  }

  if (expandedTerms.size === 0) {
    // Prefer items that currently have active numeric scores
    const activeScores = items.filter((item) => /\d/.test(item.title));
    return (activeScores.length > 0 ? activeScores : items).slice(0, 6);
  }

  const scored = items
    .map((item) => {
      const hay = item.title.toLowerCase();
      let score = /\d/.test(item.title) ? 2 : 0;
      for (const term of expandedTerms) {
        if (hay.includes(term)) score += 10;
      }
      return { item, score };
    })
    .filter((entry) => entry.score >= 10);

  if (scored.length > 0) {
    scored.sort((a, b) => b.score - a.score);
    return scored.map((s) => s.item).slice(0, 5);
  }

  const activeFallback = items.filter((item) => /\d/.test(item.title));
  return (activeFallback.length > 0 ? activeFallback : items).slice(0, 5);
}

export function buildLiveSearchQuery(prompt: string): string {
  const cleaned = prompt
    .replace(/[?!.]+$/g, '')
    .replace(
      /^(?:please\s+)?(?:tell\s+me|what\s+(?:is|are)|who\s+is|check|find|search|get|show\s+me|give\s+me|can\s+you\s+(?:tell\s+me|check|find))\s+(?:the\s+)?/i,
      '',
    )
    .replace(/\b(?:right\s+now|at\s+the\s+moment|batao|bataiye|kya\s+hai|please)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || prompt.trim();
}

interface NaqiBreakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

const PM25_NAQI_BREAKPOINTS: NaqiBreakpoint[] = [
  { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
  { cLow: 30, cHigh: 60, iLow: 51, iHigh: 100 },
  { cLow: 60, cHigh: 90, iLow: 101, iHigh: 200 },
  { cLow: 90, cHigh: 120, iLow: 201, iHigh: 300 },
  { cLow: 120, cHigh: 250, iLow: 301, iHigh: 400 },
  { cLow: 250, cHigh: 380, iLow: 401, iHigh: 500 },
];

const PM10_NAQI_BREAKPOINTS: NaqiBreakpoint[] = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 100, cHigh: 250, iLow: 101, iHigh: 200 },
  { cLow: 250, cHigh: 350, iLow: 201, iHigh: 300 },
  { cLow: 350, cHigh: 430, iLow: 301, iHigh: 400 },
  { cLow: 430, cHigh: 510, iLow: 401, iHigh: 500 },
];

const NO2_NAQI_BREAKPOINTS: NaqiBreakpoint[] = [
  { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
  { cLow: 40, cHigh: 80, iLow: 51, iHigh: 100 },
  { cLow: 80, cHigh: 180, iLow: 101, iHigh: 200 },
  { cLow: 180, cHigh: 280, iLow: 201, iHigh: 300 },
  { cLow: 280, cHigh: 400, iLow: 301, iHigh: 400 },
  { cLow: 400, cHigh: 520, iLow: 401, iHigh: 500 },
];

const O3_NAQI_BREAKPOINTS: NaqiBreakpoint[] = [
  { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
  { cLow: 50, cHigh: 100, iLow: 51, iHigh: 100 },
  { cLow: 100, cHigh: 168, iLow: 101, iHigh: 200 },
  { cLow: 168, cHigh: 208, iLow: 201, iHigh: 300 },
  { cLow: 208, cHigh: 748, iLow: 301, iHigh: 400 },
  { cLow: 748, cHigh: 1000, iLow: 401, iHigh: 500 },
];

function computeSubIndex(value: number | null | undefined, table: NaqiBreakpoint[]): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  for (const bp of table) {
    if (value <= bp.cHigh) {
      const ratio = (value - bp.cLow) / (bp.cHigh - bp.cLow);
      return Math.round(bp.iLow + ratio * (bp.iHigh - bp.iLow));
    }
  }
  return 500;
}

export function describeIndianNaqiCategory(naqi: number | null | undefined): string {
  if (typeof naqi !== 'number' || !Number.isFinite(naqi)) return 'Unknown';
  if (naqi <= 50) return 'Good';
  if (naqi <= 100) return 'Satisfactory';
  if (naqi <= 200) return 'Moderate';
  if (naqi <= 300) return 'Poor';
  if (naqi <= 400) return 'Very Poor';
  return 'Severe';
}

export function computeIndianNaqi(pollutants: {
  pm25?: number | null;
  pm10?: number | null;
  no2?: number | null;
  o3?: number | null;
}): { aqi: number; category: string } | null {
  const subs = [
    computeSubIndex(pollutants.pm25, PM25_NAQI_BREAKPOINTS),
    computeSubIndex(pollutants.pm10, PM10_NAQI_BREAKPOINTS),
    computeSubIndex(pollutants.no2, NO2_NAQI_BREAKPOINTS),
    computeSubIndex(pollutants.o3, O3_NAQI_BREAKPOINTS),
  ].filter((v): v is number => v !== null);

  if (subs.length === 0) return null;
  const aqi = Math.max(...subs);
  return { aqi, category: describeIndianNaqiCategory(aqi) };
}

const SUBSCRIPT_MAP: Record<string, string> = {
  '0': '₀',
  '1': '₁',
  '2': '₂',
  '3': '₃',
  '4': '₄',
  '5': '₅',
  '6': '₆',
  '7': '₇',
  '8': '₈',
  '9': '₉',
  a: 'ₐ',
  e: 'ₑ',
  i: 'ᵢ',
  n: 'ₙ',
  o: 'ₒ',
  p: 'ₚ',
  r: 'ᵣ',
  s: 'ₛ',
  t: 'ₜ',
  x: 'ₓ',
};

const SUPERSCRIPT_MAP: Record<string, string> = {
  '0': '⁰',
  '1': '¹',
  '2': '²',
  '3': '³',
  '4': '⁴',
  '5': '⁵',
  '6': '⁶',
  '7': '⁷',
  '8': '⁸',
  '9': '⁹',
  '-': '⁻',
  '+': '⁺',
  n: 'ⁿ',
};

function convertLatexFragmentToUnicode(expr: string): string {
  let out = expr.trim();
  // Replace \frac{a}{b} (iteratively for simple fractions)
  for (let i = 0; i < 3; i++) {
    out = out.replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1 / $2');
  }
  out = out
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^{}]+)\}/g, '$1')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\omega/g, 'ω')
    .replace(/\\rho/g, 'ρ')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\mu/g, 'μ')
    .replace(/\\pi/g, 'π')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\Sigma/g, 'Σ')
    .replace(/\\propto/g, '∝')
    .replace(/\\implies/g, '⇒')
    .replace(/\\rightarrow|\\to/g, '→')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥')
    .replace(/\\degree|\^\{\\circ\}|\\circ/g, '°')
    .replace(/\\,|\\;|\\:/g, ' ')
    .replace(/\\left|\\right/g, '');

  // Convert _{...} or _x subscripts
  out = out.replace(/_\{([a-z0-9]{1,3})\}|_([a-z0-9])/gi, (_, g1: string, g2: string) => {
    const raw = (g1 || g2 || '').toLowerCase();
    return [...raw].map((ch) => SUBSCRIPT_MAP[ch] ?? ch).join('');
  });

  // Convert ^{...} or ^x superscripts
  out = out.replace(/\^\{([0-9+\-n]{1,3})\}|\^([0-9n])/gi, (_, g1: string, g2: string) => {
    const raw = (g1 || g2 || '').toLowerCase();
    return [...raw].map((ch) => SUPERSCRIPT_MAP[ch] ?? ch).join('');
  });

  return out
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanLatexMathToUnicode(markdown: string): string {
  if (!markdown || (!markdown.includes('$') && !markdown.includes('\\'))) {
    return markdown;
  }
  // Preserve fenced code blocks untouched
  const segments = markdown.split(/(```[\s\S]*?```)/g);
  return segments
    .map((seg, idx) => {
      if (idx % 2 === 1) return seg;
      let text = seg.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) =>
        convertLatexFragmentToUnicode(inner),
      );
      text = text.replace(/\$([^$\n]{1,140}?)\$/g, (match, inner: string) => {
        // Skip currency numbers like $500 or $12.50
        if (/^\d[\d,.\s]*$/.test(inner.trim())) return match;
        return convertLatexFragmentToUnicode(inner);
      });
      return text;
    })
    .join('');
}
