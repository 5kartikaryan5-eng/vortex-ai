export type CinemaAudioMood =
  | 'cyber'
  | 'cosmos'
  | 'ocean'
  | 'fire'
  | 'nature'
  | 'epic'
  | 'calm';

export interface CinemaSceneSpec {
  code: string;
  title: string;
  mood: string;
  audioMood: CinemaAudioMood;
  aspectRatio: '16:9' | '9:16';
  seed: number;
}

export const CINEMA_LOGICAL_WIDTH = 1280;
export const CINEMA_LOGICAL_HEIGHT = 720;

const VALID_AUDIO_MOODS: CinemaAudioMood[] = [
  'cyber',
  'cosmos',
  'ocean',
  'fire',
  'nature',
  'epic',
  'calm',
];

const FORBIDDEN_CODE_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  { pattern: /\bfetch\s*\(/i, reason: 'network_fetch' },
  { pattern: /\bXMLHttpRequest\b/i, reason: 'network_xhr' },
  { pattern: /\bWebSocket\b/i, reason: 'network_ws' },
  { pattern: /\bEventSource\b/i, reason: 'network_sse' },
  { pattern: /\bsendBeacon\b/i, reason: 'network_beacon' },
  { pattern: /\bimport\s*\(/i, reason: 'dynamic_import' },
  { pattern: /\brequire\s*\(/i, reason: 'cjs_require' },
  { pattern: /\b(?:eval|Function)\s*\(/, reason: 'dynamic_eval' },
  { pattern: /\bdocument\s*\.\s*cookie\b/i, reason: 'cookie_access' },
  { pattern: /\b(?:localStorage|sessionStorage|indexedDB)\b/i, reason: 'storage_access' },
  { pattern: /\bwindow\s*\.\s*(?:open|parent|top|opener|location)\b/i, reason: 'window_escape' },
  { pattern: /\b(?:parent|top)\s*\.\s*postMessage\b/i, reason: 'parent_postmessage' },
  { pattern: /\blocation\s*\.\s*(?:href|replace|assign|reload)\b/i, reason: 'location_escape' },
  { pattern: /\bdocument\s*\.\s*(?:write|writeln|createElement\s*\(\s*['"`](?:script|iframe|object|embed))/i, reason: 'dom_injection' },
  { pattern: /https?:\/\//i, reason: 'external_url' },
  { pattern: /<\/script/i, reason: 'script_breakout' },
  { pattern: /\bwhile\s*\(\s*true\s*\)/i, reason: 'infinite_loop' },
  { pattern: /\bfor\s*\(\s*;\s*;\s*\)/i, reason: 'infinite_loop' },
];

const THIRD_PARTY_BRAND_PATTERN =
  /\b(?:gemini|veo|omni|google\s+ai|openai|gpt[-\s]?\d*|chatgpt|dall-?e|midjourney|sora|runway|cloudflare|flux(?:\.?\d*)?|pollinations)\b/gi;

export function stripThirdPartyBrands(text: string, fallback = 'Vortex Cinema Scene'): string {
  const cleaned = text.replace(THIRD_PARTY_BRAND_PATTERN, 'Vortex').replace(/\s+/g, ' ').trim();
  return cleaned || fallback;
}

export function inferCinemaAudioMood(prompt: string): CinemaAudioMood {
  const p = prompt.toLowerCase();
  if (/\b(?:cyber|neon|tokyo|synth|city|hacker|matrix|laser|car|drift|rain)\b/.test(p)) {
    return 'cyber';
  }
  if (/\b(?:solar|planet|space|cosmos|galaxy|nebula|star|orbit|astronaut|rocket|black\s*hole|eclipse|moon)\b/.test(p)) {
    return 'cosmos';
  }
  if (/\b(?:ocean|sea|wave|underwater|whale|dolphin|coral|water|river|lake|fish|island|rainforest)\b/.test(p)) {
    return 'ocean';
  }
  if (/\b(?:dragon|fire|flame|volcano|lava|inferno|phoenix|meteor|explosion|samurai|battle|lightning|storm)\b/.test(p)) {
    return 'fire';
  }
  if (/\b(?:forest|jungle|mountain|nature|garden|flower|sakura|cherry|blossom|sunrise|sunset|bird|meadow|waterfall)\b/.test(p)) {
    return 'nature';
  }
  if (/\b(?:world\s*cup|stadium|trophy|victory|champion|hero|war|kingdom|castle|concert|festival|epic)\b/.test(p)) {
    return 'epic';
  }
  return 'calm';
}

export function sanitizeCinemaCode(rawCode: string): {
  valid: boolean;
  code: string;
  reason?: string;
} {
  if (typeof rawCode !== 'string') {
    return { valid: false, code: '', reason: 'not_a_string' };
  }

  let code = rawCode.trim();
  // Strip outer markdown code fences if present
  const fenceMatch = code.match(/```(?:javascript|js|ts|html)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    code = fenceMatch[1].trim();
  }

  // If the model accidentally returned a full HTML document, extract the inline <script> body
  if (/<html|<body|<canvas/i.test(code) && /<script/i.test(code)) {
    const scriptMatches = [...code.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)];
    if (scriptMatches.length > 0) {
      code = scriptMatches.map((m) => m[1]).join('\n').trim();
    }
  }

  if (code.length < 80) {
    return { valid: false, code: '', reason: 'too_short' };
  }
  if (code.length > 48000) {
    return { valid: false, code: '', reason: 'too_long' };
  }

  for (const rule of FORBIDDEN_CODE_PATTERNS) {
    if (rule.pattern.test(code)) {
      return { valid: false, code: '', reason: rule.reason };
    }
  }

  // Must actually render frames on the canvas context
  const hasDrawFn =
    /\bfunction\s+draw\s*\(/.test(code) ||
    /\b(?:const|let|var)\s+draw\s*=/.test(code) ||
    /\bdraw\s*=\s*(?:\([^)]*\)|[a-zA-Z_$][\w$]*)\s*=>/.test(code);
  const usesCanvasApi =
    /\bctx\s*\.\s*(?:fillRect|arc|beginPath|lineTo|moveTo|stroke|fill|createRadialGradient|createLinearGradient|ellipse|bezierCurveTo|quadraticCurveTo|drawImage|fillText)\b/.test(
      code,
    );

  if (!hasDrawFn || !usesCanvasApi) {
    return { valid: false, code: '', reason: 'missing_draw_routine' };
  }

  return { valid: true, code };
}

export interface ParsedCinemaResponse {
  title: string;
  mood: string;
  audioMood: CinemaAudioMood;
  enhancedPrompt: string;
  code: string;
}

export function parseCinemaGenerationPayload(
  rawText: string,
  fallbackPrompt: string,
): ParsedCinemaResponse | null {
  if (typeof rawText !== 'string' || !rawText.trim()) return null;

  const trimmed = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: Partial<{
    title: string;
    mood: string;
    audioMood: string;
    enhancedPrompt: string;
    code: string;
  }> | null = null;

  try {
    parsed = JSON.parse(trimmed) as Partial<{
      title: string;
      mood: string;
      audioMood: string;
      enhancedPrompt: string;
      code: string;
    }>;
  } catch {
    // Attempt extracting JSON object substring if surrounded by commentary
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as typeof parsed;
      } catch {
        parsed = null;
      }
    }
  }

  if (parsed && typeof parsed.code === 'string') {
    const check = sanitizeCinemaCode(parsed.code);
    if (!check.valid) return null;

    const rawAudio = typeof parsed.audioMood === 'string' ? parsed.audioMood.trim().toLowerCase() : '';
    const audioMood: CinemaAudioMood = VALID_AUDIO_MOODS.includes(rawAudio as CinemaAudioMood)
      ? (rawAudio as CinemaAudioMood)
      : inferCinemaAudioMood(fallbackPrompt);

    const rawTitle =
      typeof parsed.title === 'string' && parsed.title.trim()
        ? parsed.title.trim().slice(0, 68)
        : fallbackPrompt.slice(0, 56);
    const rawMood =
      typeof parsed.mood === 'string' && parsed.mood.trim()
        ? parsed.mood.trim().slice(0, 44)
        : 'Cinematic 60fps Motion';
    const rawEnhanced =
      typeof parsed.enhancedPrompt === 'string' && parsed.enhancedPrompt.trim()
        ? parsed.enhancedPrompt.trim().slice(0, 1400)
        : fallbackPrompt;

    return {
      title: stripThirdPartyBrands(rawTitle, 'Vortex Cinema Scene'),
      mood: stripThirdPartyBrands(rawMood, 'Cinematic 60fps Motion'),
      audioMood,
      enhancedPrompt: stripThirdPartyBrands(rawEnhanced, fallbackPrompt),
      code: check.code,
    };
  }

  // Fallback: model returned pure JS instead of JSON
  const check = sanitizeCinemaCode(rawText);
  if (!check.valid) return null;

  return {
    title: stripThirdPartyBrands(fallbackPrompt.slice(0, 56), 'Vortex Cinema Scene'),
    mood: 'Cinematic 60fps Motion',
    audioMood: inferCinemaAudioMood(fallbackPrompt),
    enhancedPrompt: stripThirdPartyBrands(fallbackPrompt, 'Vortex Cinema Scene'),
    code: check.code,
  };
}

export function buildCinemaCodeSystemInstruction(
  aspectRatio: '16:9' | '9:16',
): string {
  const W = aspectRatio === '9:16' ? 720 : CINEMA_LOGICAL_WIDTH;
  const H = aspectRatio === '9:16' ? 1280 : CINEMA_LOGICAL_HEIGHT;

  return `You are Vortex Cinema Engine, a world-class generative motion graphics artist and creative technologist.
Create a breathtaking, richly layered, ultra-smooth 60fps HTML5 Canvas 2D cinematic animation script tailored 100% specifically to the user's exact request.

Return ONLY a valid JSON object matching this exact structure (no markdown commentary outside JSON):
{
  "title": "Concise cinematic title (2-6 words)",
  "mood": "Short mood label (2-4 words, e.g. Neon Rain Noir)",
  "audioMood": "one of: cyber | cosmos | ocean | fire | nature | epic | calm",
  "enhancedPrompt": "1 rich paragraph describing camera motion, volumetric lighting, particles, textures, depth layers, and mood.",
  "code": "Self-contained JavaScript implementing setup(W, H, rand) and draw(ctx, W, H, t, dt)"
}

CRITICAL ARTISTIC & QUALITY REQUIREMENTS for "code":
1. Logical canvas coordinate space is EXACTLY W=${W}, H=${H} (automatically scaled with crisp Retina DPR and responsive sizing by the player runtime).
2. Implement TWO functions:
   - \`function setup(W, H, rand)\`: Pre-allocate ALL particles, stars, buildings, planets, clouds, raindrop arrays, waves, dragon spine segments, trees, etc. using deterministic \`rand()\` (returns 0..1). Reset state cleanly when setup runs again on Replay!
   - \`function draw(ctx, W, H, t, dt)\`: Render ONE full cinematic frame at elapsed time \`t\` (seconds, starts at 0) and delta \`dt\` (seconds, clamped <= 0.05).
3. Make the animation LOOK LIKE A FEATURE FILM / AAA MOTION PIECE — NOT stick figures or blank gradients:
   - Deep atmospheric sky/background with layered multi-stop gradients, radial horizon blooms, subtle film grain or vignette.
   - At least 4 distinct parallax depth layers (far backdrop, mid architecture/nebula/terrain, focal hero subject with rich articulated geometry & glowing rim highlights, foreground bokeh/rain/embers/reflections).
   - Dynamic camera motion (smooth dolly push, slow orbit drift, parallax pan, subtle breathing sway) derived smoothly from \`t\`.
   - Rich lighting: volumetric god-rays/light shafts, additive glow (\`globalCompositeOperation = 'lighter'\` restored safely with \`ctx.save()\`/\`ctx.restore()\`), specular wet reflections on ground/water if appropriate, soft shadows.
   - For a **solar system / 3D space scene**: draw a radiant multi-corona Sun, tilted elliptical orbit rings with perspective depth sorting (draw behind-Sun vs in-front-of-Sun planets!), textured/banded planets (Saturn with tilted layered rings, Earth with continents & cloud glow, Jupiter bands, Mars rust), orbiting moons, twinkling multi-scale starfield, nebula dust clouds, shooting comet with glowing tail.
   - For a **neon cyberpunk city in rain**: perspective horizon vanishing point, towering layered skyscrapers with animated lit windows, glowing kanji-free geometric neon signage/billboards, flying hover-traffic light trails moving between depth layers, wet reflective street puddles reflecting the neon glow vertically, slanted diagonal rain streaks with splash ripples, volumetric haze & moody cyan/magenta/amber palette.
   - For a **dragon / creature / vehicle / nature scene**: draw articulated sinusoidal spine/wings/fins/body segments with glowing scales/embers/trail ribbons, NOT a tiny triangle!
   - For **any other prompt**: faithfully invent bespoke geometric art, physics, lighting, and atmosphere specific to the exact requested subject!
4. PERFORMANCE: Keep loops fast for silky 60fps (avoid heavy per-frame \`ctx.filter = 'blur(...)'\`, avoid giant nested pixel loops or excessive \`shadowBlur > 24\` inside big particle loops; prefer precomputed radial gradients & additive alpha circles for glows!).
5. SAFETY & PURITY (strictly enforced — code failing these checks is rejected):
   - NO \`fetch\`, \`XMLHttpRequest\`, \`WebSocket\`, \`http://\`, \`https://\`, external images/fonts/CDNs.
   - NO \`localStorage\`, \`sessionStorage\`, \`document.cookie\`, \`window.open\`, \`location\`, \`parent\`, \`top\`, \`eval\`, \`Function\`, \`import\`, \`require\`, or \`while(true)\`.
   - NO \`requestAnimationFrame\` inside \`code\` (the runtime calls \`draw(ctx, W, H, t, dt)\` at 60fps automatically!).
   - Helper functions already in scope: \`clamp(v, min, max)\`, \`lerp(a, b, t)\`, \`smoothstep(e0, e1, x)\`, \`glow(ctx, x, y, r, color, alpha)\`.
   - Always call \`ctx.save()\` / \`ctx.restore()\` cleanly around transforms, blend modes, and alpha changes.
   - Never throw errors; guard against division by zero or negative radii in \`arc()\` / \`createRadialGradient()\`.
   - Never mention any third-party AI model or provider name in titles, text, or mood.`;
}

function escapeJsonForInlineScript(value: string): string {
  return value
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildSandboxedCinemaSrcDoc(spec: CinemaSceneSpec): string {
  const W = spec.aspectRatio === '9:16' ? 720 : CINEMA_LOGICAL_WIDTH;
  const H = spec.aspectRatio === '9:16' ? 1280 : CINEMA_LOGICAL_HEIGHT;
  const safeTitle = escapeJsonForInlineScript(stripThirdPartyBrands(spec.title, 'Vortex Cinema'));
  const safeAudioMood = escapeJsonForInlineScript(
    VALID_AUDIO_MOODS.includes(spec.audioMood) ? spec.audioMood : 'calm',
  );
  const safeSeed = Number.isFinite(spec.seed) ? Math.abs(Math.floor(spec.seed)) || 42 : 42;
  // Prevent closing the inline script tag inside user-generated code
  const safeCode = spec.code.replace(/<\/script/gi, '<\\/script');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; connect-src 'none';" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body {
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #04050a;
    user-select: none;
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
</style>
</head>
<body>
<canvas id="vortex-canvas"></canvas>
<script>
window.addEventListener('error', function (ev) {
  try {
    window.parent.postMessage({ type: 'VORTEX_CINEMA_ERROR', message: String((ev && ev.message) || 'Script error') }, '*');
  } catch (_e) {}
});
</script>
<script>
(function () {
  var LOGICAL_W = ${W};
  var LOGICAL_H = ${H};
  var BASE_SEED = ${safeSeed};
  var AUDIO_MOOD = "${safeAudioMood}";
  var canvas = document.getElementById('vortex-canvas');
  var ctx = canvas.getContext('2d', { alpha: false });

  var state = {
    paused: false,
    muted: true,
    time: 0,
    lastTs: null,
    errorSent: false,
    rafId: 0,
  };

  function postStatus(type, extra) {
    try {
      var msg = { type: type };
      if (extra) {
        for (var k in extra) {
          if (Object.prototype.hasOwnProperty.call(extra, k)) msg[k] = extra[k];
        }
      }
      window.parent.postMessage(msg, '*');
    } catch (_e) {}
  }

  function makeRand(seed) {
    var s = (Math.abs(Math.floor(seed)) || 42) >>> 0;
    return function () {
      s = (Math.imul(1664525, s) + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // Built-in creative helpers available to generated animation code
  function clamp(v, min, max) { return v < min ? min : v > max ? max : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smoothstep(e0, e1, x) {
    var t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  }
  function glow(c, x, y, r, color, alpha) {
    if (!Number.isFinite(r) || r <= 0.1) return;
    c.save();
    c.globalAlpha = clamp(alpha == null ? 0.5 : alpha, 0, 1);
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function resize() {
    var rect = canvas.getBoundingClientRect();
    var cssW = Math.max(1, rect.width || window.innerWidth || LOGICAL_W);
    var cssH = Math.max(1, rect.height || window.innerHeight || LOGICAL_H);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  // Subtle ambient Web Audio soundscape tuned to scene mood
  var audioCtx = null;
  var masterGain = null;
  var audioStarted = false;

  function ensureAudio() {
    if (audioStarted) return true;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      audioCtx = new AC();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0;
      masterGain.connect(audioCtx.destination);

      var filter = audioCtx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value =
        AUDIO_MOOD === 'cyber' ? 540 :
        AUDIO_MOOD === 'fire' ? 620 :
        AUDIO_MOOD === 'ocean' ? 360 :
        AUDIO_MOOD === 'cosmos' ? 460 :
        480;
      filter.connect(masterGain);

      var freqs =
        AUDIO_MOOD === 'cyber' ? [65.41, 98.0, 130.81] :
        AUDIO_MOOD === 'cosmos' ? [55.0, 82.41, 164.81] :
        AUDIO_MOOD === 'fire' ? [73.42, 110.0, 146.83] :
        AUDIO_MOOD === 'epic' ? [82.41, 123.47, 164.81] :
        AUDIO_MOOD === 'ocean' ? [98.0, 146.83, 196.0] :
        AUDIO_MOOD === 'nature' ? [110.0, 164.81, 220.0] :
        [98.0, 146.83, 220.0];

      for (var i = 0; i < freqs.length; i++) {
        var osc = audioCtx.createOscillator();
        osc.type = i === 0 ? 'sine' : (AUDIO_MOOD === 'cyber' ? 'sawtooth' : 'triangle');
        osc.frequency.value = freqs[i];
        var g = audioCtx.createGain();
        g.gain.value = i === 0 ? 0.08 : 0.025;
        osc.connect(g).connect(filter);
        osc.start();
      }

      // Soft filtered ambient texture noise (rain / ocean / wind / cosmos hiss)
      if (AUDIO_MOOD === 'cyber' || AUDIO_MOOD === 'ocean' || AUDIO_MOOD === 'nature' || AUDIO_MOOD === 'fire') {
        var bufLen = audioCtx.sampleRate * 2;
        var buf = audioCtx.createBuffer(1, bufLen, audioCtx.sampleRate);
        var data = buf.getChannelData(0);
        for (var j = 0; j < bufLen; j++) {
          data[j] = (Math.random() * 2 - 1) * 0.25;
        }
        var noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        noise.loop = true;
        var nf = audioCtx.createBiquadFilter();
        nf.type = AUDIO_MOOD === 'cyber' ? 'bandpass' : 'lowpass';
        nf.frequency.value = AUDIO_MOOD === 'cyber' ? 1400 : AUDIO_MOOD === 'ocean' ? 320 : 680;
        var ng = audioCtx.createGain();
        ng.gain.value = AUDIO_MOOD === 'cyber' ? 0.045 : 0.032;
        noise.connect(nf).connect(ng).connect(masterGain);
        noise.start();
      }

      audioStarted = true;
      return true;
    } catch (_err) {
      return false;
    }
  }

  function syncAudioGain() {
    if (!audioCtx || !masterGain) return;
    try {
      var target = (!state.muted && !state.paused) ? 0.55 : 0;
      if (!state.muted && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(function () {});
      }
      masterGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.25);
    } catch (_err) {}
  }

  // Safely compile & isolate the generated setup/draw routines
  var userSetup = null;
  var userDraw = null;

  try {
    ${safeCode}
    if (typeof setup === 'function') userSetup = setup;
    if (typeof draw === 'function') userDraw = draw;
  } catch (err) {
    state.errorSent = true;
    postStatus('VORTEX_CINEMA_ERROR', { message: String(err && err.message || err) });
    return;
  }

  if (!userDraw) {
    state.errorSent = true;
    postStatus('VORTEX_CINEMA_ERROR', { message: 'Missing draw() function.' });
    return;
  }

  function runSetup() {
    if (!userSetup) return;
    try {
      userSetup(LOGICAL_W, LOGICAL_H, makeRand(BASE_SEED));
    } catch (err) {
      if (!state.errorSent) {
        state.errorSent = true;
        postStatus('VORTEX_CINEMA_ERROR', { message: String(err && err.message || err) });
      }
    }
  }

  function renderFrame(dt) {
    if (!ctx || state.errorSent) return;
    var cw = canvas.width;
    var ch = canvas.height;
    var scaleX = cw / LOGICAL_W;
    var scaleY = ch / LOGICAL_H;
    var scale = Math.max(scaleX, scaleY);
    var offsetX = (cw - LOGICAL_W * scale) * 0.5;
    var offsetY = (ch - LOGICAL_H * scale) * 0.5;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04050a';
    ctx.fillRect(0, 0, cw, ch);
    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    try {
      userDraw(ctx, LOGICAL_W, LOGICAL_H, state.time, dt);
    } catch (err) {
      state.errorSent = true;
      postStatus('VORTEX_CINEMA_ERROR', { message: String(err && err.message || err) });
    }
    ctx.restore();
  }

  function tick(ts) {
    if (state.errorSent) return;
    var dt = 0;
    if (state.lastTs !== null) {
      dt = Math.min(0.05, Math.max(0, (ts - state.lastTs) / 1000));
    }
    state.lastTs = ts;

    if (!state.paused) {
      state.time += dt;
      renderFrame(dt);
    }
    state.rafId = window.requestAnimationFrame(tick);
  }

  window.addEventListener('message', function (ev) {
    var d = ev && ev.data;
    if (!d || d.type !== 'VORTEX_CTRL') return;
    if (d.cmd === 'pause') {
      state.paused = true;
      syncAudioGain();
    } else if (d.cmd === 'play') {
      state.paused = false;
      state.lastTs = null;
      syncAudioGain();
    } else if (d.cmd === 'replay') {
      state.time = 0;
      state.lastTs = null;
      state.paused = false;
      runSetup();
      renderFrame(0.016);
      syncAudioGain();
    } else if (d.cmd === 'mute') {
      state.muted = true;
      syncAudioGain();
    } else if (d.cmd === 'unmute') {
      state.muted = false;
      ensureAudio();
      syncAudioGain();
    }
  });

  window.addEventListener('resize', function () {
    resize();
    renderFrame(0);
  });

  window.onerror = function (msg) {
    if (!state.errorSent) {
      state.errorSent = true;
      postStatus('VORTEX_CINEMA_ERROR', { message: String(msg) });
    }
    return true;
  };

  resize();
  runSetup();
  renderFrame(0.016);
  postStatus('VORTEX_CINEMA_READY');
  state.rafId = window.requestAnimationFrame(tick);
})();
</script>
</body>
</html>`;
}
