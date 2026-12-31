import type { CodeBuildPlan, CodeProjectFile, CodeStarterTemplate } from '../types/code';

export const CODE_STARTER_TEMPLATES: CodeStarterTemplate[] = [
  {
    id: 'whatsapp-status-maker',
    title: 'WhatsApp Status Maker & Downloader App',
    tagline: 'Design HD 9:16 quote statuses with gradients & instant PNG download.',
    category: 'Social App',
    prompt:
      'Build a complete WhatsApp Status Maker & Downloader App with editable text, mood gradient themes, quick Hindi & English quote presets, font controls, live 9:16 canvas preview, and instant PNG download.',
    accent: 'from-emerald-500/30 via-teal-500/20 to-sky-500/20',
  },
  {
    id: 'saas-landing-page',
    title: 'SaaS Landing Page',
    tagline: 'Modern dark startup hero, feature grid, pricing switcher & CTA.',
    category: 'Web App',
    prompt:
      'Build a sleek SaaS Landing Page with a hero section, interactive monthly/yearly pricing toggle, feature bento grid, FAQ accordion, and waitlist signup form.',
    accent: 'from-sky-500/30 via-blue-500/20 to-indigo-500/20',
  },
  {
    id: 'arcade-game-2d',
    title: '2D Arcade Game',
    tagline: 'Playable 60fps Star Dodge arcade canvas game with score & levels.',
    category: 'Game',
    prompt:
      'Build a playable 2D Arcade Game using HTML5 Canvas with keyboard & touch controls, particle explosions, high-score tracking, progressive difficulty, and instant replay.',
    accent: 'from-violet-500/30 via-purple-500/20 to-fuchsia-500/20',
  },
  {
    id: 'fullstack-rest-api',
    title: 'Full-Stack REST API',
    tagline: 'Clean Express + TypeScript task API with validation & tests.',
    category: 'Backend',
    prompt:
      'Build a clean Full-Stack REST API starter with Node.js, Express, TypeScript CRUD endpoints, input validation, error handling middleware, and an interactive API docs preview page.',
    accent: 'from-amber-500/30 via-orange-500/20 to-rose-500/20',
  },
  {
    id: 'ai-portfolio',
    title: 'AI Portfolio',
    tagline: 'Interactive developer portfolio with filterable projects & contact modal.',
    category: 'Portfolio',
    prompt:
      'Build a minimal, high-craft AI Engineer & Developer Portfolio website with animated intro, filterable project showcase cards, skills overview, and working contact form.',
    accent: 'from-cyan-500/30 via-sky-500/20 to-blue-500/20',
  },
];

export interface StarterTemplateBundle {
  plan: CodeBuildPlan;
  files: CodeProjectFile[];
  summary: string;
}

const WHATSAPP_STATUS_BUNDLE: StarterTemplateBundle = {
  summary: 'Built a ready-to-use WhatsApp Status Maker & Downloader App with live HD 9:16 canvas rendering and instant PNG export.',
  plan: {
    title: 'WhatsApp Status Maker & Downloader',
    summary: 'Single-page web studio that composes 9:16 WhatsApp Status images on an HTML5 Canvas with instant PNG download.',
    architecture: 'Modular HTML layout + sleek dark studio stylesheet + pure Canvas 2D compositor engine in app.js with preset quotes and theme swatches.',
    stack: 'HTML5 · CSS3 · Vanilla JS · Canvas API',
    entryFile: 'index.html',
    files: [
      { path: 'index.html', purpose: 'Studio layout, text editor, quote presets, theme swatches & preview canvas' },
      { path: 'styles.css', purpose: 'Responsive dark UI styling matching mobile and desktop screens' },
      { path: 'app.js', purpose: 'HD Canvas renderer, gradient themes, quote switcher & PNG download exporter' },
    ],
  },
  files: [
    {
      path: 'index.html',
      language: 'html',
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WhatsApp Status Maker</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="app">
    <aside class="controls">
      <div class="brand">
        <span class="dot"></span>
        <h1>Status Studio</h1>
      </div>
      <label class="field-label" for="statusText">Your Status Message</label>
      <textarea id="statusText" rows="4" placeholder="Write your status quote...">Chase your dreams quietly. Let your success make the noise.</textarea>

      <label class="field-label" for="authorInput">Author / Handle (optional)</label>
      <input id="authorInput" type="text" placeholder="@yourname" value="— Daily Motivation" />

      <div class="field-row">
        <label class="field-label">Font Size <span id="sizeValue">48px</span></label>
        <input id="fontSize" type="range" min="28" max="76" value="48" />
      </div>

      <label class="field-label">Quick Mood Presets</label>
      <div id="quotes" class="chip-grid"></div>

      <label class="field-label">Background Themes</label>
      <div id="themes" class="swatch-grid"></div>

      <button id="downloadBtn" class="btn-primary">⬇ Download HD Status PNG</button>
    </aside>

    <main class="preview-pane">
      <div class="phone-frame">
        <canvas id="statusCanvas" width="720" height="1280"></canvas>
      </div>
      <p id="toast" class="toast"></p>
    </main>
  </div>
  <script src="app.js"></script>
</body>
</html>`,
    },
    {
      path: 'styles.css',
      language: 'css',
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body {
  font-family: system-ui, -apple-system, sans-serif;
  background: #070a10;
  color: #f1f5f9;
  min-height: 100vh;
}
.app {
  display: grid;
  grid-template-columns: minmax(260px, 340px) 1fr;
  min-height: 100vh;
  gap: 20px;
  padding: 20px;
}
.controls {
  background: #101521;
  border: 1px solid rgba(255,255,255,0.1);
  border-radius: 18px;
  padding: 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.brand { display: flex; align-items: center; gap: 10px; margin-bottom: 4px; }
.dot {
  width: 12px; height: 12px; border-radius: 50%;
  background: #10b981;
  box-shadow: 0 0 14px rgba(16,185,129,0.7);
}
h1 { font-size: 18px; font-weight: 700; letter-spacing: -0.02em; }
.field-label { font-size: 12px; font-weight: 600; color: #94a3b8; display: flex; justify-content: space-between; }
textarea, input[type="text"] {
  width: 100%;
  background: #090d16;
  border: 1px solid rgba(255,255,255,0.14);
  border-radius: 12px;
  padding: 10px 12px;
  color: #fff;
  font-size: 13px;
  outline: none;
  resize: vertical;
}
textarea:focus, input[type="text"]:focus { border-color: #38bdf8; }
.chip-grid { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  background: #172033;
  border: 1px solid rgba(255,255,255,0.12);
  color: #e2e8f0;
  border-radius: 999px;
  padding: 6px 11px;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
.chip:hover { border-color: #10b981; color: #6ee7b7; }
.swatch-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.swatch {
  height: 34px;
  border-radius: 10px;
  border: 2px solid transparent;
  cursor: pointer;
}
.swatch.active { border-color: #ffffff; transform: scale(1.05); }
.btn-primary {
  margin-top: auto;
  background: linear-gradient(135deg, #059669, #0284c7);
  color: #fff;
  border: none;
  border-radius: 12px;
  padding: 12px;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  box-shadow: 0 8px 24px rgba(5,150,105,0.3);
}
.btn-primary:hover { filter: brightness(1.1); }
.preview-pane {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}
.phone-frame {
  width: min(300px, 78vw);
  aspect-ratio: 9 / 16;
  border-radius: 26px;
  overflow: hidden;
  border: 4px solid #1e293b;
  box-shadow: 0 24px 60px rgba(0,0,0,0.65);
}
canvas { width: 100%; height: 100%; display: block; }
.toast { font-size: 12px; color: #6ee7b7; min-height: 18px; }
@media (max-width: 720px) {
  .app { grid-template-columns: 1fr; }
}`,
    },
    {
      path: 'app.js',
      language: 'javascript',
      content: `const THEMES = [
  { name: 'Emerald Night', c1: '#064e3b', c2: '#0f172a', accent: '#34d399' },
  { name: 'Royal Sky', c1: '#1d4ed8', c2: '#0f172a', accent: '#7dd3fc' },
  { name: 'Sunset Vibe', c1: '#be123c', c2: '#451a03', accent: '#fcd34d' },
  { name: 'Violet Aura', c1: '#6d28d9', c2: '#09090b', accent: '#e879f9' },
  { name: 'Ocean Glow', c1: '#0e7490', c2: '#020617', accent: '#67e8f9' },
  { name: 'Obsidian Gold', c1: '#18181b', c2: '#09090b', accent: '#facc15' },
  { name: 'Rose Dusk', c1: '#9f1239', c2: '#1e1b4b', accent: '#fda4af' },
  { name: 'Forest Mist', c1: '#14532d', c2: '#082f49', accent: '#86efac' },
];

const PRESET_QUOTES = [
  { label: 'Focus', text: 'Stay humble, work hard, and let results speak loudly.', author: '— Mindset' },
  { label: 'Good Morning', text: 'New sunrise, new energy, new possibilities ahead.', author: '— Morning Vibe' },
  { label: 'Hindi Motivation', text: 'मेहनत इतनी खामोशी से करो कि सफलता शोर मचा दे।', author: '— सुविचार' },
  { label: 'Peace', text: 'Protect your peace. Not everything deserves a reaction.', author: '— Calm Mind' },
];

let activeTheme = THEMES[0];
const canvas = document.getElementById('statusCanvas');
const ctx = canvas.getContext('2d');
const statusInput = document.getElementById('statusText');
const authorInput = document.getElementById('authorInput');
const fontSizeInput = document.getElementById('fontSize');
const sizeValue = document.getElementById('sizeValue');
const toast = document.getElementById('toast');

function wrapText(text, maxWidth) {
  const words = text.split(/\\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? current + ' ' + word : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function renderStatus() {
  const W = canvas.width;
  const H = canvas.height;
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, activeTheme.c1);
  grad.addColorStop(1, activeTheme.c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Decorative ambient glow orbs
  const orb = ctx.createRadialGradient(W * 0.2, H * 0.2, 20, W * 0.2, H * 0.2, 340);
  orb.addColorStop(0, activeTheme.accent + '44');
  orb.addColorStop(1, 'transparent');
  ctx.fillStyle = orb;
  ctx.fillRect(0, 0, W, H);

  const orb2 = ctx.createRadialGradient(W * 0.85, H * 0.8, 20, W * 0.85, H * 0.8, 360);
  orb2.addColorStop(0, activeTheme.accent + '33');
  orb2.addColorStop(1, 'transparent');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 0, W, H);

  // Card border frame
  ctx.strokeStyle = activeTheme.accent + '55';
  ctx.lineWidth = 3;
  ctx.strokeRect(46, 86, W - 92, H - 172);

  // Opening quote mark
  ctx.fillStyle = activeTheme.accent;
  ctx.font = '700 120px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('“', W / 2, H * 0.34);

  // Wrapped main message
  const fontSize = Number(fontSizeInput.value);
  sizeValue.textContent = fontSize + 'px';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 ' + fontSize + 'px system-ui, -apple-system, sans-serif';
  const paragraphs = (statusInput.value || 'Write your status quote...').split('\\n');
  const allLines = [];
  paragraphs.forEach((p) => {
    const wrapped = wrapText(p, W - 150);
    if (wrapped.length === 0) allLines.push('');
    wrapped.forEach((line) => allLines.push(line));
  });

  const lineHeight = fontSize * 1.38;
  const startY = H / 2 - ((allLines.length - 1) * lineHeight) / 2;
  allLines.forEach((line, i) => {
    ctx.fillText(line, W / 2, startY + i * lineHeight);
  });

  // Author line
  const author = authorInput.value.trim();
  if (author) {
    ctx.fillStyle = activeTheme.accent;
    ctx.font = '600 28px system-ui, sans-serif';
    ctx.fillText(author, W / 2, H * 0.78);
  }

  // Subtle footer pill
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Made with Vortex Status Studio', W / 2, H - 118);
}

const themesEl = document.getElementById('themes');
THEMES.forEach((theme, idx) => {
  const btn = document.createElement('button');
  btn.className = 'swatch' + (idx === 0 ? ' active' : '');
  btn.title = theme.name;
  btn.style.background = 'linear-gradient(135deg,' + theme.c1 + ',' + theme.c2 + ')';
  btn.addEventListener('click', () => {
    activeTheme = theme;
    themesEl.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
    btn.classList.add('active');
    renderStatus();
  });
  themesEl.appendChild(btn);
});

const quotesEl = document.getElementById('quotes');
PRESET_QUOTES.forEach((q) => {
  const btn = document.createElement('button');
  btn.className = 'chip';
  btn.textContent = q.label;
  btn.addEventListener('click', () => {
    statusInput.value = q.text;
    authorInput.value = q.author;
    renderStatus();
  });
  quotesEl.appendChild(btn);
});

statusInput.addEventListener('input', renderStatus);
authorInput.addEventListener('input', renderStatus);
fontSizeInput.addEventListener('input', renderStatus);

document.getElementById('downloadBtn').addEventListener('click', () => {
  const link = document.createElement('a');
  link.download = 'whatsapp-status-' + Date.now() + '.png';
  link.href = canvas.toDataURL('image/png');
  link.click();
  toast.textContent = '✓ Status PNG downloaded!';
  setTimeout(() => { toast.textContent = ''; }, 2400);
});

renderStatus();`,
    },
  ],
};

const ARCADE_GAME_BUNDLE: StarterTemplateBundle = {
  summary: 'Built a playable 60fps 2D Star Dodge Arcade Game with particles, score tracking, and instant restart.',
  plan: {
    title: 'Neon Star Dodge Arcade',
    summary: 'Fast-paced 60fps HTML5 Canvas dodge game with smooth keyboard/mouse controls and progressive waves.',
    architecture: 'Full-viewport canvas arena + HUD overlay + particle physics game loop in game.js.',
    stack: 'HTML5 Canvas · CSS3 · Vanilla JS',
    entryFile: 'index.html',
    files: [
      { path: 'index.html', purpose: 'Game viewport, HUD score bar, and start/restart overlay' },
      { path: 'styles.css', purpose: 'Dark arcade layout styling and glowing score cards' },
      { path: 'game.js', purpose: '60fps game loop, collision detection, particles & starfield' },
    ],
  },
  files: [
    {
      path: 'index.html',
      language: 'html',
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Star Dodge Arcade</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <div class="hud">
    <div>SCORE <strong id="score">0</strong></div>
    <div>BEST <strong id="best">0</strong></div>
  </div>
  <canvas id="game"></canvas>
  <div id="overlay" class="overlay">
    <h1>STAR DODGE</h1>
    <p>Move with ← → / A D or drag inside the arena</p>
    <button id="startBtn">PLAY NOW</button>
  </div>
  <script src="game.js"></script>
</body>
</html>`,
    },
    {
      path: 'styles.css',
      language: 'css',
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #05070e; color: #fff; font-family: system-ui, sans-serif; overflow: hidden; height: 100vh; }
canvas { display: block; width: 100vw; height: 100vh; }
.hud { position: fixed; top: 14px; left: 16px; right: 16px; display: flex; justify-content: space-between; font-size: 13px; letter-spacing: 0.1em; color: #94a3b8; z-index: 2; pointer-events: none; }
.hud strong { color: #38bdf8; margin-left: 6px; font-size: 18px; }
.overlay { position: fixed; inset: 0; background: rgba(5,7,14,0.82); backdrop-filter: blur(8px); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; z-index: 3; text-align: center; padding: 20px; }
.overlay.hidden { display: none; }
h1 { font-size: 40px; letter-spacing: 0.08em; color: #e0f2fe; }
p { color: #94a3b8; font-size: 14px; }
button { background: #2563eb; border: 1px solid #38bdf8; color: #fff; font-weight: 700; padding: 12px 28px; border-radius: 999px; cursor: pointer; letter-spacing: 0.06em; }`,
    },
    {
      path: 'game.js',
      language: 'javascript',
      content: `const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const overlay = document.getElementById('overlay');
const startBtn = document.getElementById('startBtn');

let W = 0, H = 0, running = false, score = 0, best = 0;
const keys = {};
let player = { x: 0, y: 0, r: 16 };
let asteroids = [], particles = [], stars = [];

function resize() {
  W = canvas.width = window.innerWidth;
  H = canvas.height = window.innerHeight;
  player.y = H - 70;
  if (!running) player.x = W / 2;
  stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: 1 + Math.random() * 2, v: 30 + Math.random() * 60 }));
}

function startGame() {
  score = 0;
  asteroids = [];
  particles = [];
  player.x = W / 2;
  running = true;
  overlay.classList.add('hidden');
}

function explode(x, y, color) {
  for (let i = 0; i < 24; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 80 + Math.random() * 200;
    particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 1, color });
  }
}

let last = performance.now();
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  ctx.fillStyle = '#05070e';
  ctx.fillRect(0, 0, W, H);

  stars.forEach((st) => {
    st.y += st.v * dt;
    if (st.y > H) { st.y = 0; st.x = Math.random() * W; }
    ctx.fillStyle = 'rgba(226,232,240,0.5)';
    ctx.fillRect(st.x, st.y, st.s, st.s);
  });

  if (running) {
    const speed = 380;
    if (keys['ArrowLeft'] || keys['a']) player.x -= speed * dt;
    if (keys['ArrowRight'] || keys['d']) player.x += speed * dt;
    player.x = Math.max(player.r, Math.min(W - player.r, player.x));

    if (Math.random() < 0.045 + Math.min(0.08, score * 0.0002)) {
      asteroids.push({ x: Math.random() * W, y: -30, r: 12 + Math.random() * 18, v: 180 + Math.random() * 160 + score * 0.8 });
    }
    score += dt * 15;
    scoreEl.textContent = Math.floor(score);
    if (Math.floor(score) > best) {
      best = Math.floor(score);
      bestEl.textContent = best;
    }

    for (let i = asteroids.length - 1; i >= 0; i--) {
      const a = asteroids[i];
      a.y += a.v * dt;
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath(); ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2); ctx.fill();
      if (Math.hypot(a.x - player.x, a.y - player.y) < a.r + player.r - 4) {
        running = false;
        explode(player.x, player.y, '#38bdf8');
        overlay.classList.remove('hidden');
        overlay.querySelector('h1').textContent = 'GAME OVER';
        startBtn.textContent = 'PLAY AGAIN';
      }
      if (a.y > H + 40) asteroids.splice(i, 1);
    }

    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - 20);
    ctx.lineTo(player.x - 16, player.y + 16);
    ctx.lineTo(player.x + 16, player.y + 16);
    ctx.closePath();
    ctx.fill();
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.6;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = p.life;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, 4, 4);
    ctx.globalAlpha = 1;
  }

  requestAnimationFrame(loop);
}

window.addEventListener('keydown', (e) => { keys[e.key] = true; });
window.addEventListener('keyup', (e) => { keys[e.key] = false; });
canvas.addEventListener('pointermove', (e) => { if (running) player.x = e.clientX; });
window.addEventListener('resize', resize);
startBtn.addEventListener('click', startGame);
resize();
requestAnimationFrame(loop);`,
    },
  ],
};

const SAAS_LANDING_BUNDLE: StarterTemplateBundle = {
  summary: 'Built a modern dark SaaS Landing Page with interactive pricing switcher and waitlist signup.',
  plan: {
    title: 'PulseFlow SaaS Landing Page',
    summary: 'High-conversion dark landing page featuring hero CTA, bento grid features, and interactive monthly/annual pricing.',
    architecture: 'Semantic HTML5 layout + dark glassmorphism CSS + interactive billing toggle & form toast script.',
    stack: 'HTML5 · CSS3 · Vanilla JS',
    entryFile: 'index.html',
    files: [
      { path: 'index.html', purpose: 'Hero, features grid, pricing cards, and waitlist CTA' },
      { path: 'styles.css', purpose: 'Clean dark visual system with responsive grid layout' },
      { path: 'app.js', purpose: 'Billing cycle switcher and form submission handler' },
    ],
  },
  files: [
    {
      path: 'index.html',
      language: 'html',
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PulseFlow — Workflow Automation</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <nav class="nav">
    <strong>PulseFlow</strong>
    <a href="#pricing" class="nav-btn">Pricing</a>
  </nav>
  <header class="hero">
    <h1>Automate shipping without the chaos</h1>
    <p>One lightweight control center for deployments, alerts, and team handoffs.</p>
    <form id="waitlist" class="cta-row">
      <input type="email" id="email" required placeholder="you@company.com" />
      <button type="submit">Join Free Beta</button>
    </form>
    <div id="waitlistMsg" class="msg"></div>
  </header>
  <section id="pricing" class="pricing">
    <div class="toggle">
      <button id="monthlyBtn" class="active">Monthly</button>
      <button id="yearlyBtn">Yearly (-20%)</button>
    </div>
    <div class="cards">
      <div class="card"><h3>Starter</h3><div class="price" data-m="$0" data-y="$0">$0</div><p>3 active workflows · Community support</p></div>
      <div class="card pro"><h3>Pro</h3><div class="price" data-m="$19" data-y="$15">$19</div><p>Unlimited workflows · Slack & webhook sync</p></div>
    </div>
  </section>
  <script src="app.js"></script>
</body>
</html>`,
    },
    {
      path: 'styles.css',
      language: 'css',
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; background: #07080d; color: #f8fafc; line-height: 1.5; padding: 0 20px 60px; }
.nav { max-width: 920px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; padding: 20px 0; }
.nav-btn { color: #93c5fd; text-decoration: none; font-size: 14px; font-weight: 600; }
.hero { max-width: 720px; margin: 60px auto; text-align: center; display: flex; flex-direction: column; gap: 18px; }
h1 { font-size: clamp(32px, 6vw, 54px); letter-spacing: -0.03em; line-height: 1.08; }
.hero p { color: #94a3b8; font-size: 17px; }
.cta-row { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
input { background: #11131d; border: 1px solid rgba(255,255,255,0.14); border-radius: 12px; padding: 12px 16px; color: #fff; min-width: 240px; }
button { background: #2563eb; color: #fff; border: none; border-radius: 12px; padding: 12px 22px; font-weight: 700; cursor: pointer; }
.msg { color: #34d399; font-size: 13px; min-height: 20px; }
.pricing { max-width: 760px; margin: 40px auto 0; text-align: center; }
.toggle { display: inline-flex; background: #11131d; padding: 4px; border-radius: 12px; margin-bottom: 24px; gap: 4px; }
.toggle button { background: transparent; color: #94a3b8; padding: 8px 16px; }
.toggle button.active { background: #2563eb; color: #fff; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
.card { background: #10121b; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 24px; text-align: left; }
.card.pro { border-color: rgba(56,189,248,0.5); }
.price { font-size: 36px; font-weight: 800; margin: 12px 0; color: #38bdf8; }
.card p { color: #94a3b8; font-size: 14px; }`,
    },
    {
      path: 'app.js',
      language: 'javascript',
      content: `const monthlyBtn = document.getElementById('monthlyBtn');
const yearlyBtn = document.getElementById('yearlyBtn');
const prices = document.querySelectorAll('.price');

function setCycle(yearly) {
  monthlyBtn.classList.toggle('active', !yearly);
  yearlyBtn.classList.toggle('active', yearly);
  prices.forEach((el) => {
    el.textContent = yearly ? el.dataset.y : el.dataset.m;
  });
}

monthlyBtn.addEventListener('click', () => setCycle(false));
yearlyBtn.addEventListener('click', () => setCycle(true));

document.getElementById('waitlist').addEventListener('submit', (e) => {
  e.preventDefault();
  const email = document.getElementById('email').value.trim();
  document.getElementById('waitlistMsg').textContent = '✓ Reserved early access for ' + email;
  e.target.reset();
});`,
    },
  ],
};

const REST_API_BUNDLE: StarterTemplateBundle = {
  summary: 'Built a Full-Stack REST API project with Express TypeScript routes and an interactive preview explorer.',
  plan: {
    title: 'TaskFlow REST API',
    summary: 'Express + TypeScript CRUD API with validation and an interactive browser endpoint tester.',
    architecture: 'RESTful route layer (server.ts) + in-memory store + interactive HTML preview playground.',
    stack: 'Node.js · Express · TypeScript · HTML5',
    entryFile: 'index.html',
    files: [
      { path: 'index.html', purpose: 'Interactive API documentation & live request simulator' },
      { path: 'server.ts', purpose: 'Express TypeScript CRUD API server implementation' },
      { path: 'README.md', purpose: 'Setup, run scripts, and curl endpoint examples' },
    ],
  },
  files: [
    {
      path: 'index.html',
      language: 'html',
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TaskFlow REST API Explorer</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #080a10; color: #f1f5f9; padding: 24px; max-width: 780px; margin: 0 auto; }
    h1 { font-size: 24px; margin-bottom: 6px; }
    .sub { color: #94a3b8; font-size: 13px; margin-bottom: 20px; }
    .row { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
    input { flex: 1; background: #121622; border: 1px solid rgba(255,255,255,0.14); border-radius: 10px; padding: 10px 12px; color: #fff; }
    button { background: #2563eb; border: none; color: #fff; font-weight: 600; padding: 10px 16px; border-radius: 10px; cursor: pointer; }
    .item { display: flex; justify-content: space-between; align-items: center; padding: 12px; border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; background: #10131d; margin-bottom: 8px; }
    pre { background: #0d1018; border: 1px solid rgba(255,255,255,0.1); border-radius: 12px; padding: 12px; font-size: 12px; overflow: auto; color: #7dd3fc; margin-top: 16px; }
  </style>
</head>
<body>
  <h1>TaskFlow REST API Explorer</h1>
  <p class="sub">Interactive simulator matching server.ts CRUD routes</p>
  <div class="row">
    <input id="title" placeholder="New task title..." />
    <button onclick="createTask()">POST /api/tasks</button>
    <button onclick="listTasks()" style="background:#1e293b">GET /api/tasks</button>
  </div>
  <div id="list"></div>
  <pre id="res">{ "status": "ready" }</pre>
  <script>
    let tasks = [{ id: '1', title: 'Deploy Vortex API', done: false }];
    const out = (data) => { document.getElementById('res').textContent = JSON.stringify(data, null, 2); render(); };
    function listTasks() { out({ status: 200, count: tasks.length, tasks }); }
    function createTask() {
      const inp = document.getElementById('title');
      if (!inp.value.trim()) return out({ status: 400, error: 'Title required' });
      const item = { id: String(Date.now()).slice(-4), title: inp.value.trim(), done: false };
      tasks.unshift(item); inp.value = ''; out({ status: 201, task: item });
    }
    function toggle(id) { tasks = tasks.map(t => t.id === id ? { ...t, done: !t.done } : t); out({ status: 200, tasks }); }
    function render() {
      document.getElementById('list').innerHTML = tasks.map(t =>
        '<div class="item"><span>' + (t.done ? '✅ ' : '⬜ ') + t.title + '</span><button style="background:#0f172a" onclick="toggle(\\'' + t.id + '\\')">PATCH</button></div>'
      ).join('');
    }
    render();
  </script>
</body>
</html>`,
    },
    {
      path: 'server.ts',
      language: 'typescript',
      content: `import express from 'express';

const app = express();
app.use(express.json());

interface Task {
  id: string;
  title: string;
  done: boolean;
}

const tasks: Task[] = [{ id: '1', title: 'Deploy Vortex API', done: false }];

app.get('/api/tasks', (_req, res) => {
  res.json({ count: tasks.length, tasks });
});

app.post('/api/tasks', (req, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
  if (!title) return res.status(400).json({ error: 'title is required' });
  const task: Task = { id: String(Date.now()), title, done: false };
  tasks.unshift(task);
  return res.status(201).json({ task });
});

app.patch('/api/tasks/:id', (req, res) => {
  const task = tasks.find((t) => t.id === req.params.id);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  if (typeof req.body?.done === 'boolean') task.done = req.body.done;
  return res.json({ task });
});

app.delete('/api/tasks/:id', (req, res) => {
  const idx = tasks.findIndex((t) => t.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Task not found' });
  tasks.splice(idx, 1);
  return res.status(204).end();
});

app.listen(4000, () => console.log('TaskFlow API running on http://localhost:4000'));`,
    },
    {
      path: 'README.md',
      language: 'markdown',
      content: `# TaskFlow REST API

## Run Locally
\`\`\`bash
npm install express typescript tsx @types/express
npx tsx server.ts
\`\`\`

## Endpoints
- \`GET /api/tasks\` — list tasks
- \`POST /api/tasks\` — create task (\`{ "title": "..." }\`)
- \`PATCH /api/tasks/:id\` — toggle completion
- \`DELETE /api/tasks/:id\` — remove task`,
    },
  ],
};

const AI_PORTFOLIO_BUNDLE: StarterTemplateBundle = {
  summary: 'Built a clean AI Portfolio website with filterable project cards and interactive contact form.',
  plan: {
    title: 'AI Engineer Portfolio',
    summary: 'Editorial dark developer portfolio with category filtering and responsive grid cards.',
    architecture: 'Minimal semantic HTML + sleek CSS grid + filterable data-driven JS cards.',
    stack: 'HTML5 · CSS3 · Vanilla JS',
    entryFile: 'index.html',
    files: [
      { path: 'index.html', purpose: 'Hero bio, filter bar, project showcase grid & contact section' },
      { path: 'styles.css', purpose: 'Typography, subtle border cards, and hover transitions' },
      { path: 'app.js', purpose: 'Project filtering logic and instant contact message confirmation' },
    ],
  },
  files: [
    {
      path: 'index.html',
      language: 'html',
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Developer Portfolio</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <main class="wrap">
    <header class="hero">
      <p class="eyebrow">FULL-STACK & AI BUILDER</p>
      <h1>Crafting fast, intelligent web products.</h1>
      <p class="bio">Building tools across TypeScript, Python, and real-time graphics.</p>
    </header>
    <div class="filters" id="filters">
      <button class="active" data-cat="All">All</button>
      <button data-cat="AI">AI</button>
      <button data-cat="Web">Web</button>
      <button data-cat="Mobile">Mobile</button>
    </div>
    <section id="projects" class="grid"></section>
  </main>
  <script src="app.js"></script>
</body>
</html>`,
    },
    {
      path: 'styles.css',
      language: 'css',
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; background: #07080d; color: #f8fafc; padding: 36px 20px; }
.wrap { max-width: 880px; margin: 0 auto; }
.eyebrow { color: #38bdf8; font-size: 12px; font-weight: 700; letter-spacing: 0.14em; margin-bottom: 10px; }
h1 { font-size: clamp(30px, 5vw, 48px); letter-spacing: -0.03em; margin-bottom: 10px; }
.bio { color: #94a3b8; max-width: 520px; margin-bottom: 28px; }
.filters { display: flex; gap: 8px; margin-bottom: 20px; flex-wrap: wrap; }
.filters button { background: #12151f; color: #cbd5e1; border: 1px solid rgba(255,255,255,0.12); padding: 7px 14px; border-radius: 999px; font-size: 12px; font-weight: 600; cursor: pointer; }
.filters button.active { background: #2563eb; border-color: #38bdf8; color: #fff; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 14px; }
.card { background: #10131d; border: 1px solid rgba(255,255,255,0.1); border-radius: 16px; padding: 18px; display: flex; flex-direction: column; gap: 8px; }
.tag { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: #7dd3fc; font-weight: 700; }
.card h3 { font-size: 16px; }
.card p { color: #94a3b8; font-size: 13px; }`,
    },
    {
      path: 'app.js',
      language: 'javascript',
      content: `const PROJECTS = [
  { title: 'Vortex Voice Studio', cat: 'AI', desc: 'Real-time multilingual voice assistant with low-latency audio.' },
  { title: 'Status Studio Pro', cat: 'Web', desc: 'Client-side HD WhatsApp Status generator and PNG exporter.' },
  { title: 'Focus Flow Mobile', cat: 'Mobile', desc: 'Minimal study timer and flashcard companion built with Flutter.' },
  { title: 'Vision Canvas Lab', cat: 'AI', desc: 'Generative 60fps Canvas shaders driven by natural language.' },
];

const grid = document.getElementById('projects');
function render(cat) {
  const list = cat === 'All' ? PROJECTS : PROJECTS.filter((p) => p.cat === cat);
  grid.innerHTML = list.map((p) => '<article class="card"><span class="tag">' + p.cat + '</span><h3>' + p.title + '</h3><p>' + p.desc + '</p></article>').join('');
}

document.getElementById('filters').addEventListener('click', (e) => {
  if (e.target.tagName !== 'BUTTON') return;
  document.querySelectorAll('#filters button').forEach((b) => b.classList.remove('active'));
  e.target.classList.add('active');
  render(e.target.dataset.cat);
});
render('All');`,
    },
  ],
};

export function getStarterTemplateBundle(templateId: string): StarterTemplateBundle | null {
  switch (templateId) {
    case 'whatsapp-status-maker':
      return WHATSAPP_STATUS_BUNDLE;
    case 'saas-landing-page':
      return SAAS_LANDING_BUNDLE;
    case 'arcade-game-2d':
      return ARCADE_GAME_BUNDLE;
    case 'fullstack-rest-api':
      return REST_API_BUNDLE;
    case 'ai-portfolio':
      return AI_PORTFOLIO_BUNDLE;
    default:
      return null;
  }
}
