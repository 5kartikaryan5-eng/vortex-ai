import type { ChatSession } from '../types/chat';
import type {
  AppBuilderSessionSnapshot,
  AppViewportMode,
  StudioFileMap,
  StudioProjectCategory,
  StudioProjectRecord,
  StudioViewMode,
  StudioVersionSnapshot,
} from '../types/appBuilder';

export const STUDIO_PROJECTS_STORAGE_KEY = 'vortex_studio_projects_v2';
export const LEGACY_STUDIO_PROJECTS_STORAGE_KEY = 'vortex_studio_projects';
const MAX_STUDIO_PROJECTS = 120;
const MAX_VERSIONS_PER_PROJECT = 30;
const PUBLISHED_ID_REGEX = /^[a-zA-Z0-9_-]{6,32}$/;

const VALID_CATEGORIES: readonly StudioProjectCategory[] = [
  'Web App',
  'Game',
  'Dashboard',
  'Tool',
  'Portfolio',
];

export function normalizeStudioCategory(raw: unknown, contextText = ''): StudioProjectCategory {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase();
    const match = VALID_CATEGORIES.find((c) => c.toLowerCase() === clean);
    if (match) return match;
    if (/game|arcade|shooter|racing|puzzle|chess|snake/.test(clean)) return 'Game';
    if (/dash|analytic|finance|expense|budget|tracker|crm/.test(clean)) return 'Dashboard';
    if (/tool|calc|timer|pomodoro|converter|editor|generator/.test(clean)) return 'Tool';
    if (/portfolio|resume|landing|cv|personal|showcase/.test(clean)) return 'Portfolio';
  }
  return classifyStudioCategory(contextText);
}

export function classifyStudioCategory(
  contextText: string,
  files?: StudioFileMap,
): StudioProjectCategory {
  const haystack = `${contextText || ''} ${files?.['app.js']?.slice(0, 1200) || ''}`.toLowerCase();
  if (
    /\b(game|shooter|racing|snake|arcade|tetris|flappy|platformer|chess|tictactoe|tic-tac-toe|canvas|requestanimationframe|highscore|high\s*score|joystick|hitbox|level\s*up)\b/.test(
      haystack,
    )
  ) {
    return 'Game';
  }
  if (
    /\b(dashboard|analytics|expense|budget|finance|ledger|kharcha|revenue|sales|kpi|chart|crm|inventory)\b/.test(
      haystack,
    )
  ) {
    return 'Dashboard';
  }
  if (
    /\b(portfolio|resume|cv|showcase|landing\s*page|personal\s*site|agency|wedding|invitation)\b/.test(
      haystack,
    )
  ) {
    return 'Portfolio';
  }
  if (
    /\b(timer|pomodoro|calculator|converter|stopwatch|clock|unit|password|qr|generator|utility|tool|markdown|json\s*formatter)\b/.test(
      haystack,
    )
  ) {
    return 'Tool';
  }
  return 'Web App';
}

const FALLBACK_SVG_PLACEHOLDER = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 240"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs><rect width="400" height="240" rx="16" fill="url(#g)"/><circle cx="200" cy="108" r="28" fill="#38bdf8" fill-opacity="0.18" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="2"/><path d="M188 112l9-10 7 8 5-6 9 12h-30z" fill="#7dd3fc"/><rect x="148" y="152" width="104" height="8" rx="4" fill="#334155"/><rect x="168" y="168" width="64" height="6" rx="3" fill="#1e293b"/></svg>',
)}`;

const UNRELIABLE_IMAGE_URL_REGEX =
  /https?:\/\/(?:via\.placeholder\.com|placehold\.co|placehold\.it|dummyimage\.com|source\.unsplash\.com|lorempixel\.com|placekitten\.com)[^"'\s)]*/gi;

export interface ParsedStudioAppPayload {
  title: string;
  summary: string;
  category: StudioProjectCategory;
  assistantReply: string;
  highlights: string[];
  files: StudioFileMap;
  html: string;
  suggestions: string[];
}

export function isValidPublishedAppId(id: string): boolean {
  return typeof id === 'string' && PUBLISHED_ID_REGEX.test(id.trim());
}

export function escapeHtmlAttribute(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export const DEFAULT_PUBLIC_VORTEX_ORIGIN = 'https://vortex-ai-lplk.onrender.com';

const PREVIEW_HOST_REGEX = /(?:run\.app|ai\.studio|ais-dev|ais-pre|localhost|127\.0\.0\.1)/i;

export function resolvePublicVortexOrigin(origin?: string | null): string {
  const clean = String(origin || '').trim().replace(/\/+$/, '');
  if (!clean || !/^https?:\/\//i.test(clean) || PREVIEW_HOST_REGEX.test(clean)) {
    return DEFAULT_PUBLIC_VORTEX_ORIGIN;
  }
  return clean;
}

export function injectPoweredByVortexBadge(html: string): string {
  if (!html) return html;
  if (/data-vortex-powered-badge/i.test(html)) return html;
  const badge = `<a data-vortex-powered-badge="1" href="${DEFAULT_PUBLIC_VORTEX_ORIGIN}" target="_blank" rel="noopener noreferrer" style="position:fixed;right:14px;bottom:14px;z-index:2147483000;display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:9999px;background:rgba(10,14,25,0.78);border:1px solid rgba(255,255,255,0.14);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#e2e8f0;font-family:Inter,system-ui,-apple-system,sans-serif;font-size:11px;font-weight:600;letter-spacing:0.01em;text-decoration:none;box-shadow:0 8px 24px rgba(0,0,0,0.35);transition:opacity 0.2s ease,transform 0.2s ease;" onmouseover="this.style.transform='translateY(-1px)';this.style.borderColor='rgba(56,189,248,0.45)';" onmouseout="this.style.transform='translateY(0)';this.style.borderColor='rgba(255,255,255,0.14)';"><span style="width:6px;height:6px;border-radius:9999px;background:#38bdf8;box-shadow:0 0 8px rgba(56,189,248,0.8);"></span><span>Powered by Vortex AI</span></a>`;
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${badge}\n</body>`);
  }
  return `${html}\n${badge}`;
}

export function buildWhatsAppShareUrl(shareUrl: string, title: string): string {
  const safeTitle = (title || 'my new app').trim().slice(0, 80);
  const message = `Check out "${safeTitle}" that I just built and published on Vortex AI! 🚀\n${shareUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

export function sanitizeBrokenExternalImages(html: string): string {
  if (!html) return '';
  return html.replace(UNRELIABLE_IMAGE_URL_REGEX, FALLBACK_SVG_PLACEHOLDER);
}

export function sanitizeStudioFileName(rawName: string): string | null {
  const clean = String(rawName || '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.?\//, '')
    .replace(/\.\.+/g, '')
    .replace(/[^a-zA-Z0-9._/-]/g, '');
  if (!clean || clean.length > 64 || clean.endsWith('/')) return null;
  if (!/\.(html|htm|css|js|json|svg)$/i.test(clean)) return null;
  return clean;
}

function stripOuterCodeFence(raw: string): string {
  const trimmed = (raw || '').trim();
  const match = trimmed.match(/^```(?:[a-zA-Z0-9_-]+)?\s*\n([\s\S]*?)\n```$/);
  if (match) return match[1].trim();
  return trimmed
    .replace(/^```(?:html|htm|css|js|javascript|json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

export function sortStudioFileNames(names: string[]): string[] {
  const priority = (name: string): number => {
    const low = name.toLowerCase();
    if (low === 'index.html') return 0;
    if (low === 'styles.css') return 1;
    if (low === 'data.js') return 2;
    if (low === 'app.js') return 3;
    return 10;
  };
  return [...names].sort((a, b) => {
    const pa = priority(a);
    const pb = priority(b);
    if (pa !== pb) return pa - pb;
    return a.localeCompare(b);
  });
}

export function normalizeStudioFiles(rawFiles: StudioFileMap | null | undefined): StudioFileMap {
  const out: StudioFileMap = {};
  if (rawFiles && typeof rawFiles === 'object') {
    for (const [k, v] of Object.entries(rawFiles)) {
      const safeName = sanitizeStudioFileName(k);
      if (!safeName || typeof v !== 'string') continue;
      out[safeName] = stripOuterCodeFence(v);
    }
  }
  return out;
}

export function ensureModernAppLibraries(html: string): string {
  if (!html || !/<html[\s>]/i.test(html)) return html;
  let result = html;
  const headInjections: string[] = [];

  if (!/fonts\.googleapis\.com\/css2\?[^"']*Inter/i.test(result)) {
    headInjections.push(
      '  <link rel="preconnect" href="https://fonts.googleapis.com">',
      '  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>',
      '  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">',
    );
  }
  if (!/cdn\.tailwindcss\.com/i.test(result)) {
    headInjections.push('  <script src="https://cdn.tailwindcss.com"></script>');
  }
  if (!/unpkg\.com\/lucide/i.test(result)) {
    headInjections.push('  <script src="https://unpkg.com/lucide@latest"></script>');
  }

  if (headInjections.length > 0) {
    if (/<style\b[^>]*data-vortex-file=/i.test(result)) {
      result = result.replace(
        /<style\b[^>]*data-vortex-file=/i,
        (m) => `${headInjections.join('\n')}\n${m}`,
      );
    } else if (/<\/head>/i.test(result)) {
      result = result.replace(/<\/head>/i, `${headInjections.join('\n')}\n</head>`);
    } else if (/<head[^>]*>/i.test(result)) {
      result = result.replace(/<head[^>]*>/i, (m) => `${m}\n${headInjections.join('\n')}`);
    } else if (/<html[^>]*>/i.test(result)) {
      result = result.replace(
        /<html[^>]*>/i,
        (m) =>
          `${m}\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n${headInjections.join('\n')}\n</head>`,
      );
    }
  }

  const safeLucideInit =
    '  <script>document.addEventListener("DOMContentLoaded",function(){try{if(window.lucide&&typeof window.lucide.createIcons==="function"){window.lucide.createIcons();}}catch(_){}});try{if(window.lucide&&typeof window.lucide.createIcons==="function"){window.lucide.createIcons();}}catch(_){}</script>';

  if (!/lucide\.createIcons/i.test(result)) {
    if (/<\/body>/i.test(result)) {
      result = result.replace(/<\/body>/i, `${safeLucideInit}\n</body>`);
    } else {
      result += `\n${safeLucideInit}`;
    }
  }

  return result;
}

export function isCompleteAppHtmlDocument(html: string): boolean {
  const clean = (html || '').trim();
  if (clean.length < 180) return false;
  const hasDocStart = /<!doctype\s+html|<html[\s>]/i.test(clean);
  const hasBody = /<body[\s>]/i.test(clean) && /<\/body>/i.test(clean);
  const hasDocEnd = /<\/html>\s*$/i.test(clean);
  return hasDocStart && hasBody && hasDocEnd;
}

export function sanitizeAppHtmlDocument(rawHtml: string, title = 'Vortex App'): string {
  const unfenced = stripOuterCodeFence(rawHtml);
  if (!unfenced) return '';
  const safeImages = sanitizeBrokenExternalImages(unfenced);

  if (/<!doctype\s+html/i.test(safeImages) || /<html[\s>]/i.test(safeImages)) {
    let doc = safeImages;
    if (!/<\/body>/i.test(doc)) {
      doc = /<\/html>/i.test(doc)
        ? doc.replace(/<\/html>/i, '</body>\n</html>')
        : `${doc}\n</body>\n</html>`;
    } else if (!/<\/html>/i.test(doc)) {
      doc += '\n</html>';
    }
    return ensureModernAppLibraries(doc);
  }

  const safeTitle = escapeHtmlAttribute(title.slice(0, 64) || 'Vortex App');
  return ensureModernAppLibraries(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body class="min-h-screen bg-slate-950 text-slate-100 antialiased">
${safeImages}
</body>
</html>`);
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Bundles a multi-file virtual workspace (index.html + CSS + JS) into ONE
 * standalone, self-contained HTML document ready for sandboxed iframe preview,
 * single-file download, or server publishing.
 */
export function bundleStudioFilesToHtml(
  rawFiles: StudioFileMap,
  title = 'Vortex App',
): string {
  const files = normalizeStudioFiles(rawFiles);
  const names = sortStudioFileNames(Object.keys(files));
  if (names.length === 0) return '';

  const htmlFileName =
    names.find((n) => n.toLowerCase() === 'index.html') ||
    names.find((n) => /\.html?$/i.test(n));

  let html = htmlFileName ? files[htmlFileName] : '';
  if (!html) {
    const safeTitle = escapeHtmlAttribute(title || 'Vortex App');
    html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body class="min-h-screen bg-slate-950 text-slate-100 antialiased">
  <div id="app"></div>
</body>
</html>`;
  }

  // Inline all CSS files (replace local <link rel="stylesheet" href="styles.css"> when present)
  const cssFiles = names.filter((n) => /\.css$/i.test(n));
  const extraStyles: string[] = [];
  for (const cssName of cssFiles) {
    const content = files[cssName];
    if (!content.trim()) continue;
    const base = cssName.split('/').pop() || cssName;
    const linkPattern = new RegExp(
      `<link\\b[^>]*href=["'](?:\\.\\/)?(?:${escapeRegExp(cssName)}|${escapeRegExp(base)})["'][^>]*>`,
      'gi',
    );
    const styleBlock = `<style data-vortex-file="${escapeHtmlAttribute(cssName)}">\n${content}\n</style>`;
    if (linkPattern.test(html)) {
      html = html.replace(linkPattern, () => styleBlock);
    } else {
      extraStyles.push(styleBlock);
    }
  }
  if (extraStyles.length > 0) {
    if (/<\/head>/i.test(html)) {
      html = html.replace(/<\/head>/i, `${extraStyles.join('\n')}\n</head>`);
    } else {
      html = `${extraStyles.join('\n')}\n${html}`;
    }
  }

  // Inline all JS files in dependency order (data.js -> others -> app.js)
  const jsFiles = names
    .filter((n) => /\.js$/i.test(n))
    .sort((a, b) => {
      const rank = (n: string) => {
        const l = n.toLowerCase();
        if (l === 'data.js') return 0;
        if (l === 'app.js' || l === 'main.js') return 2;
        return 1;
      };
      return rank(a) - rank(b) || a.localeCompare(b);
    });

  const extraScripts: string[] = [];
  for (const jsName of jsFiles) {
    const content = files[jsName];
    if (!content.trim()) continue;
    const safeJs = content.replace(/<\/script/gi, '<\\/script');
    const base = jsName.split('/').pop() || jsName;
    const scriptTagPattern = new RegExp(
      `<script\\b[^>]*src=["'](?:\\.\\/)?(?:${escapeRegExp(jsName)}|${escapeRegExp(base)})["'][^>]*>\\s*<\\/script>`,
      'gi',
    );
    const scriptBlock = `<script data-vortex-file="${escapeHtmlAttribute(jsName)}">\n${safeJs}\n</script>`;
    if (scriptTagPattern.test(html)) {
      html = html.replace(scriptTagPattern, () => scriptBlock);
    } else {
      extraScripts.push(scriptBlock);
    }
  }
  if (extraScripts.length > 0) {
    if (/<\/body>/i.test(html)) {
      html = html.replace(/<\/body>/i, `${extraScripts.join('\n')}\n</body>`);
    } else {
      html += `\n${extraScripts.join('\n')}`;
    }
  }

  return sanitizeAppHtmlDocument(html, title);
}

/**
 * Splits a single HTML document into a clean modular virtual file workspace
 * (index.html, styles.css, app.js) for legacy migrations or raw HTML responses.
 */
export function splitHtmlIntoStudioFiles(rawHtml: string, title = 'Vortex App'): StudioFileMap {
  const cleanHtml = sanitizeAppHtmlDocument(rawHtml, title);
  if (!cleanHtml) {
    return {
      'index.html': '',
      'styles.css': '',
      'app.js': '',
    };
  }

  const extractedCss: string[] = [];
  let workingHtml = cleanHtml.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (match, inner) => {
    const body = String(inner || '').trim();
    if (body) extractedCss.push(body);
    return '';
  });

  const extractedJs: string[] = [];
  workingHtml = workingHtml.replace(
    /<script\b([^>]*)>([\s\S]*?)<\/script>/gi,
    (match, attrs, inner) => {
      if (/\bsrc\s*=/i.test(String(attrs || ''))) return match;
      const body = String(inner || '').trim();
      if (!body || /lucide\.createIcons/i.test(body) && body.length < 280) {
        return match;
      }
      extractedJs.push(body);
      return '';
    },
  );

  // Inject clean references for styles.css and app.js
  if (!/href=["'](?:\.\/)?styles\.css["']/i.test(workingHtml)) {
    if (/<\/head>/i.test(workingHtml)) {
      workingHtml = workingHtml.replace(
        /<\/head>/i,
        '  <link rel="stylesheet" href="styles.css" />\n</head>',
      );
    }
  }
  if (!/src=["'](?:\.\/)?app\.js["']/i.test(workingHtml)) {
    if (/<\/body>/i.test(workingHtml)) {
      workingHtml = workingHtml.replace(
        /<\/body>/i,
        '  <script src="app.js"></script>\n</body>',
      );
    }
  }

  workingHtml = workingHtml.replace(/\n{3,}/g, '\n\n').trim();

  return {
    'index.html': workingHtml,
    'styles.css':
      extractedCss.join('\n\n').trim() ||
      `/* Custom styles for ${title} */\nbody {\n  font-family: 'Inter', system-ui, -apple-system, sans-serif;\n}\n`,
    'app.js':
      extractedJs.join('\n\n').trim() ||
      `// Interactive logic for ${title}\ndocument.addEventListener('DOMContentLoaded', () => {\n  try { if (window.lucide) window.lucide.createIcons(); } catch (_) {}\n});\n`,
  };
}

/**
 * Injects live console forwarding (log/info/warn/error), runtime error capture,
 * and broken-image SVG fallback STRICTLY inside the preview iframe srcDoc.
 * Never persisted into exported/published HTML or editor files.
 */
export function injectIframeErrorReporter(html: string, channelId: string): string {
  if (!html) return html;
  const safeChannel = JSON.stringify(String(channelId || 'vortex-app-preview'));
  const fallbackImg = JSON.stringify(FALLBACK_SVG_PLACEHOLDER);
  const reporterScript = `<script>
(function(){
  var CHANNEL = ${safeChannel};
  var FALLBACK_IMG = ${fallbackImg};
  var errCount = 0;
  var logCount = 0;
  function formatArg(arg){
    if (arg instanceof Error) return arg.stack || arg.message || String(arg);
    if (typeof arg === 'object' && arg !== null) {
      try { return JSON.stringify(arg); } catch (_) { return String(arg); }
    }
    return String(arg);
  }
  function postConsole(level, message, line){
    if (logCount >= 120) return;
    logCount++;
    try {
      window.parent.postMessage({
        type: 'vortex-app-console',
        channel: CHANNEL,
        level: level,
        message: String(message || '').slice(0, 600),
        line: Number(line || 0)
      }, '*');
    } catch (_) {}
  }
  function reportError(msg, line){
    if (errCount >= 6) return;
    var text = String(msg || '').trim();
    if (!text || /ResizeObserver loop/i.test(text) || /^Script error\\.?$/i.test(text)) return;
    errCount++;
    postConsole('error', text, line);
    try {
      window.parent.postMessage({
        type: 'VORTEX_RUNTIME_ERROR',
        channel: CHANNEL,
        message: text.slice(0, 500),
        line: Number(line || 0)
      }, '*');
      window.parent.postMessage({
        type: 'vortex-app-runtime-error',
        channel: CHANNEL,
        message: text.slice(0, 500),
        line: Number(line || 0)
      }, '*');
    } catch (_) {}
  }
  ['log', 'info', 'warn', 'error'].forEach(function(lvl){
    var orig = console[lvl];
    console[lvl] = function(){
      try {
        var parts = [];
        for (var i = 0; i < arguments.length; i++) parts.push(formatArg(arguments[i]));
        var joined = parts.join(' ').trim();
        if (joined && !/cdn\\.tailwindcss\\.com should not be used/i.test(joined)) {
          if (lvl === 'error') {
            reportError(joined, 0);
          } else {
            postConsole(lvl, joined, 0);
          }
        }
      } catch (_) {}
      if (typeof orig === 'function') return orig.apply(console, arguments);
    };
  });
  window.addEventListener('error', function(e){
    var target = e && e.target;
    if (target && target.tagName === 'IMG' && target.src !== FALLBACK_IMG) {
      target.src = FALLBACK_IMG;
      postConsole('warn', 'Image failed to load — applied clean placeholder.', 0);
      return;
    }
    reportError((e && e.error && e.error.stack) || (e && e.message) || (e && e.error && e.error.message), e && e.lineno);
  }, true);
  window.addEventListener('unhandledrejection', function(e){
    var reason = e && e.reason;
    reportError(reason && (reason.stack || reason.message || String(reason)), 0);
  });
})();
</script>`;

  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (match) => `${match}\n${reporterScript}`);
  }
  return `${reporterScript}\n${html}`;
}

/**
 * Rock-solid preview bundler: inlines styles.css, data.js, and app.js into index.html
 * (preventing local 404 errors) and injects the live runtime telemetry bridge.
 */
export function buildPreviewDocument(
  files: StudioFileMap,
  title: string,
  channelId: string,
): string {
  const bundled = bundleStudioFilesToHtml(files, title);
  if (!bundled) return '';
  return injectIframeErrorReporter(bundled, channelId);
}

function extractAppJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = (rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;
  try {
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(cleaned.slice(start, end + 1));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function normalizeAppSuggestions(raw: unknown, contextText = ''): string[] {
  const fromModel = Array.isArray(raw)
    ? raw
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((s) => s.trim().slice(0, 96))
        .slice(0, 3)
    : [];
  if (fromModel.length >= 2) return fromModel;

  const lower = contextText.toLowerCase();
  if (/game|shooter|snake|arcade|quiz|puzzle|battle/.test(lower)) {
    return ['Add leaderboard & power-ups', 'Add sound effects toggle', 'Add touch controls & difficulty levels'];
  }
  if (/expense|budget|todo|task|habit|tracker|note|gym/.test(lower)) {
    return ['Add interactive analytics chart', 'Add CSV export & import', 'Switch to light/dark theme toggle'];
  }
  return ['Add dark/light theme toggle', 'Add toast notifications & shortcuts', 'Add data export button'];
}

function normalizeHighlights(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((s) => s.replace(/^[-•*]\s*/, '').trim().slice(0, 140))
    .slice(0, 3);
}

export function buildEnhancedAppPromptFallback(rawPrompt: string): string {
  const clean = (rawPrompt || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  return `Build ${clean} with a sleek, modern glassmorphic interface, crisp typography, smooth animations, and effortless mobile and desktop responsiveness. Make every button, filter, form, and interactive control fully functional right away with realistic starter data, helpful feedback toasts, and automatic saving on the user's device.`;
}

function parseFileDelimitedBlocks(text: string): StudioFileMap | null {
  const markerRegex = /===FILE:\s*([^\n=]+?)\s*===/gi;
  const matches: Array<{ name: string; contentStart: number; markerStart: number }> = [];
  let m: RegExpExecArray | null;
  while ((m = markerRegex.exec(text)) !== null) {
    const safeName = sanitizeStudioFileName(m[1]);
    if (safeName) {
      matches.push({
        name: safeName,
        markerStart: m.index,
        contentStart: m.index + m[0].length,
      });
    }
  }
  if (matches.length === 0) return null;

  const files: StudioFileMap = {};
  for (let i = 0; i < matches.length; i++) {
    const current = matches[i];
    const nextStart = i + 1 < matches.length ? matches[i + 1].markerStart : text.length;
    const rawContent = text.slice(current.contentStart, nextStart).trim();
    files[current.name] = stripOuterCodeFence(rawContent);
  }
  return Object.keys(files).length > 0 ? files : null;
}

export function parseMultiFileAppPayload(
  rawText: string,
  fallbackPrompt: string,
): ParsedStudioAppPayload | null {
  const text = (rawText || '').trim();
  if (!text) return null;

  const metaMatch = text.match(/<!--\s*VORTEX_META:\s*(\{[\s\S]*?\})\s*-->/i);
  const metaObj = metaMatch ? extractAppJsonObject(metaMatch[1]) : null;
  const bodyAfterMeta = metaMatch ? text.replace(metaMatch[0], '').trim() : text;

  const deriveMeta = (defaultTitle: string) => {
    const title =
      metaObj && typeof metaObj.title === 'string' && metaObj.title.trim()
        ? metaObj.title.trim().slice(0, 68)
        : defaultTitle.trim().slice(0, 48) || 'Interactive App';
    const assistantReply =
      metaObj && typeof metaObj.assistantReply === 'string' && metaObj.assistantReply.trim()
        ? metaObj.assistantReply.trim().slice(0, 420)
        : `Built "${title}"! Explore Preview, Code, or Split view on the right.`;
    const summary =
      metaObj && typeof metaObj.summary === 'string' && metaObj.summary.trim()
        ? metaObj.summary.trim().slice(0, 180)
        : assistantReply.slice(0, 140);
    const category = normalizeStudioCategory(metaObj?.category, `${title} ${summary} ${fallbackPrompt}`);
    const highlights = normalizeHighlights(metaObj?.highlights);
    const suggestions = normalizeAppSuggestions(metaObj?.suggestions, `${fallbackPrompt} ${title}`);
    return { title, summary, category, assistantReply, highlights, suggestions };
  };

  // Format A (preferred): <!--VORTEX_META:{...}--> + ===FILE: name=== blocks
  const blockFiles = parseFileDelimitedBlocks(bodyAfterMeta);
  if (blockFiles && (blockFiles['index.html'] || Object.keys(blockFiles).length >= 2)) {
    const meta = deriveMeta(fallbackPrompt);
    const normalized = normalizeStudioFiles(blockFiles);
    if (!normalized['styles.css']) {
      normalized['styles.css'] = `/* Styles for ${meta.title} */\nbody {\n  font-family: 'Inter', system-ui, sans-serif;\n}\n`;
    }
    if (!normalized['app.js']) {
      normalized['app.js'] = `// Interactive logic for ${meta.title}\n`;
    }
    const bundledHtml = bundleStudioFilesToHtml(normalized, meta.title);
    if (bundledHtml) {
      return {
        ...meta,
        category: normalizeStudioCategory(metaObj?.category, `${meta.title} ${meta.summary} ${fallbackPrompt}`),
        files: normalized,
        html: bundledHtml,
      };
    }
  }

  // Format B: Meta comment + single HTML document
  if (metaMatch && /<!doctype\s+html|<html[\s>]/i.test(bodyAfterMeta)) {
    const meta = deriveMeta(fallbackPrompt);
    const cleanHtml = sanitizeAppHtmlDocument(bodyAfterMeta, meta.title);
    const files = splitHtmlIntoStudioFiles(cleanHtml, meta.title);
    return {
      ...meta,
      files,
      html: bundleStudioFilesToHtml(files, meta.title) || cleanHtml,
    };
  }

  // Format C: JSON payload with `files` map or `html` string
  const obj = extractAppJsonObject(text);
  if (obj) {
    const title =
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 68)
        : fallbackPrompt.trim().slice(0, 48) || 'Interactive App';
    const assistantReply =
      typeof obj.assistantReply === 'string' && obj.assistantReply.trim()
        ? obj.assistantReply.trim().slice(0, 420)
        : `Created "${title}"! Try interacting with it live on the right.`;
    const summary =
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim().slice(0, 180)
        : assistantReply.slice(0, 140);
    const category = normalizeStudioCategory(obj.category, `${title} ${summary} ${fallbackPrompt}`);
    const highlights = normalizeHighlights(obj.highlights);
    const suggestions = normalizeAppSuggestions(obj.suggestions, `${fallbackPrompt} ${title}`);

    if (obj.files && typeof obj.files === 'object' && !Array.isArray(obj.files)) {
      const normalized = normalizeStudioFiles(obj.files as StudioFileMap);
      if (Object.keys(normalized).length > 0) {
        const html = bundleStudioFilesToHtml(normalized, title);
        if (html) {
          return { title, summary, category, assistantReply, highlights, files: normalized, html, suggestions };
        }
      }
    }

    if (typeof obj.html === 'string' && obj.html.trim().length > 20) {
      const cleanHtml = sanitizeAppHtmlDocument(obj.html, title);
      const files = splitHtmlIntoStudioFiles(cleanHtml, title);
      return { title, summary, category, assistantReply, highlights, files, html: cleanHtml, suggestions };
    }
  }

  // Format D: Raw HTML document fallback
  if (/<!doctype\s+html|<html[\s>]/i.test(text)) {
    const docStart = text.search(/<!doctype\s+html|<html[\s>]/i);
    const docSlice = docStart >= 0 ? text.slice(docStart) : text;
    const titleMatch = docSlice.match(/<title[^>]*>([^<]{1,80})<\/title>/i);
    const title =
      (titleMatch?.[1] && titleMatch[1].trim()) ||
      fallbackPrompt.trim().slice(0, 48) ||
      'Interactive App';
    const cleanHtml = sanitizeAppHtmlDocument(docSlice, title);
    const files = splitHtmlIntoStudioFiles(cleanHtml, title);
    return {
      title,
      summary: `Interactive ${title} workspace built with modular HTML, CSS, and JavaScript.`,
      category: classifyStudioCategory(`${title} ${fallbackPrompt}`, files),
      assistantReply: `Created "${title}"! Explore Preview, Code, or Split view on the right.`,
      highlights: [
        'Modular index.html, styles.css, and app.js ready for live editing',
        'Responsive design with automatic device persistence via localStorage',
      ],
      files,
      html: cleanHtml,
      suggestions: normalizeAppSuggestions(null, `${fallbackPrompt} ${title}`),
    };
  }

  return null;
}

// Keep alias exported for backwards compatibility with existing imports/tests
export function parseAppGeneratorPayload(
  rawText: string,
  fallbackPrompt: string,
): ParsedStudioAppPayload | null {
  return parseMultiFileAppPayload(rawText, fallbackPrompt);
}

export function buildFallbackAppHtml(prompt: string): ParsedStudioAppPayload {
  const lower = (prompt || '').toLowerCase();
  const safePrompt = escapeHtmlAttribute((prompt || 'Interactive App').slice(0, 64));

  if (/timer|pomodoro|clock|stopwatch/.test(lower)) {
    const files: StudioFileMap = {
      'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Focus Pomodoro Studio</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="stylesheet" href="styles.css" />
</head>
<body class="min-h-screen bg-[#070b16] text-slate-100 antialiased">
  <div class="ambient-bg pointer-events-none fixed inset-0"></div>
  <main class="relative mx-auto flex min-h-screen max-w-4xl flex-col items-center justify-center gap-6 px-4 py-8 lg:flex-row lg:items-start">
    <section class="w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/75 p-6 shadow-2xl backdrop-blur-xl">
      <div class="mb-5 flex items-center justify-between">
        <div class="flex items-center gap-2.5">
          <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
            <i data-lucide="timer" class="h-5 w-5"></i>
          </div>
          <div>
            <h1 class="text-sm font-semibold text-white">Focus Studio</h1>
            <p class="text-[11px] text-slate-400" id="sessionsLabel">Completed today: 0</p>
          </div>
        </div>
        <button id="muteBtn" class="flex h-9 w-9 items-center justify-center rounded-xl border border-white/10 bg-slate-800/70 text-slate-300 transition hover:border-sky-400/50 hover:text-white" title="Toggle chime">
          <i data-lucide="volume-2" class="h-4 w-4"></i>
        </button>
      </div>
      <div class="mb-6 grid grid-cols-3 gap-1.5 rounded-2xl border border-white/10 bg-slate-950/60 p-1">
        <button data-mode="focus" class="mode-btn rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition">Focus 25m</button>
        <button data-mode="short" class="mode-btn rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:text-white">Short 5m</button>
        <button data-mode="long" class="mode-btn rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:text-white">Long 15m</button>
      </div>
      <div class="relative mx-auto mb-6 flex h-56 w-56 items-center justify-center">
        <svg class="h-full w-full -rotate-90" viewBox="0 0 220 220">
          <circle cx="110" cy="110" r="96" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="10" />
          <circle id="progressRing" class="ring-progress" cx="110" cy="110" r="96" fill="none" stroke="#38bdf8" stroke-width="10" stroke-linecap="round" stroke-dasharray="603.19" stroke-dashoffset="0" />
        </svg>
        <div class="absolute inset-0 flex flex-col items-center justify-center">
          <span id="clock" class="font-mono text-5xl font-bold tracking-tight tabular-nums text-white">25:00</span>
          <span id="modeCaption" class="mt-1 text-xs font-medium uppercase tracking-widest text-sky-400">Deep Work</span>
        </div>
      </div>
      <div class="flex items-center justify-center gap-3">
        <button id="toggleBtn" class="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-sky-500 px-5 text-sm font-semibold text-slate-950 shadow-lg shadow-sky-500/25 transition hover:bg-sky-400">
          <i data-lucide="play" class="h-4 w-4"></i>
          <span id="toggleText">Start Focus</span>
        </button>
        <button id="resetBtn" class="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-slate-800/80 text-slate-200 transition hover:bg-slate-700" title="Reset">
          <i data-lucide="rotate-ccw" class="h-4 w-4"></i>
        </button>
      </div>
    </section>
    <section class="w-full max-w-md rounded-3xl border border-white/10 bg-slate-900/75 p-6 shadow-2xl backdrop-blur-xl">
      <div class="mb-4 flex items-center justify-between">
        <h2 class="flex items-center gap-2 text-sm font-semibold text-white"><i data-lucide="list-checks" class="h-4 w-4 text-sky-400"></i>Session Notes & Tasks</h2>
        <span id="taskCount" class="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">0/0</span>
      </div>
      <form id="taskForm" class="mb-4 flex gap-2">
        <input id="taskInput" type="text" placeholder="Add a study or focus goal..." class="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none" />
        <button type="submit" class="inline-flex h-10 items-center justify-center rounded-xl bg-sky-600 px-3.5 text-xs font-semibold text-white hover:bg-sky-500">Add</button>
      </form>
      <ul id="taskList" class="space-y-2"></ul>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
      'styles.css': `body {
  font-family: 'Inter', system-ui, sans-serif;
}
.ambient-bg {
  background: radial-gradient(circle at 20% 15%, rgba(56, 189, 248, 0.16), transparent 40%),
              radial-gradient(circle at 80% 80%, rgba(99, 102, 241, 0.14), transparent 45%);
}
.ring-progress {
  transition: stroke-dashoffset 0.5s ease, stroke 0.3s ease;
}`,
      'app.js': `const MODES = {
  focus: { sec: 1500, label: 'Deep Work', color: '#38bdf8' },
  short: { sec: 300, label: 'Short Break', color: '#34d399' },
  long: { sec: 900, label: 'Long Break', color: '#a78bfa' }
};
const CIRC = 2 * Math.PI * 96;
let mode = 'focus', left = 1500, timer = null, muted = false;
let completed = 0, tasks = [];
try {
  completed = Number(localStorage.getItem('vx_pomo_done') || '0');
  tasks = JSON.parse(localStorage.getItem('vx_pomo_tasks') || '[]');
} catch (_) {}
if (!Array.isArray(tasks) || !tasks.length) {
  tasks = [
    { id: 1, text: 'Complete one deep-work sprint', done: false },
    { id: 2, text: 'Review key takeaways', done: false }
  ];
}
const clockEl = document.getElementById('clock');
const ringEl = document.getElementById('progressRing');
const capEl = document.getElementById('modeCaption');
const togText = document.getElementById('toggleText');
const sessEl = document.getElementById('sessionsLabel');

function playChime() {
  if (muted) return;
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [523, 659, 784].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.14);
      g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.14 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.14 + 0.5);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.14); o.stop(ctx.currentTime + i * 0.14 + 0.52);
    });
  } catch (_) {}
}
function draw() {
  clockEl.textContent = String(Math.floor(left / 60)).padStart(2, '0') + ':' + String(left % 60).padStart(2, '0');
  ringEl.style.strokeDashoffset = String(CIRC * (1 - left / MODES[mode].sec));
  ringEl.style.stroke = MODES[mode].color;
  capEl.textContent = MODES[mode].label;
  capEl.style.color = MODES[mode].color;
  sessEl.textContent = 'Completed today: ' + completed;
}
function save() {
  try { localStorage.setItem('vx_pomo_tasks', JSON.stringify(tasks)); } catch (_) {}
}
function render() {
  const list = document.getElementById('taskList');
  document.getElementById('taskCount').textContent = tasks.filter(t => t.done).length + '/' + tasks.length;
  list.innerHTML = '';
  tasks.forEach(t => {
    const li = document.createElement('li');
    li.className = 'flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2.5 text-xs';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'flex min-w-0 flex-1 items-center gap-2.5 text-left';
    b.innerHTML = '<span class="flex h-4 w-4 shrink-0 items-center justify-center rounded border ' + (t.done ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300' : 'border-slate-600') + '">' + (t.done ? '✓' : '') + '</span><span class="truncate ' + (t.done ? 'line-through text-slate-500' : 'text-slate-100') + '"></span>';
    b.querySelectorAll('span')[1].textContent = t.text;
    b.onclick = () => { t.done = !t.done; save(); render(); };
    const d = document.createElement('button');
    d.type = 'button'; d.className = 'text-slate-500 hover:text-rose-400'; d.textContent = '✕';
    d.onclick = () => { tasks = tasks.filter(x => x.id !== t.id); save(); render(); };
    li.append(b, d); list.append(li);
  });
}
document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.onclick = () => {
    clearInterval(timer); timer = null; mode = btn.dataset.mode; left = MODES[mode].sec;
    document.querySelectorAll('.mode-btn').forEach(b => b.className = b === btn
      ? 'mode-btn rounded-xl bg-sky-600 px-3 py-2 text-xs font-semibold text-white transition'
      : 'mode-btn rounded-xl px-3 py-2 text-xs font-medium text-slate-400 transition hover:text-white');
    togText.textContent = 'Start ' + (mode === 'focus' ? 'Focus' : 'Break');
    draw();
  };
});
document.getElementById('toggleBtn').onclick = () => {
  if (timer) { clearInterval(timer); timer = null; togText.textContent = 'Resume'; return; }
  togText.textContent = 'Pause';
  timer = setInterval(() => {
    if (left > 0) { left--; draw(); }
    else {
      clearInterval(timer); timer = null; playChime();
      if (mode === 'focus') { completed++; try { localStorage.setItem('vx_pomo_done', String(completed)); } catch (_) {} }
      left = MODES[mode].sec; togText.textContent = 'Start'; draw();
    }
  }, 1000);
};
document.getElementById('resetBtn').onclick = () => { clearInterval(timer); timer = null; left = MODES[mode].sec; togText.textContent = 'Start'; draw(); };
document.getElementById('muteBtn').onclick = () => { muted = !muted; document.getElementById('muteBtn').classList.toggle('opacity-50', muted); };
document.getElementById('taskForm').onsubmit = e => {
  e.preventDefault();
  const i = document.getElementById('taskInput'), v = i.value.trim();
  if (!v) return; tasks.unshift({ id: Date.now(), text: v, done: false }); i.value = ''; save(); render();
};
draw(); render();
try { if (window.lucide) window.lucide.createIcons(); } catch (_) {}`,
    };
    return {
      title: 'Focus Pomodoro Studio',
      summary: 'Circular focus timer with break modes, gentle sound chime, and saved task checklist.',
      category: 'Tool',
      assistantReply: 'Your modular Focus Pomodoro Studio is live with separate HTML, CSS, and JS files!',
      highlights: [
        'Circular focus timer with Work, Short Break, and Long Break modes plus sound chime',
        'Built-in session task checklist with automatic saving and completed session counter',
      ],
      suggestions: ['Add ambient rain sound', 'Add daily focus goal', 'Switch to light theme'],
      files,
      html: bundleStudioFilesToHtml(files, 'Focus Pomodoro Studio'),
    };
  }

  const title = prompt.trim().slice(0, 44) || 'Interactive Workspace';
  const files: StudioFileMap = {
    'index.html': `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safePrompt}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600&display=swap" rel="stylesheet">
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/lucide@latest"></script>
  <link rel="stylesheet" href="styles.css" />
</head>
<body class="min-h-screen bg-[#070b16] text-slate-100 antialiased">
  <div class="ambient-glow pointer-events-none fixed inset-0"></div>
  <main class="relative mx-auto max-w-2xl px-4 py-10">
    <header class="mb-6 rounded-3xl border border-white/10 bg-slate-900/75 p-6 shadow-2xl backdrop-blur-xl">
      <div class="mb-4 flex items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold tracking-tight text-white">${safePrompt}</h1>
          <p class="mt-0.5 text-xs text-slate-400">Saved automatically on your device.</p>
        </div>
        <div class="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
          <i data-lucide="sparkles" class="h-5 w-5"></i>
        </div>
      </div>
      <div class="grid grid-cols-3 gap-2.5 text-center">
        <div class="rounded-2xl border border-white/10 bg-slate-950/60 p-3">
          <p class="text-[11px] text-slate-400">Total</p>
          <p id="statTotal" class="font-mono text-lg font-bold text-white tabular-nums">0</p>
        </div>
        <div class="rounded-2xl border border-white/10 bg-slate-950/60 p-3">
          <p class="text-[11px] text-slate-400">Active</p>
          <p id="statActive" class="font-mono text-lg font-bold text-sky-400 tabular-nums">0</p>
        </div>
        <div class="rounded-2xl border border-white/10 bg-slate-950/60 p-3">
          <p class="text-[11px] text-slate-400">Done</p>
          <p id="statDone" class="font-mono text-lg font-bold text-emerald-400 tabular-nums">0</p>
        </div>
      </div>
    </header>
    <section class="rounded-3xl border border-white/10 bg-slate-900/75 p-5 shadow-2xl backdrop-blur-xl">
      <form id="addForm" class="mb-3 flex gap-2">
        <input id="itemInput" required placeholder="Add a new item..." class="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950/80 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400/60 focus:outline-none" />
        <button type="submit" class="inline-flex items-center gap-1.5 rounded-xl bg-sky-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400"><i data-lucide="plus" class="h-4 w-4"></i> Add</button>
      </form>
      <div class="mb-4 flex items-center gap-2">
        <input id="searchInput" placeholder="Search items..." class="min-w-0 flex-1 rounded-xl border border-white/10 bg-slate-950/50 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-sky-400/50 focus:outline-none" />
        <button id="clearDoneBtn" type="button" class="rounded-xl border border-white/10 bg-slate-800/80 px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white">Clear done</button>
      </div>
      <ul id="list" class="space-y-2"></ul>
      <p id="emptyMsg" class="hidden py-8 text-center text-xs text-slate-500">No items match right now.</p>
    </section>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
    'styles.css': `body {
  font-family: 'Inter', system-ui, sans-serif;
}
.ambient-glow {
  background: radial-gradient(circle at top, rgba(56, 189, 248, 0.16), transparent 50%);
}`,
    'app.js': `let items = [];
try { items = JSON.parse(localStorage.getItem('vx_studio_items') || '[]'); } catch (_) {}
if (!Array.isArray(items) || !items.length) {
  items = [
    { id: 1, text: 'Click any item to toggle completion', done: false },
    { id: 2, text: 'Add or filter items using the bar above', done: false }
  ];
}
const save = () => { try { localStorage.setItem('vx_studio_items', JSON.stringify(items)); } catch (_) {} };
const render = () => {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();
  const filtered = items.filter(i => i.text.toLowerCase().includes(q));
  const done = items.filter(i => i.done).length;
  document.getElementById('statTotal').textContent = items.length;
  document.getElementById('statActive').textContent = items.length - done;
  document.getElementById('statDone').textContent = done;
  const list = document.getElementById('list');
  list.innerHTML = '';
  document.getElementById('emptyMsg').classList.toggle('hidden', filtered.length > 0);
  filtered.forEach(item => {
    const li = document.createElement('li');
    li.className = 'flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'flex min-w-0 flex-1 items-center gap-3 text-left';
    btn.innerHTML = '<span class="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ' + (item.done ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300' : 'border-slate-600') + '">' + (item.done ? '✓' : '') + '</span><span class="truncate ' + (item.done ? 'line-through text-slate-500' : 'text-slate-100') + '"></span>';
    btn.querySelectorAll('span')[1].textContent = item.text;
    btn.onclick = () => { item.done = !item.done; save(); render(); };
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-rose-500/15 hover:text-rose-300';
    del.textContent = 'Remove';
    del.onclick = () => { items = items.filter(x => x.id !== item.id); save(); render(); };
    li.append(btn, del);
    list.append(li);
  });
};
document.getElementById('addForm').onsubmit = e => {
  e.preventDefault();
  const inp = document.getElementById('itemInput'), v = inp.value.trim();
  if (!v) return;
  items.unshift({ id: Date.now(), text: v, done: false });
  inp.value = '';
  save(); render();
};
document.getElementById('searchInput').oninput = render;
document.getElementById('clearDoneBtn').onclick = () => { items = items.filter(i => !i.done); save(); render(); };
render();
try { if (window.lucide) window.lucide.createIcons(); } catch (_) {}`,
  };

  return {
    title,
    summary: 'Clean responsive tracker with live stats, search filtering, and automatic local saving.',
    category: classifyStudioCategory(`${title} ${prompt}`, files),
    assistantReply: 'Your modular workspace is live! Switch between Preview, Code, and Split modes anytime.',
    highlights: [
      'Clean responsive cards with live stats, search filtering, and instant item controls',
      'Automatic device saving via localStorage so your data stays intact on reload',
    ],
    suggestions: ['Add category filters', 'Add dark/light theme toggle', 'Add CSV export button'],
    files,
    html: bundleStudioFilesToHtml(files, title),
  };
}

export function createStudioId(prefix = 'vx-app'): string {
  const short = Math.random().toString(36).slice(2, 8);
  const stamp = Date.now().toString(36).slice(-4);
  return `${prefix}-${stamp}${short}`;
}

export function createStudioVersionSnapshot(
  existingVersions: readonly StudioVersionSnapshot[],
  files: StudioFileMap,
  label: string,
  summary: string,
  nowMs = Date.now(),
): StudioVersionSnapshot[] {
  const nextNum =
    existingVersions.reduce((max, v) => Math.max(max, v.versionNumber || 0), 0) + 1;
  const snapshot: StudioVersionSnapshot = {
    id: createStudioId('ver'),
    versionNumber: nextNum,
    label: label.trim().slice(0, 60) || `v${nextNum}`,
    summary: summary.trim().slice(0, 140) || `Snapshot v${nextNum}`,
    files: { ...normalizeStudioFiles(files) },
    createdAt: nowMs,
  };
  return [snapshot, ...existingVersions].slice(0, MAX_VERSIONS_PER_PROJECT);
}

export function createStudioProjectRecord(input?: {
  title?: string;
  summary?: string;
  category?: StudioProjectCategory;
  files?: StudioFileMap;
  nowMs?: number;
}): StudioProjectRecord {
  const nowMs = input?.nowMs ?? Date.now();
  const title = (input?.title || 'Untitled App').trim().slice(0, 68);
  const summary = (
    input?.summary || 'Describe your idea to generate a modular interactive app.'
  )
    .trim()
    .slice(0, 180);
  const files = normalizeStudioFiles(input?.files || {});
  const fileNames = sortStudioFileNames(Object.keys(files));
  const versions =
    fileNames.length > 0
      ? createStudioVersionSnapshot([], files, 'Initial build', summary || 'Initial project', nowMs)
      : [];
  const category = normalizeStudioCategory(input?.category, `${title} ${summary}`);
  return {
    id: createStudioId('vx-app'),
    title,
    summary,
    category,
    files,
    activeFile: fileNames[0] || 'index.html',
    versions,
    messages: [],
    suggestions: [],
    viewMode: 'preview',
    viewportMode: 'desktop',
    publishedId: null,
    publishedUrl: null,
    createdAt: nowMs,
    updatedAt: nowMs,
  };
}

export function duplicateStudioProjectRecord(
  source: StudioProjectRecord,
  nowMs = Date.now(),
): StudioProjectRecord {
  const copyTitle = `${source.title.replace(/\s*\(Copy\)$/i, '').slice(0, 60)} (Copy)`;
  return {
    ...source,
    id: createStudioId('vx-app'),
    title: copyTitle,
    category: normalizeStudioCategory(source.category, `${source.title} ${source.summary}`),
    files: { ...source.files },
    versions: source.versions.map((v) => ({ ...v, files: { ...v.files } })),
    messages: source.messages.map((m) => ({ ...m })),
    suggestions: [...source.suggestions],
    publishedId: null,
    publishedUrl: null,
    createdAt: nowMs,
    updatedAt: nowMs,
  };
}

function hydrateStoredProject(item: Partial<StudioProjectRecord> & { id: string; title: string }): StudioProjectRecord {
  const files = normalizeStudioFiles(item.files);
  const summary = (item.summary || 'Modular interactive web app').trim().slice(0, 180);
  return {
    id: item.id,
    title: item.title,
    summary,
    category: normalizeStudioCategory(item.category, `${item.title} ${summary}`),
    files,
    versions: Array.isArray(item.versions)
      ? [...item.versions].sort(
          (a, b) => (Number(b?.versionNumber) || 0) - (Number(a?.versionNumber) || 0),
        )
      : [],
    messages: Array.isArray(item.messages) ? item.messages : [],
    suggestions: Array.isArray(item.suggestions) ? item.suggestions : [],
    activeFile: item.activeFile || 'index.html',
    viewMode: (item.viewMode === 'code' || item.viewMode === 'split'
      ? item.viewMode
      : 'preview') as StudioViewMode,
    viewportMode: (item.viewportMode === 'mobile' || item.viewportMode === 'tablet'
      ? item.viewportMode
      : 'desktop') as AppViewportMode,
    publishedId: item.publishedId || null,
    publishedUrl: item.publishedUrl || null,
    createdAt: Number(item.createdAt || item.updatedAt || Date.now()),
    updatedAt: Number(item.updatedAt || item.createdAt || Date.now()),
  };
}

export function loadStudioProjectsFromStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null,
): StudioProjectRecord[] {
  if (!storage) return [];
  try {
    const rawV2 = storage.getItem(STUDIO_PROJECTS_STORAGE_KEY);
    if (rawV2) {
      const parsed = JSON.parse(rawV2);
      if (Array.isArray(parsed)) {
        return parsed
          .filter(
            (item): item is Partial<StudioProjectRecord> & { id: string; title: string } =>
              Boolean(item && typeof item.id === 'string' && typeof item.title === 'string'),
          )
          .map(hydrateStoredProject)
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .slice(0, MAX_STUDIO_PROJECTS);
      }
    }

    // Automatic migration from legacy `vortex_studio_projects` key into v2 schema
    const rawLegacy = storage.getItem(LEGACY_STUDIO_PROJECTS_STORAGE_KEY);
    if (rawLegacy) {
      const parsedLegacy = JSON.parse(rawLegacy);
      if (Array.isArray(parsedLegacy)) {
        const migrated = parsedLegacy
          .filter(
            (item): item is Partial<StudioProjectRecord> & { id: string; title: string } =>
              Boolean(item && typeof item.id === 'string' && typeof item.title === 'string'),
          )
          .map(hydrateStoredProject)
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
          .slice(0, MAX_STUDIO_PROJECTS);
        if (migrated.length > 0) {
          storage.setItem(STUDIO_PROJECTS_STORAGE_KEY, JSON.stringify(migrated));
        }
        return migrated;
      }
    }

    return [];
  } catch {
    return [];
  }
}

export function saveStudioProjectsToStorage(
  projects: readonly StudioProjectRecord[],
  storage: Pick<Storage, 'setItem'> | null =
    typeof window !== 'undefined' ? window.localStorage : null,
): boolean {
  if (!storage) return false;
  try {
    const trimmed = [...projects]
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, MAX_STUDIO_PROJECTS);
    storage.setItem(STUDIO_PROJECTS_STORAGE_KEY, JSON.stringify(trimmed));
    return true;
  } catch {
    return false;
  }
}

export function formatRelativeTime(timestamp: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function hasAppSnapshotContent(snapshot?: AppBuilderSessionSnapshot | null): boolean {
  if (!snapshot) return false;
  return Boolean(
    snapshot.html.trim() ||
      (snapshot.files && Object.keys(snapshot.files).length > 0) ||
      snapshot.messages.length > 0,
  );
}

export function deriveAppSessionTitle(
  snapshot: AppBuilderSessionSnapshot,
  maxLength = 42,
): string {
  const raw =
    snapshot.title.trim() ||
    snapshot.messages.find((m) => m.role === 'user')?.text.trim() ||
    'App Studio Project';
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

export function upsertAppSessionInList(
  sessions: readonly ChatSession[],
  input: {
    sessionId: string;
    snapshot: AppBuilderSessionSnapshot;
    nowMs?: number;
  },
): ChatSession[] {
  const { sessionId, snapshot, nowMs = Date.now() } = input;
  if (!hasAppSnapshotContent(snapshot)) {
    return [...sessions];
  }

  const autoTitle = deriveAppSessionTitle(snapshot);
  const existing = sessions.find((s) => s.id === sessionId);
  const updated: ChatSession = existing
    ? {
        ...existing,
        kind: 'app',
        title: existing.title || autoTitle,
        updatedAt: nowMs,
        appSnapshot: snapshot,
      }
    : {
        id: sessionId,
        kind: 'app',
        title: autoTitle,
        createdAt: nowMs,
        updatedAt: nowMs,
        messages: [],
        appSnapshot: snapshot,
      };

  return [updated, ...sessions.filter((s) => s.id !== sessionId)];
}
