/**
 * Pure helpers for Vortex Image Studio (Cloudflare Workers AI FLUX.2 + Gemini Prompt Director).
 * Handles multipart/form-data parsing, binary/base64 image normalization, dimension mapping,
 * style chip toggling, model routing plans, and safe Cloudflare image extraction.
 */

export type ImageStudioMode = 'generate' | 'edit';
export type ImageStudioAspectRatio = '1:1' | '16:9' | '9:16';

export interface ImageStudioStyleChip {
  id: string;
  label: string;
  modifier: string;
}

export const CRITICAL_IDENTITY_LOCK_INSTRUCTION =
  'CRITICAL IDENTITY & MODESTY LOCK: Preserve the exact person, face, age, expression, glasses/accessories, and respectful full clothing from the reference photo while seamlessly applying the requested background, lighting, or scene edit.';

export const IMAGE_STUDIO_STYLES: readonly ImageStudioStyleChip[] = [
  {
    id: 'auto',
    label: 'Auto (Exact Prompt)',
    modifier: '',
  },
  {
    id: 'photorealistic',
    label: 'Photorealistic',
    modifier: 'natural global illumination, ultra-fine authentic surface textures, photorealistic photography',
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    modifier: 'cinematic anamorphic framing, volumetric rim lighting, rich filmic color grading, subtle atmospheric haze, movie still quality',
  },
  {
    id: '3d-render',
    label: '3D Render',
    modifier: 'path-traced 3D render, physically based materials, global illumination, crisp ambient occlusion, ultra-detailed geometry',
  },
  {
    id: 'anime',
    label: 'Anime',
    modifier: 'high-budget theatrical anime film art, expressive linework, luminous cel shading, rich painted background',
  },
  {
    id: 'studio-portrait',
    label: 'Studio Portrait',
    modifier: 'editorial studio lighting, softbox key light, clean shallow depth of field, medium format sharpness',
  },
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export const MAX_IMAGE_STUDIO_UPLOAD_BYTES = 12 * 1024 * 1024; // 12 MB per image
export const MAX_IMAGE_STUDIO_MULTIPART_BYTES = 30 * 1024 * 1024; // 30 MB total

export const VORTEX_ENGINE_LABEL = 'Vortex Vision Engine';

export const CLOUDFLARE_EDIT_MODELS = [
  '@cf/black-forest-labs/flux-2-klein-4b',
  '@cf/black-forest-labs/flux-2-dev',
] as const;

export const CLOUDFLARE_GENERATE_MODELS = [
  '@cf/black-forest-labs/flux-1-schnell',
  '@cf/black-forest-labs/flux-2-dev',
] as const;

export interface ImageDimensions {
  width: number;
  height: number;
}

export interface NormalizedImageBinary {
  bytes: Uint8Array;
  mimeType: string;
  extension: string;
  filename: string;
}

export interface ParsedMultipartResult {
  fields: Record<string, string>;
  files: Record<string, NormalizedImageBinary>;
}

/**
 * Resolves FLUX.2-friendly pixel dimensions (multiples of 16) for each aspect ratio.
 */
export function resolveImageStudioDimensions(
  aspectRatio: string | undefined,
): ImageDimensions {
  if (aspectRatio === '16:9') {
    return { width: 1280, height: 720 };
  }
  if (aspectRatio === '9:16') {
    return { width: 720, height: 1280 };
  }
  return { width: 1024, height: 1024 };
}

export function normalizeImageStudioAspectRatio(
  raw: string | undefined,
): ImageStudioAspectRatio {
  if (raw === '16:9' || raw === '9:16' || raw === '1:1') {
    return raw;
  }
  return '1:1';
}

export function buildImageStudioModelsPlan(isEditMode: boolean): readonly string[] {
  return isEditMode ? CLOUDFLARE_EDIT_MODELS : CLOUDFLARE_GENERATE_MODELS;
}

export function sanitizeCloudflareAccountId(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
}

export function sanitizeCloudflareToken(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/^bearer\s+/i, '')
    .trim();
}

export function isCloudflareAuthError(status: number, errText: string): boolean {
  if (status === 401 || status === 403) return true;
  return /"code"\s*:\s*10000\b/.test(errText || '');
}

export function isCloudflareQuotaExhaustedError(status: number, errText: string): boolean {
  if (status === 429) return true;
  return /daily free allocation|10,000 neurons|used up your daily|workers paid plan/i.test(
    errText || '',
  );
}

export function diagnoseCloudflareAuthIssue(accountId: string, apiToken: string): string {
  const isAccHex32 = /^[a-f0-9]{32}$/i.test(accountId);
  const isTokHex32 = /^[a-f0-9]{32}$/i.test(apiToken);

  if (accountId === apiToken) {
    return 'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN appear identical. Paste your 32-character Account ID in CLOUDFLARE_ACCOUNT_ID and a Workers AI API Token in CLOUDFLARE_API_TOKEN.';
  }
  if (!isAccHex32 && isTokHex32) {
    return 'CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN look swapped. Put the 32-character hex Account ID in CLOUDFLARE_ACCOUNT_ID and your Workers AI API Token in CLOUDFLARE_API_TOKEN.';
  }
  if (!isAccHex32) {
    return 'CLOUDFLARE_ACCOUNT_ID should be your 32-character hexadecimal Cloudflare Account ID (found in the Cloudflare Dashboard URL or Workers AI page).';
  }
  if (/^[a-f0-9]{37}$/i.test(apiToken)) {
    return 'Your CLOUDFLARE_API_TOKEN looks like a Global API Key (37 hex chars), which does not work with Bearer auth. Create an API Token using the "Workers AI" template instead.';
  }
  return 'Create or roll a Cloudflare API Token with "Workers AI: Read & Edit" permission for this exact Account ID, then update CLOUDFLARE_API_TOKEN in Settings > Secrets.';
}

export function isValidCloudflareAccountId(accountId: string): boolean {
  return /^[a-zA-Z0-9_-]{8,64}$/.test(accountId.trim());
}

export function normalizeMimeToExtension(mimeType: string): string {
  const lower = mimeType.toLowerCase();
  if (lower.includes('png')) return 'png';
  if (lower.includes('webp')) return 'webp';
  if (lower.includes('gif')) return 'gif';
  return 'jpg';
}

/**
 * Validates and decodes a data URL or raw base64 image string into binary bytes.
 */
export function normalizeDataUrlToBinary(
  raw: string,
  slotName = 'input_image_0',
  fallbackMimeType = 'image/png',
): NormalizedImageBinary | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let mimeType = fallbackMimeType.toLowerCase();
  let base64Body = trimmed;

  const dataUrlMatch = /^data:([^;,]+);base64,(.+)$/is.exec(trimmed);
  if (dataUrlMatch) {
    mimeType = dataUrlMatch[1].trim().toLowerCase();
    base64Body = dataUrlMatch[2].replace(/\s+/g, '');
  } else {
    base64Body = trimmed.replace(/\s+/g, '');
    if (!/^[A-Za-z0-9+/=]+$/.test(base64Body) || base64Body.length < 16) {
      return null;
    }
  }

  if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    return null;
  }

  const buffer = Buffer.from(base64Body, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_STUDIO_UPLOAD_BYTES) {
    return null;
  }

  const extension = normalizeMimeToExtension(mimeType);
  return {
    bytes: new Uint8Array(buffer),
    mimeType,
    extension,
    filename: `${slotName}.${extension}`,
  };
}

/**
 * Parses multipart/form-data request bodies with zero external dependencies.
 * Strictly allows image/* MIME types for uploaded image slots (input_image_0, input_image_1).
 */
export function parseMultipartFormData(
  bodyBuffer: Buffer,
  contentTypeHeader: string,
): ParsedMultipartResult {
  const fields: Record<string, string> = {};
  const files: Record<string, NormalizedImageBinary> = {};

  const boundaryMatch = /boundary=(?:"([^"]+)"|([^;\s]+))/i.exec(contentTypeHeader || '');
  if (!boundaryMatch) {
    return { fields, files };
  }

  const boundary = `--${(boundaryMatch[1] || boundaryMatch[2]).trim()}`;
  const boundaryBuf = Buffer.from(boundary);
  const headerDelimiter = Buffer.from('\r\n\r\n');

  let cursor = bodyBuffer.indexOf(boundaryBuf);
  while (cursor !== -1) {
    const partStart = cursor + boundaryBuf.length;
    // Closing boundary "--"
    if (
      bodyBuffer[partStart] === 0x2d &&
      bodyBuffer[partStart + 1] === 0x2d
    ) {
      break;
    }

    const nextBoundaryIdx = bodyBuffer.indexOf(boundaryBuf, partStart);
    if (nextBoundaryIdx === -1) break;

    // Skip CRLF immediately following boundary
    const adjustedStart =
      bodyBuffer[partStart] === 0x0d && bodyBuffer[partStart + 1] === 0x0a
        ? partStart + 2
        : partStart;
    // Trim trailing CRLF before next boundary
    const adjustedEnd =
      bodyBuffer[nextBoundaryIdx - 2] === 0x0d && bodyBuffer[nextBoundaryIdx - 1] === 0x0a
        ? nextBoundaryIdx - 2
        : nextBoundaryIdx;

    const partBuf = bodyBuffer.subarray(adjustedStart, adjustedEnd);
    const headerEndIdx = partBuf.indexOf(headerDelimiter);
    if (headerEndIdx !== -1) {
      const headersText = partBuf.subarray(0, headerEndIdx).toString('utf8');
      const contentBuf = partBuf.subarray(headerEndIdx + headerDelimiter.length);

      const dispMatch = /content-disposition:[^\r\n]*\bname="([^"]+)"/i.exec(headersText);
      if (dispMatch) {
        const fieldName = dispMatch[1];
        const filenameMatch = /\bfilename="([^"]*)"/i.exec(headersText);
        const typeMatch = /content-type:\s*([^\r\n;]+)/i.exec(headersText);

        if (filenameMatch) {
          let mimeType = (typeMatch?.[1] || 'image/png').trim().toLowerCase();
          if (mimeType === 'image/jpg') mimeType = 'image/jpeg';
          if (
            ALLOWED_IMAGE_MIME_TYPES.has(mimeType) &&
            contentBuf.length > 0 &&
            contentBuf.length <= MAX_IMAGE_STUDIO_UPLOAD_BYTES
          ) {
            const extension = normalizeMimeToExtension(mimeType);
            files[fieldName] = {
              bytes: new Uint8Array(contentBuf),
              mimeType,
              extension,
              filename: `${fieldName}.${extension}`,
            };
          }
        } else {
          fields[fieldName] = contentBuf.toString('utf8').trim();
        }
      }
    }

    cursor = nextBoundaryIdx;
  }

  return { fields, files };
}

/**
 * Extracts a high-resolution PNG/image data URL from either a binary Cloudflare Workers AI
 * response or a JSON response containing `{ result: { image: "<base64>" } }`.
 */
export function extractCloudflareImageDataUrl(
  contentType: string,
  bodyBytes: Uint8Array,
): string | null {
  if (!bodyBytes || bodyBytes.length === 0) return null;
  const lowerType = (contentType || '').toLowerCase();

  // JSON wrapper: { success: true, result: { image: "base64..." } }
  if (lowerType.includes('application/json') || bodyBytes[0] === 0x7b) {
    try {
      const parsed = JSON.parse(Buffer.from(bodyBytes).toString('utf8')) as {
        success?: boolean;
        result?: { image?: string } | string;
        image?: string;
      };
      const rawImg =
        typeof parsed.result === 'string'
          ? parsed.result
          : parsed.result && typeof parsed.result === 'object' && typeof parsed.result.image === 'string'
            ? parsed.result.image
            : typeof parsed.image === 'string'
              ? parsed.image
              : '';
      const clean = rawImg.trim();
      if (!clean) return null;
      if (clean.startsWith('data:image/')) return clean;
      return `data:image/png;base64,${clean.replace(/\s+/g, '')}`;
    } catch {
      return null;
    }
  }

  // Raw binary image bytes
  if (lowerType.startsWith('image/') || isImageMagicBytes(bodyBytes)) {
    const base64 = Buffer.from(bodyBytes).toString('base64');
    return `data:image/png;base64,${base64}`;
  }

  return null;
}

function isImageMagicBytes(bytes: Uint8Array): boolean {
  if (bytes.length < 4) return false;
  // PNG: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return true;
  }
  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return true;
  }
  // WEBP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return true;
  }
  return false;
}

/**
 * Builds the GPT-4o-style Prompt Director system instruction for Gemini 2.5 Flash.
 */
export function buildImageStudioDirectorInstruction(
  isEditMode: boolean,
  aspectRatio: ImageStudioAspectRatio,
): string {
  const aspectDesc =
    aspectRatio === '16:9'
      ? 'widescreen 16:9 cinematic frame'
      : aspectRatio === '9:16'
        ? 'vertical 9:16 portrait frame'
        : 'balanced 1:1 square composition';

  if (isEditMode) {
    return [
      CRITICAL_IDENTITY_LOCK_INSTRUCTION,
      'You are an elite Visual Art Director specializing in precision photo-to-photo editing.',
      'Rewrite the user editing request into a single, vivid, ultra-precise editing prompt (60–115 words).',
      'MANDATORY PRESERVATION RULES:',
      '- Never alter, replace, age, remove glasses/accessories from, or change the respectful full attire of the person in the reference image unless explicitly requested.',
      '- Only transform the background, lighting, cosmic aura, environment, color grading, and requested theme seamlessly around the subject.',
      '- When two reference images are provided, blend elements cleanly with matching perspective, lighting direction, and contact shadows.',
      '- Preserve any quoted or requested visible text EXACTLY verbatim inside double quotes.',
      `- Frame naturally for a ${aspectDesc}.`,
      'Output ONLY the enhanced editing prompt text with no markdown fences, headings, or commentary.',
    ].join('\n');
  }

  return [
    'You are an elite Visual Art Director specializing in breathtaking, faithful imagery.',
    'Expand the user request into a single, vivid visual direction (60–115 words).',
    'STRICT SUBJECT FIDELITY RULES:',
    '- NEVER alter, replace, or hijack the user\'s core subject.',
    '- NEVER add people, human faces, or portraits when the user did NOT explicitly ask for a person (e.g., if the user asks for nature, landscapes, architecture, objects, or animals, generate PURELY that scene with zero humans).',
    '- Enhance only lighting, camera angle, natural depth-of-field, color harmony, and authentic textures that fit the EXACT requested subject.',
    '- Render accurate typography and preserve any quoted or requested visible text EXACTLY verbatim inside double quotes.',
    `- Compose cleanly for a ${aspectDesc}.`,
    'Output ONLY the enhanced prompt text with no markdown fences, headings, or commentary.',
  ].join('\n');
}

/**
 * Cleanly toggles a style chip modifier label inside the user prompt without duplication or overriding subject.
 */
export function buildPromptWithStyle(rawPrompt: string, activeStyleId: string | null): string {
  const cleanPrompt = rawPrompt.trim();
  if (!activeStyleId || activeStyleId === 'auto') return cleanPrompt;
  const chip = IMAGE_STUDIO_STYLES.find((s) => s.id === activeStyleId);
  if (!chip || !chip.modifier) return cleanPrompt;
  if (!cleanPrompt) return chip.modifier;
  if (cleanPrompt.toLowerCase().includes(chip.label.toLowerCase())) {
    return cleanPrompt;
  }
  return `${cleanPrompt}, ${chip.modifier}`;
}

/**
 * Strips leading command filler ("create an image of", "create a img", "generate photo of",
 * "make a picture of", "draw", Hinglish "ek ... banao") so only the pure visual subject remains.
 */
export function stripImageCommandPrefix(rawPrompt: string): string {
  const normalized = (rawPrompt || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .trim();
  if (!normalized) return '';

  const stripped = normalized
    .replace(
      /^(?:(?:hey|hi|hello|yo|bro|bhai|yaar|yr|vortex|please|pls|plz|kindly|just|now|can\s+(?:you|u)|could\s+(?:you|u)|would\s+(?:you|u))\s+)*/i,
      '',
    )
    .replace(
      /^(?:generate|genrate|gnerate|generat|gen|create|crete|craete|make|mak|draw|paint|sketch|render|illustrate|design|produce|visualize|show|send|give)\s+(?:me\s+)?(?:(?:an?|some|the)\s+)?(?:(?:super|ultra|very|really|stunning|beautiful|awesome|cool|realistic|photorealistic|hyperrealistic|cinematic|4k|8k|hd|ai|minimal|minimalist|cute)\s+)*(?:image|images|img|imgs|imge|iamge|picture|pictures|pictur|pictr|photo|photos|phto|foto|photograph|pic|pics|pik|portrait|illustration|artwork|art|drawing|sketch|painting|poster|wallpaper|avatar|dp|pfp)?\s*(?:(?:of|for|showing|depicting|about|with)\s+)?/i,
      '',
    )
    .replace(/^(?:ek|koi|meri)\s+/i, '')
    .replace(
      /\s+(?:ka|ki|ke)?\s*(?:image|img|photo|foto|pic|tasveer|wallpaper|logo|art|poster|banner|thumbnail|drawing|dp|cartoon|anime)?\s*(?:banao|banado|bana\s+do|generate\s+karo|create\s+karo|dikhao)\s*[.!?]*$/i,
      '',
    )
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return stripped || normalized;
}

/**
 * Lightweight, subject-safe visual enrichment used when the remote prompt director is skipped.
 * Never alters the core subject or adds unrequested people/faces.
 */
export function enhanceImagePromptFaithfully(
  cleanSubject: string,
  isEditMode: boolean,
  aspectRatio: ImageStudioAspectRatio,
): string {
  const subject = cleanSubject.trim();
  if (!subject) return '';

  if (isEditMode) {
    return `${CRITICAL_IDENTITY_LOCK_INSTRUCTION} Edit request: ${subject}. Blend lighting, shadows, perspective, and fine photographic textures seamlessly around the subject.`;
  }

  const wordCount = subject.split(/\s+/).length;
  if (wordCount >= 18) {
    return subject;
  }

  const isStylized =
    /\b(?:logo|icon|anime|cartoon|sketch|drawing|painting|watercolor|oil\s+painting|illustration|vector|3d|pixel\s+art|comic|sticker|emblem|badge|infographic|diagram|poster|meme|line\s+art)\b/i.test(
      subject,
    );

  const frameHint =
    aspectRatio === '16:9'
      ? 'balanced widescreen 16:9 composition'
      : aspectRatio === '9:16'
        ? 'balanced vertical 9:16 composition'
        : 'balanced 1:1 composition';

  if (isStylized) {
    return `${subject}, crisp high-definition detail, cohesive color harmony, clean intentional lighting, ${frameHint}`;
  }

  return `${subject}, sharp authentic photography, natural volumetric lighting, rich realistic textures, natural depth of field, shot on 35mm lens, ${frameHint}, zero watermarks`;
}
