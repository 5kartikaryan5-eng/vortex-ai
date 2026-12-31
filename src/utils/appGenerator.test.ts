import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PUBLIC_VORTEX_ORIGIN,
  LEGACY_STUDIO_PROJECTS_STORAGE_KEY,
  STUDIO_PROJECTS_STORAGE_KEY,
  buildEnhancedAppPromptFallback,
  buildFallbackAppHtml,
  buildPreviewDocument,
  buildWhatsAppShareUrl,
  bundleStudioFilesToHtml,
  classifyStudioCategory,
  createStudioProjectRecord,
  createStudioVersionSnapshot,
  duplicateStudioProjectRecord,
  ensureModernAppLibraries,
  formatRelativeTime,
  injectIframeErrorReporter,
  injectPoweredByVortexBadge,
  isCompleteAppHtmlDocument,
  isValidPublishedAppId,
  loadStudioProjectsFromStorage,
  normalizeStudioCategory,
  parseMultiFileAppPayload,
  resolvePublicVortexOrigin,
  sanitizeAppHtmlDocument,
  sanitizeBrokenExternalImages,
  sanitizeStudioFileName,
  splitHtmlIntoStudioFiles,
  upsertAppSessionInList,
} from './appGenerator';

test('STUDIO_PROJECTS_STORAGE_KEY uses v2 with automatic migration from legacy key', () => {
  assert.equal(STUDIO_PROJECTS_STORAGE_KEY, 'vortex_studio_projects_v2');
  assert.equal(LEGACY_STUDIO_PROJECTS_STORAGE_KEY, 'vortex_studio_projects');

  const mem = new Map<string, string>();
  mem.set(
    LEGACY_STUDIO_PROJECTS_STORAGE_KEY,
    JSON.stringify([
      {
        id: 'proj-old-1',
        title: 'Neon Space Shooter',
        summary: '60fps Canvas arcade game',
        files: { 'index.html': '<!DOCTYPE html><html><body>Game</body></html>' },
        updatedAt: 5000,
      },
    ]),
  );
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };
  const migrated = loadStudioProjectsFromStorage(storage);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].id, 'proj-old-1');
  assert.equal(migrated[0].category, 'Game');
  assert.ok(mem.get(STUDIO_PROJECTS_STORAGE_KEY));
});

test('classifyStudioCategory and normalizeStudioCategory classify all 5 project types', () => {
  assert.equal(classifyStudioCategory('Neon Space Shooter canvas game'), 'Game');
  assert.equal(classifyStudioCategory('Personal Expense & Budget Tracker dashboard'), 'Dashboard');
  assert.equal(classifyStudioCategory('Focus Pomodoro Timer tool'), 'Tool');
  assert.equal(classifyStudioCategory('Developer Portfolio & Resume showcase'), 'Portfolio');
  assert.equal(classifyStudioCategory('Community Recipe Notes'), 'Web App');
  assert.equal(normalizeStudioCategory('game'), 'Game');
  assert.equal(normalizeStudioCategory(undefined, 'kharcha tracker'), 'Dashboard');
});

test('isValidPublishedAppId allows safe alphanumeric IDs and rejects traversal', () => {
  assert.equal(isValidPublishedAppId('abc123def4'), true);
  assert.equal(isValidPublishedAppId('app_99-xyz'), true);
  assert.equal(isValidPublishedAppId('../etc'), false);
  assert.equal(isValidPublishedAppId('short'), false);
  assert.equal(isValidPublishedAppId('has spaces here'), false);
});

test('sanitizeStudioFileName permits valid web assets and strips traversal', () => {
  assert.equal(sanitizeStudioFileName('index.html'), 'index.html');
  assert.equal(sanitizeStudioFileName('./styles.css'), 'styles.css');
  assert.equal(sanitizeStudioFileName('js/app.js'), 'js/app.js');
  assert.equal(sanitizeStudioFileName('../secret.env'), null);
  assert.equal(sanitizeStudioFileName('run.sh'), null);
});

test('bundleStudioFilesToHtml inlines CSS, data.js, and app.js cleanly with CDN libs', () => {
  const bundled = bundleStudioFilesToHtml(
    {
      'index.html':
        '<!DOCTYPE html><html><head><title>Bundle</title><link rel="stylesheet" href="styles.css"></head><body><h1 id="t">Hi</h1><script src="data.js"></script><script src="app.js"></script></body></html>',
      'styles.css': 'h1 { color: #38bdf8; }',
      'data.js': 'window.ITEMS = [1,2,3];',
      'app.js': 'document.getElementById("t").textContent = "Count: " + window.ITEMS.length;',
    },
    'Bundle',
  );
  assert.match(bundled, /h1 \{ color: #38bdf8; \}/);
  assert.match(bundled, /window\.ITEMS = \[1,2,3\];/);
  assert.match(bundled, /cdn\.tailwindcss\.com/);
  assert.match(bundled, /unpkg\.com\/lucide@latest/);
  assert.match(bundled, /Inter/);
  assert.ok(bundled.indexOf('window.ITEMS = [1,2,3]') < bundled.indexOf('Count:'));
});

test('splitHtmlIntoStudioFiles decomposes single HTML into modular files', () => {
  const files = splitHtmlIntoStudioFiles(
    '<!DOCTYPE html><html><head><title>Split</title><style>.box{padding:8px;}</style></head><body><div class="box">OK</div><script>console.log("hi");</script></body></html>',
    'Split',
  );
  assert.ok(files['index.html']);
  assert.match(files['index.html'], /href="styles\.css"/);
  assert.match(files['index.html'], /src="app\.js"/);
  assert.match(files['styles.css'], /\.box\{padding:8px;\}/);
  assert.match(files['app.js'], /console\.log\("hi"\)/);
});

test('sanitizeAppHtmlDocument strips fences, replaces broken image hosts, and injects Tailwind/Lucide/Fonts', () => {
  const wrapped = sanitizeAppHtmlDocument(
    '<div><img src="https://via.placeholder.com/300x200"></div>',
    'My App',
  );
  assert.match(wrapped, /<!DOCTYPE html>/i);
  assert.match(wrapped, /cdn\.tailwindcss\.com/);
  assert.match(wrapped, /unpkg\.com\/lucide@latest/);
  assert.doesNotMatch(wrapped, /via\.placeholder\.com/);
  assert.match(wrapped, /data:image\/svg\+xml/);

  const withLucide = ensureModernAppLibraries(
    '<!DOCTYPE html><html><head><title>Icon</title></head><body><i data-lucide="star"></i></body></html>',
  );
  assert.match(withLucide, /DOMContentLoaded/);
  assert.match(withLucide, /lucide\.createIcons/);
  assert.match(sanitizeBrokenExternalImages('src="https://source.unsplash.com/random"'), /data:image\/svg\+xml/);
});

test('isCompleteAppHtmlDocument detects truncated vs complete HTML', () => {
  assert.equal(isCompleteAppHtmlDocument('<!DOCTYPE html><html><body>Hi</body></html>'), false);
  assert.equal(
    isCompleteAppHtmlDocument(
      `<!DOCTYPE html><html><head><title>Test</title></head><body>${'<p>x</p>'.repeat(40)}</body></html>`,
    ),
    true,
  );
});

test('injectIframeErrorReporter and buildPreviewDocument emit VORTEX_RUNTIME_ERROR telemetry', () => {
  const base = '<!DOCTYPE html><html><head><title>A</title></head><body><h1>Hi</h1></body></html>';
  const injected = injectIframeErrorReporter(base, 'chan-1');
  assert.match(injected, /vortex-app-console/);
  assert.match(injected, /VORTEX_RUNTIME_ERROR/);
  assert.match(injected, /vortex-app-runtime-error/);
  assert.match(injected, /chan-1/);
  assert.match(injected, /unhandledrejection/);

  const previewDoc = buildPreviewDocument(
    {
      'index.html': '<!DOCTYPE html><html><head><link rel="stylesheet" href="styles.css"></head><body><script src="app.js"></script></body></html>',
      'styles.css': 'body{color:white;}',
      'app.js': 'console.log("ready");',
    },
    'Demo',
    'chan-2',
  );
  assert.match(previewDoc, /body\{color:white;\}/);
  assert.match(previewDoc, /VORTEX_RUNTIME_ERROR/);
  assert.match(previewDoc, /chan-2/);
});

test('parseMultiFileAppPayload parses ===FILE:=== blocks cleanly', () => {
  const raw = `<!--VORTEX_META:{"title":"Expense Hub","summary":"Track daily spending effortlessly.","assistantReply":"Built Expense Hub!","highlights":["Tracks spending","Saves locally"],"suggestions":["Add CSV","Add dark mode","Add goal"]}-->
===FILE: index.html===
<!DOCTYPE html><html><head><title>Expense Hub</title><link rel="stylesheet" href="styles.css"></head><body><h1>Expenses</h1><script src="data.js"></script><script src="app.js"></script></body></html>
===FILE: styles.css===
body { background: #090d16; }
===FILE: data.js===
const SEED = [{ amount: 42 }];
===FILE: app.js===
console.log(SEED.length);`;

  const parsed = parseMultiFileAppPayload(raw, 'expense');
  assert.ok(parsed);
  assert.equal(parsed.title, 'Expense Hub');
  assert.equal(parsed.summary, 'Track daily spending effortlessly.');
  assert.ok(parsed.files['index.html']);
  assert.ok(parsed.files['styles.css']);
  assert.ok(parsed.files['data.js']);
  assert.ok(parsed.files['app.js']);
  assert.match(parsed.html, /const SEED = \[\{ amount: 42 \}\];/);
  assert.equal(parsed.suggestions.length, 3);
});

test('createStudioProjectRecord, versioning, duplication, and relative time helpers', () => {
  const proj = createStudioProjectRecord({
    title: 'Budget App',
    summary: 'Personal budget manager',
    files: { 'index.html': '<!DOCTYPE html><html><body>V1</body></html>', 'styles.css': '', 'app.js': '' },
    nowMs: 1000,
  });
  assert.equal(proj.versions.length, 1);
  assert.equal(proj.versions[0].versionNumber, 1);

  const nextVersions = createStudioVersionSnapshot(
    proj.versions,
    { ...proj.files, 'app.js': 'console.log(2);' },
    'Added chart',
    'Added interactive spending chart',
    2000,
  );
  assert.equal(nextVersions.length, 2);
  assert.equal(nextVersions[0].versionNumber, 2);

  const copy = duplicateStudioProjectRecord({ ...proj, publishedId: 'abc123', publishedUrl: 'https://x' }, 3000);
  assert.notEqual(copy.id, proj.id);
  assert.match(copy.title, /\(Copy\)$/);
  assert.equal(copy.publishedId, null);
  assert.equal(formatRelativeTime(1000, 1500), 'Just now');
});

test('buildFallbackAppHtml returns modular files, enhanced prompt, and WhatsApp share URL', () => {
  const timerApp = buildFallbackAppHtml('Build a pomodoro timer');
  assert.match(timerApp.title, /Pomodoro|Timer/i);
  assert.ok(timerApp.files['index.html']);
  assert.ok(timerApp.files['styles.css']);
  assert.ok(timerApp.files['app.js']);
  assert.match(timerApp.html, /cdn\.tailwindcss\.com/);

  const enhanced = buildEnhancedAppPromptFallback('Habit tracker');
  assert.match(enhanced, /Habit tracker/);
  assert.doesNotMatch(enhanced, /^\s*1\.\s/m);
  assert.match(buildWhatsAppShareUrl('https://example.com/shared-app/abc12345', 'Focus Timer'), /^https:\/\/wa\.me\/\?text=/);
});

test('upsertAppSessionInList persists split view mode cleanly', () => {
  const list = upsertAppSessionInList([], {
    sessionId: 'app-1',
    snapshot: {
      title: 'Habit Tracker',
      html: '<!DOCTYPE html><html><body>Tracker</body></html>',
      files: { 'index.html': '<!DOCTYPE html><html><body>Tracker</body></html>' },
      messages: [{ id: 'm1', role: 'user', text: 'Build a habit tracker', timestamp: 100 }],
      suggestions: ['Add dark mode'],
      viewportMode: 'tablet',
      activePaneMode: 'split',
    },
    nowMs: 2000,
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'app');
  assert.equal(list[0].appSnapshot?.activePaneMode, 'split');
});

test('resolvePublicVortexOrigin replaces run.app, ai.studio, and localhost with clean Vortex domain', () => {
  assert.equal(
    resolvePublicVortexOrigin('https://ais-dev-abc123.asia-southeast1.run.app'),
    DEFAULT_PUBLIC_VORTEX_ORIGIN,
  );
  assert.equal(
    resolvePublicVortexOrigin('https://my-app.ai.studio'),
    DEFAULT_PUBLIC_VORTEX_ORIGIN,
  );
  assert.equal(
    resolvePublicVortexOrigin('http://localhost:3000'),
    DEFAULT_PUBLIC_VORTEX_ORIGIN,
  );
  assert.equal(
    resolvePublicVortexOrigin('http://127.0.0.1:3000'),
    DEFAULT_PUBLIC_VORTEX_ORIGIN,
  );
  assert.equal(
    resolvePublicVortexOrigin('https://vortex-ai-lplk.onrender.com/'),
    'https://vortex-ai-lplk.onrender.com',
  );
  assert.equal(
    resolvePublicVortexOrigin('https://custom.vortex.app'),
    'https://custom.vortex.app',
  );
});

test('injectPoweredByVortexBadge adds sleek corner badge once without duplicates', () => {
  const base = '<!DOCTYPE html><html><head><title>App</title></head><body><h1>Hi</h1></body></html>';
  const once = injectPoweredByVortexBadge(base);
  const twice = injectPoweredByVortexBadge(once);
  assert.match(once, /Powered by Vortex AI/);
  assert.match(once, /data-vortex-powered-badge="1"/);
  assert.equal(once, twice);
});
