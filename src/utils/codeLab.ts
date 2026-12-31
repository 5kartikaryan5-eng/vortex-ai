import type { ChatSession } from '../types/chat.ts';
import type {
  CodeBuildPlan,
  CodeCourseLevel,
  CodeCourseModule,
  CodeLanguageCategory,
  CodeLanguageOption,
  CodeProjectFile,
  CodeSessionSnapshot,
} from '../types/code.ts';
import { AD_REFRESH_COOLDOWN_MS } from './adSlots.ts';
import { CODE_LANGUAGE_CATEGORIES, CODING_LANGUAGES } from './codeCatalog.ts';

export { CODE_LANGUAGE_CATEGORIES, CODING_LANGUAGES };

export const COURSE_LEVELS: CodeCourseLevel[] = [
  'Beginner',
  'Intermediate',
  'Advanced',
  'Pro Mastery',
];

export function findLanguageOption(id: string): CodeLanguageOption {
  return CODING_LANGUAGES.find((l) => l.id === id) || CODING_LANGUAGES[0];
}

export function filterCodingLanguages(query: string): CodeLanguageOption[] {
  const q = query.trim().toLowerCase();
  if (!q) return CODING_LANGUAGES;
  return CODING_LANGUAGES.filter(
    (lang) =>
      lang.label.toLowerCase().includes(q) ||
      lang.category.toLowerCase().includes(q) ||
      lang.id.toLowerCase().includes(q) ||
      lang.fileExt.toLowerCase().includes(q),
  );
}

export function groupLanguagesByCategory(
  languages: readonly CodeLanguageOption[],
): Array<{ category: CodeLanguageCategory; items: CodeLanguageOption[] }> {
  const grouped = new Map<CodeLanguageCategory, CodeLanguageOption[]>();
  for (const cat of CODE_LANGUAGE_CATEGORIES) {
    grouped.set(cat, []);
  }
  for (const lang of languages) {
    const list = grouped.get(lang.category) || [];
    list.push(lang);
    grouped.set(lang.category, list);
  }
  return CODE_LANGUAGE_CATEGORIES.map((category) => ({
    category,
    items: grouped.get(category) || [],
  })).filter((g) => g.items.length > 0);
}

export function resolveActiveLanguageLabel(selectedId: string, customLanguage?: string): string {
  const custom = (customLanguage || '').trim();
  if (custom) return custom.slice(0, 48);
  return findLanguageOption(selectedId).label;
}

export function detectCodeLanguageForHighlight(pathOrLang: string): string {
  const raw = (pathOrLang || '').trim().toLowerCase();
  const ext = raw.includes('.') ? raw.split('.').pop() || raw : raw;
  const map: Record<string, string> = {
    html: 'xml',
    htm: 'xml',
    xml: 'xml',
    svg: 'xml',
    vue: 'xml',
    svelte: 'xml',
    cfm: 'xml',
    css: 'css',
    scss: 'css',
    js: 'javascript',
    jsx: 'javascript',
    mjs: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    json: 'json',
    py: 'python',
    python: 'python',
    vy: 'python',
    gd: 'python',
    c: 'c',
    h: 'c',
    cpp: 'cpp',
    cc: 'cpp',
    hpp: 'cpp',
    asm: 'x86asm',
    zig: 'rust',
    nim: 'nim',
    d: 'd',
    f90: 'fortran',
    adb: 'ada',
    vhd: 'vhdl',
    v: 'verilog',
    java: 'java',
    cs: 'csharp',
    csharp: 'csharp',
    go: 'go',
    rs: 'rust',
    rust: 'rust',
    move: 'rust',
    php: 'php',
    swift: 'swift',
    m: 'matlab',
    kt: 'kotlin',
    kotlin: 'kotlin',
    dart: 'dart',
    rb: 'ruby',
    ruby: 'ruby',
    ex: 'elixir',
    exs: 'elixir',
    erl: 'erlang',
    jl: 'julia',
    sql: 'sql',
    sqlite3: 'sql',
    sas: 'sql',
    cypher: 'sql',
    graphql: 'graphql',
    r: 'r',
    sh: 'bash',
    bash: 'bash',
    zsh: 'bash',
    ps1: 'powershell',
    groovy: 'groovy',
    awk: 'awk',
    tcl: 'tcl',
    lua: 'lua',
    scala: 'scala',
    pl: 'perl',
    perl: 'perl',
    matlab: 'matlab',
    md: 'markdown',
    markdown: 'markdown',
    sol: 'javascript',
    glsl: 'glsl',
    hs: 'haskell',
    clj: 'clojure',
    fs: 'fsharp',
    ml: 'ocaml',
    lisp: 'lisp',
    wat: 'lisp',
    scm: 'scheme',
  };
  return map[ext] || 'plaintext';
}

export function sanitizeProjectFilePath(rawPath: string): string | null {
  if (typeof rawPath !== 'string') return null;
  const normalized = rawPath.replace(/\\/g, '/').replace(/\0/g, '').trim();
  if (!normalized || normalized.length > 140) return null;
  const parts = normalized
    .split('/')
    .map((p) => p.trim())
    .filter((p) => p && p !== '.');
  if (parts.length === 0) return null;
  if (parts.some((p) => p === '..' || p.startsWith('~') || p.includes(':'))) {
    return null;
  }
  const safe = parts.join('/');
  return /^[a-zA-Z0-9._\-\/]+$/.test(safe) ? safe : null;
}

export function inferFileLanguage(filePath: string): string {
  const ext = (filePath.split('.').pop() || '').toLowerCase();
  const map: Record<string, string> = {
    html: 'html',
    css: 'css',
    js: 'javascript',
    jsx: 'javascript',
    mjs: 'javascript',
    ts: 'typescript',
    tsx: 'typescript',
    json: 'json',
    py: 'python',
    md: 'markdown',
    sql: 'sql',
    sh: 'bash',
    go: 'go',
    rs: 'rust',
    java: 'java',
    cpp: 'cpp',
    c: 'c',
    sol: 'solidity',
    vue: 'html',
    svelte: 'html',
  };
  return map[ext] || 'plaintext';
}

/**
 * Self-contained React live runner iframe srcDoc with zero external CDN dependencies.
 * Supports React.createElement, React.useState, React.useEffect, and renderApp(Component).
 */
export function buildReactPreviewSrcDoc(userCode: string): string {
  const safeUserCode = (userCode || '').replace(/<\/script/gi, '<\\/script');
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <style>
    * { box-sizing: border-box; }
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#090c14; color:#f8fafc; font-family:system-ui,-apple-system,sans-serif; padding:20px; }
    .card { width:100%; max-width:360px; padding:26px; border-radius:18px; border:1px solid rgba(56,189,248,.35); background:#111726; text-align:center; box-shadow:0 20px 44px rgba(0,0,0,.45); }
    .card h2 { margin:0 0 10px; font-size:18px; color:#f1f5f9; }
    .num { margin:8px 0 18px; font-size:42px; font-weight:700; color:#38bdf8; font-variant-numeric:tabular-nums; }
    .row { display:flex; gap:8px; justify-content:center; flex-wrap:wrap; }
    button { border:1px solid rgba(255,255,255,.16); border-radius:10px; padding:9px 14px; background:#1e293b; color:#f8fafc; font-weight:600; cursor:pointer; }
    button.primary { background:#2563eb; border-color:#60a5fa; }
    button:hover { filter:brightness(1.12); }
    .err { color:#fda4af; background:#4c0519; border:1px solid #fb7185; border-radius:12px; padding:14px; font-family:ui-monospace,monospace; font-size:12px; text-align:left; white-space:pre-wrap; max-width:480px; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script>
    (function () {
      const states = [];
      let hookIdx = 0;
      let rootComponent = null;
      let mounted = false;

      function createElement(type, props, ...children) {
        return { type, props: props || {}, children: children.flat().filter(c => c !== null && c !== undefined && c !== false) };
      }

      function useState(initial) {
        const idx = hookIdx++;
        if (states.length <= idx) {
          states[idx] = typeof initial === 'function' ? initial() : initial;
        }
        const setState = (val) => {
          states[idx] = typeof val === 'function' ? val(states[idx]) : val;
          rerender();
        };
        return [states[idx], setState];
      }

      function useEffect(fn) {
        if (!mounted && typeof fn === 'function') {
          queueMicrotask(() => { try { fn(); } catch (e) {} });
        }
      }

      function toDom(vnode) {
        if (typeof vnode === 'string' || typeof vnode === 'number') {
          return document.createTextNode(String(vnode));
        }
        if (typeof vnode.type === 'function') {
          return toDom(vnode.type(vnode.props || {}));
        }
        const el = document.createElement(vnode.type);
        const props = vnode.props || {};
        for (const [k, v] of Object.entries(props)) {
          if (k === 'className') el.setAttribute('class', v);
          else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
          else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
          else el.setAttribute(k, String(v));
        }
        for (const child of vnode.children || []) {
          el.appendChild(toDom(child));
        }
        return el;
      }

      function rerender() {
        const root = document.getElementById('root');
        if (!root || !rootComponent) return;
        hookIdx = 0;
        root.innerHTML = '';
        root.appendChild(toDom(rootComponent()));
        mounted = true;
      }

      window.React = { createElement, useState, useEffect };
      window.h = createElement;
      window.renderApp = function (Comp) {
        rootComponent = Comp;
        rerender();
      };

      try {
        ${safeUserCode}
      } catch (err) {
        const root = document.getElementById('root');
        if (root) {
          const box = document.createElement('div');
          box.className = 'err';
          box.textContent = 'Runtime Error: ' + (err && err.message ? err.message : String(err));
          root.appendChild(box);
        }
      }
    })();
  </script>
</body>
</html>`;
}

/**
 * Bundles project HTML/CSS/JS files into a single sandboxed iframe srcDoc string.
 * Replaces local relative <link rel="stylesheet" href="..."> and <script src="...">
 * tags with inline <style> and <script> blocks so multi-file apps run live immediately!
 */
export function buildPreviewSrcDoc(
  files: readonly CodeProjectFile[],
  preferredEntry = 'index.html',
): string | null {
  if (!Array.isArray(files) || files.length === 0) return null;

  const byPath = new Map<string, CodeProjectFile>();
  for (const f of files) {
    const clean = sanitizeProjectFilePath(f.path);
    if (clean) byPath.set(clean.toLowerCase(), { ...f, path: clean });
  }

  const entryKey = sanitizeProjectFilePath(preferredEntry)?.toLowerCase() || 'index.html';
  const htmlFile =
    byPath.get(entryKey) ||
    byPath.get('index.html') ||
    Array.from(byPath.values()).find((f) => f.path.toLowerCase().endsWith('.html'));

  if (!htmlFile) return null;

  let doc = htmlFile.content;

  // Inline matching local CSS files
  doc = doc.replace(
    /<link[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*>/gi,
    (fullMatch, href: string) => {
      if (/^https?:\/\//i.test(href) || href.startsWith('//')) return fullMatch;
      const target = sanitizeProjectFilePath(href.replace(/^\.\//, ''))?.toLowerCase();
      const cssFile = target ? byPath.get(target) : undefined;
      if (!cssFile) return fullMatch;
      return `<style data-file="${cssFile.path}">\n${cssFile.content}\n</style>`;
    },
  );

  // Inline matching local JS files
  doc = doc.replace(
    /<script[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (fullMatch, src: string) => {
      if (/^https?:\/\//i.test(src) || src.startsWith('//')) return fullMatch;
      const target = sanitizeProjectFilePath(src.replace(/^\.\//, ''))?.toLowerCase();
      const jsFile = target ? byPath.get(target) : undefined;
      if (!jsFile) return fullMatch;
      const safeJs = jsFile.content.replace(/<\/script/gi, '<\\/script');
      return `<script data-file="${jsFile.path}">\n${safeJs}\n</script>`;
    },
  );

  return doc;
}

export function isAdRefreshAllowed(
  lastRefreshAtMs: number,
  nowMs = Date.now(),
  cooldownMs = AD_REFRESH_COOLDOWN_MS,
): boolean {
  if (!Number.isFinite(lastRefreshAtMs) || !Number.isFinite(nowMs)) return true;
  return Math.max(0, nowMs - lastRefreshAtMs) >= cooldownMs;
}

export function buildEnhancedPromptFallback(rawPrompt: string): string {
  const clean = rawPrompt.trim();
  if (!clean) return '';
  return `${clean}

Requirements:
- Keep the code clean, modular, beginner-friendly, and production-ready using the simplest optimal files for this exact goal (or the exact language requested).
- Include complete working logic, input validation, clear empty/error states, and intuitive UI where applicable.
- Zero placeholder TODOs, zero unused clutter, and direct runnable code.`;
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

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

export function getModuleStageInfo(startStepNumber: number): {
  stageLabel: string;
  level: CodeCourseLevel;
  focusDescription: string;
} {
  if (startStepNumber <= 7) {
    return {
      stageLabel: 'Foundations & Core Concepts',
      level: 'Beginner',
      focusDescription: 'syntax, variables, control flow, functions, data structures, and a starter project',
    };
  }
  if (startStepNumber <= 12) {
    return {
      stageLabel: 'Intermediate Patterns',
      level: 'Intermediate',
      focusDescription:
        'error handling, modular code organization, file/data processing, async/concurrency concepts, and practical debugging patterns',
    };
  }
  if (startStepNumber <= 17) {
    return {
      stageLabel: 'Advanced & Real-World Architecture',
      level: 'Advanced',
      focusDescription:
        'automated testing, performance optimization, clean architectural patterns, API/integration design, and security best practices',
    };
  }
  return {
    stageLabel: 'Expert Mastery & Interview Projects',
    level: 'Pro Mastery',
    focusDescription:
      'algorithmic problem solving, system design trade-offs, production profiling, edge-case hardening, and real-world interview capstone projects',
  };
}

export function computeCourseProgress(
  completedIndices: readonly number[],
  totalModules: number,
): { completedCount: number; currentLevel: CodeCourseLevel; percent: number } {
  const uniqueCompleted = new Set(
    completedIndices.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < Math.max(0, totalModules)),
  );
  const completedCount = uniqueCompleted.size;
  const currentLevel: CodeCourseLevel =
    completedCount >= 17
      ? 'Pro Mastery'
      : completedCount >= 12
        ? 'Advanced'
        : completedCount >= 3
          ? 'Intermediate'
          : 'Beginner';
  const percent =
    totalModules > 0 ? Math.min(100, Math.round((completedCount / totalModules) * 100)) : 0;
  return { completedCount, currentLevel, percent };
}

function inferModuleLevel(stepNumber: number, rawLevel: unknown): CodeCourseLevel {
  if (
    rawLevel === 'Beginner' ||
    rawLevel === 'Intermediate' ||
    rawLevel === 'Advanced' ||
    rawLevel === 'Pro Mastery'
  ) {
    return rawLevel;
  }
  if (stepNumber <= 3) return 'Beginner';
  if (stepNumber <= 5) return 'Intermediate';
  if (stepNumber === 6) return 'Advanced';
  if (stepNumber === 7) return 'Pro Mastery';
  if (stepNumber <= 12) return 'Intermediate';
  if (stepNumber <= 17) return 'Advanced';
  return 'Pro Mastery';
}

export function buildFallbackCourseModules(languageLabel: string): CodeCourseModule[] {
  const lower = languageLabel.toLowerCase();
  const isPython = lower.includes('python');
  const isWeb = lower.includes('html') || lower.includes('css');
  const isRust = lower.includes('rust');

  const sampleBasics = isPython
    ? `print("Hello from ${languageLabel}!")\nprint("Step 1 complete.")`
    : isWeb
      ? `<!DOCTYPE html><html><body style="background:#0a0e1a;color:#e0f2fe;font-family:system-ui;padding:24px"><h2>Hello ${languageLabel}!</h2><p>Your first page is live.</p></body></html>`
      : isRust
        ? `fn main() {\n    println!("Hello from ${languageLabel}!");\n}`
        : `console.log("Hello from ${languageLabel}!");`;

  const sampleVars = isPython
    ? `name = "Alex"\nscore = 95\nis_active = True\nprint(f"{name} scored {score} (active: {is_active})")`
    : isWeb
      ? `<!DOCTYPE html><html><body style="background:#0a0e1a;color:#e0f2fe;font-family:system-ui;padding:24px"><h2 id="title">Profile</h2><script>const name = "Alex"; const score = 95; document.getElementById("title").textContent = name + ": " + score;</script></body></html>`
      : isRust
        ? `fn main() {\n    let name = "Alex";\n    let score = 95;\n    println!("{} scored {}", name, score);\n}`
        : `const name = "Alex";\nlet score = 95;\nconst isActive = true;\nconsole.log(\`\${name} scored \${score} (active: \${isActive})\`);`;

  const sampleFlow = isPython
    ? `for n in range(1, 6):\n    label = "even" if n % 2 == 0 else "odd"\n    print(f"{n} is {label}")`
    : isWeb
      ? `<!DOCTYPE html><html><body style="background:#0a0e1a;color:#e0f2fe;font-family:system-ui;padding:24px"><ul id="list"></ul><script>const ul = document.getElementById("list"); for (let i = 1; i <= 5; i++) { const li = document.createElement("li"); li.textContent = i + (i % 2 === 0 ? " (even)" : " (odd)"); ul.appendChild(li); }</script></body></html>`
      : isRust
        ? `fn main() {\n    for n in 1..=5 {\n        let kind = if n % 2 == 0 { "even" } else { "odd" };\n        println!("{} is {}", n, kind);\n    }\n}`
        : `for (let n = 1; n <= 5; n++) {\n  const label = n % 2 === 0 ? "even" : "odd";\n  console.log(\`\${n} is \${label}\`);\n}`;

  const sampleFuncs = isPython
    ? `def greet(name):\n    return f"Welcome, {name}!"\n\nprint(greet("Coder"))\nprint(greet("Learner"))`
    : isWeb
      ? `<!DOCTYPE html><html><body style="background:#0a0e1a;color:#e0f2fe;font-family:system-ui;padding:24px"><button id="btn">Greet Me</button><p id="out"></p><script>function greet(name) { return "Welcome, " + name + "!"; } document.getElementById("btn").onclick = () => { document.getElementById("out").textContent = greet("Coder"); };</script></body></html>`
      : isRust
        ? `fn greet(name: &str) -> String {\n    format!("Welcome, {}!", name)\n}\nfn main() {\n    println!("{}", greet("Coder"));\n}`
        : `function greet(name) {\n  return \`Welcome, \${name}!\`;\n}\nconsole.log(greet("Coder"));\nconsole.log(greet("Learner"));`;

  const sampleData = isPython
    ? `tasks = ["Plan", "Code", "Test"]\ntasks.append("Ship")\nfor idx, task in enumerate(tasks, 1):\n    print(f"{idx}. {task}")`
    : isWeb
      ? `<!DOCTYPE html><html><body style="background:#0a0e1a;color:#e0f2fe;font-family:system-ui;padding:24px"><h3>Tasks</h3><div id="tasks"></div><script>const tasks = ["Plan", "Code", "Test", "Ship"]; document.getElementById("tasks").innerHTML = tasks.map((t, i) => "<div>" + (i + 1) + ". " + t + "</div>").join("");</script></body></html>`
      : isRust
        ? `fn main() {\n    let mut tasks = vec!["Plan", "Code", "Test"];\n    tasks.push("Ship");\n    for (i, t) in tasks.iter().enumerate() {\n        println!("{}. {}", i + 1, t);\n    }\n}`
        : `const tasks = ["Plan", "Code", "Test"];\ntasks.push("Ship");\ntasks.forEach((task, idx) => console.log(\`\${idx + 1}. \${task}\`));`;

  const sampleProject = isPython
    ? `expenses = {"Coffee": 4, "Lunch": 12, "Book": 18}\ntotal = sum(expenses.values())\nprint("Mini Expense Tracker")\nfor item, cost in expenses.items():\n    print(f"- {item}: \${cost}")\nprint(f"Total: \${total}")`
    : isWeb
      ? `<!DOCTYPE html><html><body style="background:#0a0e1a;color:#e0f2fe;font-family:system-ui;padding:24px"><h3>Quick Expense Tracker</h3><input id="item" placeholder="Item" /> <input id="amt" type="number" placeholder="Cost" /> <button id="add">Add</button><ul id="out"></ul><strong id="total">Total: $0</strong><script>let sum = 0; document.getElementById("add").onclick = () => { const n = item.value.trim(); const v = Number(amt.value); if (!n || !v) return; sum += v; const li = document.createElement("li"); li.textContent = n + " - $" + v; out.appendChild(li); total.textContent = "Total: $" + sum; item.value = ""; amt.value = ""; };</script></body></html>`
      : isRust
        ? `fn main() {\n    let expenses = [("Coffee", 4), ("Lunch", 12), ("Book", 18)];\n    let total: i32 = expenses.iter().map(|(_, c)| c).sum();\n    println!("Total spent: \${}", total);\n}`
        : `const expenses = [{ item: "Coffee", cost: 4 }, { item: "Lunch", cost: 12 }, { item: "Book", cost: 18 }];\nconst total = expenses.reduce((sum, e) => sum + e.cost, 0);\nconsole.log("Mini Expense Tracker");\nexpenses.forEach(e => console.log(\`- \${e.item}: $\${e.cost}\`));\nconsole.log(\`Total: $\${total}\`);`;

  return [
    {
      stepNumber: 1,
      level: 'Beginner',
      title: 'Basics & Setup',
      summary: `Write and run your very first ${languageLabel} program.`,
      keyConcepts: ['Hello World', 'Running Code', 'Comments', 'Syntax'],
      lessonMarkdown: `Every ${languageLabel} program starts with a clear instruction the computer can run step by step.\n\n- Keep one clear thought per line.\n- Run the example below right away to see instant output.`,
      runnableCode: sampleBasics,
      commonPitfalls: ['Missing quotes around text or forgetting closing brackets.'],
      challengePrompt: 'Change the greeting message to print your own name and favorite hobby.',
    },
    {
      stepNumber: 2,
      level: 'Beginner',
      title: 'Variables & Data Types',
      summary: 'Store text, numbers, and true/false values in named boxes.',
      keyConcepts: ['Strings', 'Numbers', 'Booleans', 'Naming'],
      lessonMarkdown: `Variables act like labeled containers that remember information while your program runs.\n\n- Pick clear names like \`score\` or \`userName\` instead of \`x\`.\n- Group text in quotes and keep numbers unquoted for math.`,
      runnableCode: sampleVars,
      commonPitfalls: ['Mixing up text numbers ("5") with real numbers (5).'],
      challengePrompt: 'Add a city variable and print a complete intro sentence.',
    },
    {
      stepNumber: 3,
      level: 'Beginner',
      title: 'Conditions & Loops',
      summary: 'Make smart decisions and repeat tasks without copy-pasting.',
      keyConcepts: ['if / else', 'Comparisons', 'for Loop', 'Even / Odd'],
      lessonMarkdown: `Conditions let your code pick a path, while loops repeat a block cleanly.\n\n- Use \`if/else\` when behavior depends on a rule.\n- Use a loop whenever you need to repeat work across items or counts.`,
      runnableCode: sampleFlow,
      commonPitfalls: ['Creating a loop whose stop condition is never reached.'],
      challengePrompt: 'Loop from 1 to 10 and print only the numbers greater than 5.',
    },
    {
      stepNumber: 4,
      level: 'Intermediate',
      title: 'Functions',
      summary: 'Package reusable logic into clean, named building blocks.',
      keyConcepts: ['Parameters', 'Return Values', 'Reuse', 'Readability'],
      lessonMarkdown: `Functions let you write a useful piece of logic once and call it anywhere.\n\n- Pass changing values in as **parameters**.\n- Return a result instead of hardcoding output inside every helper.`,
      runnableCode: sampleFuncs,
      commonPitfalls: ['Forgetting to return the value computed inside a function.'],
      challengePrompt: 'Write a function that doubles a number and call it with 3 different inputs.',
    },
    {
      stepNumber: 5,
      level: 'Intermediate',
      title: 'Data Structures',
      summary: 'Organize groups of items with lists, arrays, and maps.',
      keyConcepts: ['Lists / Arrays', 'Adding Items', 'Iteration', 'Indexing'],
      lessonMarkdown: `Real apps handle collections of data—like playlists, tasks, or cart items.\n\n- Store ordered items in a list or array.\n- Loop over the collection to display or filter entries cleanly.`,
      runnableCode: sampleData,
      commonPitfalls: ['Assuming list positions start at 1 instead of 0.'],
      challengePrompt: 'Add two more items to the list and print the total item count.',
    },
    {
      stepNumber: 6,
      level: 'Advanced',
      title: 'Real-World Project',
      summary: 'Combine variables, loops, functions, and data into a working app.',
      keyConcepts: ['Mini App', 'Totals & Summary', 'Clean Structure', 'Validation'],
      lessonMarkdown: `Now put all building blocks together into a mini **Expense Tracker**.\n\n- Keep data separate from printing/display logic.\n- Validate empty or invalid inputs before updating totals.`,
      runnableCode: sampleProject,
      commonPitfalls: ['Forgetting to handle empty lists or zero values cleanly.'],
      challengePrompt: 'Add a new expense category and print the highest single expense.',
    },
    {
      stepNumber: 7,
      level: 'Pro Mastery',
      title: 'Mastery & Best Practices',
      summary: 'Write reliable, maintainable code you can ship with confidence.',
      keyConcepts: ['Clean Code', 'Edge Cases', 'Debugging', 'Next Steps'],
      lessonMarkdown: `Great developers keep code simple, predictable, and easy for someone else to read.\n\n- Break big tasks into small testable steps.\n- Jump into **Code Builder** anytime to craft a full project together.`,
      runnableCode: sampleProject,
      commonPitfalls: ['Over-engineering simple problems with unnecessary complexity.'],
      challengePrompt: 'Refactor the Expense Tracker to skip negative costs with a clear warning.',
    },
  ];
}

export function buildFallbackNextModulesBatch(
  languageLabel: string,
  startStepNumber: number,
  count = 5,
): CodeCourseModule[] {
  const safeStart = Math.max(8, Math.floor(startStepNumber));
  const safeCount = Math.max(1, Math.min(8, Math.floor(count)));
  const lower = languageLabel.toLowerCase();
  const isPython = lower.includes('python');
  const isWeb = lower.includes('html') || lower.includes('css');

  const stage = getModuleStageInfo(safeStart);
  const templates: Array<{ title: string; summary: string; concepts: string[]; lesson: string; pitfall: string; challenge: string }> =
    safeStart <= 12
      ? [
          {
            title: 'Error Handling & Validation',
            summary: `Keep your ${languageLabel} programs resilient when unexpected input arrives.`,
            concepts: ['Try / Catch', 'Input Checks', 'Clear Errors'],
            lesson: `Real users pass unexpected values. Validate inputs early and return helpful error messages instead of crashing silently.\n\n- Check empty, negative, or out-of-range values first.\n- Catch runtime errors close to where they happen.`,
            pitfall: 'Swallowing errors silently makes debugging much harder later.',
            challenge: 'Reject empty input with a friendly message before continuing.',
          },
          {
            title: 'Modular Code & Reuse',
            summary: 'Split growing scripts into clean, single-purpose helpers.',
            concepts: ['Decomposition', 'Pure Functions', 'Imports'],
            lesson: `Smaller helper functions are easier to read, test, and reuse across features.\n\n- Give each function one clear responsibility.\n- Keep formatting separate from calculation logic.`,
            pitfall: 'Mixing input, math, and printing inside one giant function.',
            challenge: 'Extract the formatting step into its own reusable helper.',
          },
          {
            title: 'Working with Collections & Transforms',
            summary: 'Filter, map, and summarize real datasets cleanly.',
            concepts: ['Filter', 'Transform', 'Aggregation'],
            lesson: `Most real features transform lists of records into filtered views or totals.\n\n- Filter out irrelevant records first.\n- Combine values cleanly without mutating the original list.`,
            pitfall: 'Modifying a list while looping over it directly.',
            challenge: 'Filter only items above a threshold and print their average.',
          },
          {
            title: 'Async & Non-Blocking Flows',
            summary: 'Handle slow tasks like timers, files, or network requests smoothly.',
            concepts: ['Tasks', 'Latency', 'Error Paths'],
            lesson: `I/O tasks take time compared to CPU math. Structure async steps clearly with predictable fallback handling.\n\n- Always handle both success and timeout/failure states.\n- Avoid blocking the whole app while waiting on one step.`,
            pitfall: 'Forgetting to handle rejected or failed async calls.',
            challenge: 'Add a simulated delay or fallback value when an operation fails.',
          },
          {
            title: 'Practical Debugging Workflow',
            summary: 'Track down tricky bugs quickly using systematic checks.',
            concepts: ['Reproduce', 'Isolate', 'Verify'],
            lesson: `Debugging gets fast once you stop guessing and isolate one variable at a time.\n\n- Reproduce the bug with the smallest input possible.\n- Check assumptions step by step until actual output diverges from expected.`,
            pitfall: 'Changing three lines at once without verifying which fix worked.',
            challenge: 'Add clear trace prints for each step and verify the edge case.',
          },
        ]
      : safeStart <= 17
        ? [
            {
              title: 'Automated Testing Basics',
              summary: `Verify your ${languageLabel} logic automatically before shipping.`,
              concepts: ['Unit Tests', 'Assertions', 'Edge Cases'],
              lesson: `Automated tests catch regressions instantly whenever you refactor.\n\n- Test the happy path, empty input, and boundary values.\n- Keep each test small and focused on one behavior.`,
              pitfall: 'Only testing ideal inputs and skipping zero/empty cases.',
              challenge: 'Write three quick assertions covering normal, zero, and invalid inputs.',
            },
            {
              title: 'Clean Architecture Patterns',
              summary: 'Organize growing apps into clear data, logic, and interface layers.',
              concepts: ['Separation', 'Interfaces', 'Maintainability'],
              lesson: `Clean boundaries let you swap storage or UI layers without rewriting core logic.\n\n- Keep business rules independent of presentation.\n- Pass dependencies cleanly instead of relying on hidden globals.`,
              pitfall: 'Tightly coupling UI formatting directly to data storage.',
              challenge: 'Separate your sample data lookup from the display helper.',
            },
            {
              title: 'Performance & Efficiency',
              summary: 'Spot slow loops and reduce unnecessary work cleanly.',
              concepts: ['Time Complexity', 'Caching', 'Lookups'],
              lesson: `Choosing the right lookup structure turns sluggish O(n²) loops into instant lookups.\n\n- Prefer maps/sets for repeated membership checks.\n- Measure before optimizing micro-details.`,
              pitfall: 'Nesting loops unnecessarily when a lookup map solves it in one pass.',
              challenge: 'Replace a nested search with a direct map or set lookup.',
            },
            {
              title: 'API & Integration Design',
              summary: 'Design predictable contracts between modules and external services.',
              concepts: ['Contracts', 'Validation', 'Status Handling'],
              lesson: `Reliable integrations validate incoming payloads and communicate failures clearly.\n\n- Return consistent shapes for both success and errors.\n- Guard against missing or malformed external fields.`,
              pitfall: 'Assuming external responses always match the expected shape.',
              challenge: 'Add safe defaults when an optional field is missing from input.',
            },
            {
              title: 'Security & Defensive Coding',
              summary: 'Protect your app from injection, bad inputs, and leaked secrets.',
              concepts: ['Sanitization', 'Least Privilege', 'Safe Defaults'],
              lesson: `Defensive habits prevent most common security issues before review.\n\n- Never trust raw user input without validation or escaping.\n- Keep secrets and tokens outside source files.`,
              pitfall: 'Interpolating unvalidated user text directly into queries or HTML.',
              challenge: 'Add an allowlist check before accepting a user-supplied option.',
            },
          ]
        : [
            {
              title: 'Algorithmic Problem Solving',
              summary: `Solve classic ${languageLabel} interview patterns step by step.`,
              concepts: ['Two Pointers', 'Hashing', 'Trade-offs'],
              lesson: `Strong problem solvers recognize reusable patterns instead of memorizing answers.\n\n- Clarify input constraints and edge cases first.\n- State time and space trade-offs clearly after a working solution.`,
              pitfall: 'Jumping into coding before walking through a small example.',
              challenge: 'Solve a duplicate-detection check in one pass and explain its cost.',
            },
            {
              title: 'System Design Trade-Offs',
              summary: 'Balance simplicity, reliability, and scale in real systems.',
              concepts: ['Bottlenecks', 'State', 'Resilience'],
              lesson: `Production systems succeed by choosing simple designs that degrade gracefully.\n\n- Identify read/write bottlenecks before adding complexity.\n- Plan retries, timeouts, and fallbacks explicitly.`,
              pitfall: 'Designing for extreme scale before proving basic reliability.',
              challenge: 'Sketch retry + timeout guardrails for a flaky external call.',
            },
            {
              title: 'Production Hardening & Edge Cases',
              summary: 'Eliminate silent crashes under real-world load and weird inputs.',
              concepts: ['Null Safety', 'Boundaries', 'Logging'],
              lesson: `Shipping confidently means testing what happens at limits and failure paths.\n\n- Handle empty lists, huge inputs, and duplicate requests.\n- Log actionable context without exposing private data.`,
              pitfall: 'Assuming happy-path timing and sizes hold in production.',
              challenge: 'Stress-test your sample with empty, duplicate, and huge values.',
            },
            {
              title: 'Refactoring Legacy Code',
              summary: 'Safely simplify messy code without breaking existing behavior.',
              concepts: ['Small Steps', 'Naming', 'Safety Nets'],
              lesson: `Great engineers leave code noticeably cleaner after every change.\n\n- Rename unclear variables first, then extract cohesive helpers.\n- Verify behavior after each small edit.`,
              pitfall: 'Rewriting an entire working module from scratch without tests.',
              challenge: 'Simplify one complex condition into a readable named boolean.',
            },
            {
              title: 'Capstone Interview Project',
              summary: `Assemble a polished ${languageLabel} portfolio build end to end.`,
              concepts: ['Architecture', 'Testing', 'Communication'],
              lesson: `Bring together clean design, defensive checks, and clear tests into one showcase solution.\n\n- Document how your solution handles edge cases.\n- Practice walking through design decisions in under 2 minutes.`,
              pitfall: 'Submitting working code with unclear naming or no verification.',
              challenge: 'Extend the sample into a mini feature with validation and summary output.',
            },
          ];

  return Array.from({ length: safeCount }, (_, offset) => {
    const stepNumber = safeStart + offset;
    const tpl = templates[offset % templates.length];
    const sampleCode = isPython
      ? `# Module ${stepNumber}: ${tpl.title}\nitems = [12, 25, 8, 30, 19]\nfiltered = [x for x in items if x >= 15]\nprint(f"${tpl.title} -> Count: {len(filtered)}, Sum: {sum(filtered)}")`
      : isWeb
        ? `<!DOCTYPE html><html><body style="background:#0a0e1a;color:#e0f2fe;font-family:system-ui;padding:24px"><h3>Module ${stepNumber}: ${tpl.title}</h3><pre id="out"></pre><script>const items = [12, 25, 8, 30, 19]; const filtered = items.filter(x => x >= 15); document.getElementById("out").textContent = "Filtered: " + filtered.join(", ") + " | Sum: " + filtered.reduce((a, b) => a + b, 0);</script></body></html>`
        : `// Module ${stepNumber}: ${tpl.title}\nconst items = [12, 25, 8, 30, 19];\nconst filtered = items.filter((x) => x >= 15);\nconst total = filtered.reduce((sum, x) => sum + x, 0);\nconsole.log("${tpl.title} -> Count:", filtered.length, "Sum:", total);`;

    return {
      stepNumber,
      level: stage.level,
      title: tpl.title,
      summary: tpl.summary,
      keyConcepts: tpl.concepts,
      lessonMarkdown: tpl.lesson,
      runnableCode: sampleCode,
      commonPitfalls: [tpl.pitfall],
      challengePrompt: tpl.challenge,
    };
  });
}

export function parseCodeCoursePayload(
  rawText: string,
  languageLabel: string,
  options?: { startStepNumber?: number; maxCount?: number },
): CodeCourseModule[] {
  const startStepNumber = Math.max(1, Math.floor(options?.startStepNumber ?? 1));
  const maxCount = Math.max(3, Math.min(12, Math.floor(options?.maxCount ?? 8)));
  const obj = extractJsonObject(rawText);
  const rawModules = Array.isArray(obj?.modules) ? obj.modules : [];
  const parsed: CodeCourseModule[] = [];

  for (let i = 0; i < rawModules.length && parsed.length < maxCount; i++) {
    const item = rawModules[i] as Record<string, unknown> | null;
    if (!item || typeof item !== 'object') continue;
    const stepNumber = startStepNumber + parsed.length;
    const expectedLevel = inferModuleLevel(stepNumber, item.level);
    const title =
      typeof item.title === 'string' && item.title.trim()
        ? item.title.trim()
        : `${languageLabel} Module ${stepNumber}`;
    const summary =
      typeof item.summary === 'string' && item.summary.trim() ? item.summary.trim() : '';
    const lessonMarkdown =
      typeof item.lessonMarkdown === 'string' && item.lessonMarkdown.trim()
        ? item.lessonMarkdown.trim()
        : '';
    const runnableCode =
      typeof item.runnableCode === 'string' && item.runnableCode.trim()
        ? item.runnableCode
        : '';
    const challengePrompt =
      typeof item.challengePrompt === 'string' && item.challengePrompt.trim()
        ? item.challengePrompt.trim()
        : 'Try tweaking the example above to print your own result.';
    const keyConcepts = Array.isArray(item.keyConcepts)
      ? item.keyConcepts
          .filter((k): k is string => typeof k === 'string' && k.trim().length > 0)
          .slice(0, 5)
      : [];
    const commonPitfalls = Array.isArray(item.commonPitfalls)
      ? item.commonPitfalls
          .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
          .slice(0, 3)
      : ['Double-check spelling, brackets, and sample inputs before running.'];

    if (lessonMarkdown && runnableCode) {
      parsed.push({
        stepNumber,
        level: expectedLevel,
        title: title.slice(0, 80),
        summary: summary.slice(0, 180),
        keyConcepts,
        lessonMarkdown,
        runnableCode,
        commonPitfalls,
        challengePrompt: challengePrompt.slice(0, 220),
      });
    }
  }

  if (parsed.length >= 3) return parsed;
  if (startStepNumber > 1) {
    return buildFallbackNextModulesBatch(languageLabel, startStepNumber, maxCount);
  }
  return buildFallbackCourseModules(languageLabel);
}

export function parseCodeBuildPlanPayload(rawText: string, prompt: string): CodeBuildPlan | null {
  const obj = extractJsonObject(rawText);
  if (!obj) return null;

  const rawFiles = Array.isArray(obj.files) ? obj.files : [];
  const files = rawFiles
    .map((f) => {
      const rec = f as Record<string, unknown> | null;
      if (!rec) return null;
      const path = sanitizeProjectFilePath(String(rec.path || ''));
      if (!path) return null;
      const purpose =
        typeof rec.purpose === 'string' && rec.purpose.trim()
          ? rec.purpose.trim().slice(0, 140)
          : 'Project module';
      return { path, purpose };
    })
    .filter((f): f is { path: string; purpose: string } => Boolean(f))
    .slice(0, 16);

  if (files.length === 0) return null;

  const entryFile = sanitizeProjectFilePath(String(obj.entryFile || '')) || files[0].path;
  return {
    title:
      typeof obj.title === 'string' && obj.title.trim()
        ? obj.title.trim().slice(0, 68)
        : prompt.slice(0, 48),
    summary:
      typeof obj.summary === 'string' && obj.summary.trim()
        ? obj.summary.trim().slice(0, 260)
        : prompt.slice(0, 180),
    architecture:
      typeof obj.architecture === 'string' && obj.architecture.trim()
        ? obj.architecture.trim().slice(0, 320)
        : 'Clean modular multi-file architecture.',
    stack:
      typeof obj.stack === 'string' && obj.stack.trim()
        ? obj.stack.trim().slice(0, 80)
        : 'HTML5 · CSS3 · JavaScript',
    entryFile,
    files,
  };
}

export function normalizeBuilderSuggestions(
  raw: unknown,
  contextText = '',
): string[] {
  const fromModel = Array.isArray(raw)
    ? raw
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
        .map((s) => s.trim().slice(0, 110))
        .slice(0, 3)
    : [];
  if (fromModel.length >= 2) return fromModel;

  const lower = contextText.toLowerCase();
  if (/game|snake|arcade|quiz|score|tetris|puzzle/.test(lower)) {
    return [
      'Add sound effects and high-score saving',
      'Add difficulty levels (Easy, Medium, Hard)',
      'Add pause button and restart shortcut',
    ];
  }
  if (/todo|task|habit|note|tracker|expense|budget/.test(lower)) {
    return [
      'Save entries automatically so nothing is lost on refresh',
      'Add quick search and status filter buttons',
      'Add a clean dark/light theme switch',
    ];
  }
  if (/api|server|python|script|cli|data|sql/.test(lower)) {
    return [
      'Add clear input validation and helpful error messages',
      'Add sample test cases to verify everything works',
      'Add a clean README with quick start steps',
    ];
  }
  return [
    'Make the layout feel even cleaner on mobile screens',
    'Add helpful validation and friendly empty states',
    'Add a reset or export option for user convenience',
  ];
}

export function parseCodeProjectPayload(
  rawText: string,
  fallbackPrompt: string,
): {
  plan: CodeBuildPlan;
  files: CodeProjectFile[];
  summary: string;
  assistantReply: string;
  suggestions: string[];
} | null {
  const obj = extractJsonObject(rawText);
  if (!obj) return null;

  const rawFiles = Array.isArray(obj.files) ? obj.files : [];
  const files: CodeProjectFile[] = [];
  const seen = new Set<string>();

  for (const item of rawFiles) {
    const rec = item as Record<string, unknown> | null;
    if (!rec) continue;
    const path = sanitizeProjectFilePath(String(rec.path || ''));
    const content = typeof rec.content === 'string' ? rec.content : null;
    if (!path || content === null || seen.has(path.toLowerCase())) continue;
    seen.add(path.toLowerCase());
    files.push({
      path,
      content,
      language:
        typeof rec.language === 'string' && rec.language.trim()
          ? rec.language.trim()
          : inferFileLanguage(path),
    });
    if (files.length >= 16) break;
  }

  if (files.length === 0) return null;

  const planObj = (
    obj.plan && typeof obj.plan === 'object' ? obj.plan : obj
  ) as Record<string, unknown>;
  const entryCandidate = sanitizeProjectFilePath(String(planObj.entryFile || obj.entryFile || ''));
  const entryFile =
    (entryCandidate &&
      files.find((f) => f.path.toLowerCase() === entryCandidate.toLowerCase())?.path) ||
    files.find((f) => f.path.toLowerCase() === 'index.html')?.path ||
    files[0].path;

  const plan: CodeBuildPlan = {
    title:
      typeof planObj.title === 'string' && planObj.title.trim()
        ? planObj.title.trim().slice(0, 68)
        : fallbackPrompt.slice(0, 48),
    summary:
      typeof planObj.summary === 'string' && planObj.summary.trim()
        ? planObj.summary.trim().slice(0, 260)
        : fallbackPrompt.slice(0, 180),
    architecture:
      typeof planObj.architecture === 'string' && planObj.architecture.trim()
        ? planObj.architecture.trim().slice(0, 320)
        : '',
    stack:
      typeof planObj.stack === 'string' && planObj.stack.trim()
        ? planObj.stack.trim().slice(0, 80)
        : '',
    entryFile,
    files: files.map((f) => ({ path: f.path, purpose: `${f.language} source module` })),
  };

  const summary =
    typeof obj.summary === 'string' && obj.summary.trim()
      ? obj.summary.trim().slice(0, 260)
      : `I put together ${files.length} clean file${files.length === 1 ? '' : 's'} for ${plan.title}.`;
  const assistantReply =
    typeof obj.assistantReply === 'string' && obj.assistantReply.trim()
      ? obj.assistantReply.trim().slice(0, 520)
      : summary;
  const suggestions = normalizeBuilderSuggestions(obj.suggestions, `${fallbackPrompt} ${plan.title}`);

  return { plan, files, summary, assistantReply, suggestions };
}

export function userRequestedMultipleFiles(prompt: string): boolean {
  const lower = (prompt || '').toLowerCase();
  return /\b(multiple\s+files?|multi[- ]?file|separate\s+files?|split\s+(?:it\s+)?into|folder\s+structure|project\s+structure|separate\s+html\s*,?\s*css|separate\s+css\s+(?:and|&)\s+js|modular\s+files?|different\s+files?)\b/.test(
    lower,
  );
}

export function unifyFilesToSingleCodeFile(
  files: readonly CodeProjectFile[],
  preferredEntry?: string,
): CodeProjectFile {
  if (files.length === 0) {
    return { path: 'index.html', language: 'html', content: '' };
  }
  if (files.length === 1) {
    const only = files[0];
    return {
      path: only.path,
      language: only.language || inferFileLanguage(only.path),
      content: only.content,
    };
  }

  const entry =
    (preferredEntry &&
      files.find((f) => f.path.toLowerCase() === preferredEntry.toLowerCase())) ||
    files.find((f) => f.path.toLowerCase().endsWith('.html')) ||
    files[0];

  const isWebBundle = files.some((f) => f.path.toLowerCase().endsWith('.html'));
  if (isWebBundle) {
    let html = entry.path.toLowerCase().endsWith('.html')
      ? entry.content
      : files.find((f) => f.path.toLowerCase().endsWith('.html'))!.content;
    const cssFiles = files.filter((f) => f.path.toLowerCase().endsWith('.css'));
    const jsFiles = files.filter(
      (f) =>
        f.path.toLowerCase().endsWith('.js') ||
        f.path.toLowerCase().endsWith('.mjs'),
    );
    const otherFiles = files.filter(
      (f) =>
        !f.path.toLowerCase().endsWith('.html') &&
        !f.path.toLowerCase().endsWith('.css') &&
        !f.path.toLowerCase().endsWith('.js') &&
        !f.path.toLowerCase().endsWith('.mjs'),
    );

    for (const css of cssFiles) {
      const baseName = css.path.split('/').pop() || css.path;
      const escaped = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const linkRegex = new RegExp(
        `<link[^>]*href=["'](?:\\.\\/)?(?:[^"']*\\/)?${escaped}["'][^>]*>`,
        'i',
      );
      const inlineStyle = `<style>\n/* ${css.path} */\n${css.content.trim()}\n</style>`;
      if (linkRegex.test(html)) {
        html = html.replace(linkRegex, () => inlineStyle);
      } else if (/<\/head>/i.test(html)) {
        html = html.replace(/<\/head>/i, () => `${inlineStyle}\n</head>`);
      } else {
        html = `${inlineStyle}\n${html}`;
      }
    }

    for (const js of jsFiles) {
      const baseName = js.path.split('/').pop() || js.path;
      const escaped = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const scriptRegex = new RegExp(
        `<script[^>]*src=["'](?:\\.\\/)?(?:[^"']*\\/)?${escaped}["'][^>]*>\\s*<\\/script>`,
        'i',
      );
      const inlineScript = `<script>\n// ${js.path}\n${js.content.trim()}\n</script>`;
      if (scriptRegex.test(html)) {
        html = html.replace(scriptRegex, () => inlineScript);
      } else if (/<\/body>/i.test(html)) {
        html = html.replace(/<\/body>/i, () => `${inlineScript}\n</body>`);
      } else {
        html = `${html}\n${inlineScript}`;
      }
    }

    if (otherFiles.length > 0 && !/<\/html>/i.test(html)) {
      const extras = otherFiles
        .map((f) => `<!-- ${f.path}\n${f.content.trim()}\n-->`)
        .join('\n\n');
      html = `${html}\n\n${extras}`;
    }

    return {
      path: entry.path.toLowerCase().endsWith('.html') ? entry.path : 'index.html',
      language: 'html',
      content: html,
    };
  }

  // Non-web multi-file fallback: merge cleanly into entry file with clear section banners
  const isHashComment = /\.(py|sh|rb|r|pl|yaml|yml)$/i.test(entry.path);
  const comment = (label: string) =>
    isHashComment ? `# ===== ${label} =====` : `// ===== ${label} =====`;
  const ordered = [entry, ...files.filter((f) => f.path !== entry.path)];
  const merged = ordered
    .map((f) => `${comment(f.path)}\n${f.content.trim()}`)
    .join('\n\n');
  return {
    path: entry.path,
    language: entry.language || inferFileLanguage(entry.path),
    content: merged,
  };
}

export function applyIterativeFileUpdates(
  existingFiles: readonly CodeProjectFile[],
  updatedFiles: readonly CodeProjectFile[],
  deletedPaths: readonly string[] = [],
): { files: CodeProjectFile[]; changedPaths: string[] } {
  const deletedSet = new Set(
    deletedPaths.map((p) => sanitizeProjectFilePath(p)?.toLowerCase()).filter(Boolean),
  );
  const byPath = new Map<string, CodeProjectFile>();
  for (const f of existingFiles) {
    const clean = sanitizeProjectFilePath(f.path);
    if (!clean || deletedSet.has(clean.toLowerCase())) continue;
    byPath.set(clean.toLowerCase(), { ...f, path: clean });
  }

  const changedPaths: string[] = [];
  for (const u of updatedFiles) {
    const clean = sanitizeProjectFilePath(u.path);
    if (!clean) continue;
    byPath.set(clean.toLowerCase(), {
      path: clean,
      content: u.content,
      language: u.language || inferFileLanguage(clean),
    });
    changedPaths.push(clean);
  }
  for (const d of deletedPaths) {
    const clean = sanitizeProjectFilePath(d);
    if (clean) changedPaths.push(`deleted:${clean}`);
  }

  return {
    files: Array.from(byPath.values()),
    changedPaths,
  };
}

export function parseCodeIterativeUpdatePayload(
  rawText: string,
  existingFiles: readonly CodeProjectFile[],
): {
  files: CodeProjectFile[];
  changedPaths: string[];
  summary: string;
  assistantReply: string;
  suggestions: string[];
} | null {
  const obj = extractJsonObject(rawText);
  if (!obj) return null;

  const rawUpdated = Array.isArray(obj.updatedFiles)
    ? obj.updatedFiles
    : Array.isArray(obj.files)
      ? obj.files
      : [];
  const updatedFiles: CodeProjectFile[] = [];
  for (const item of rawUpdated) {
    const rec = item as Record<string, unknown> | null;
    if (!rec) continue;
    const path = sanitizeProjectFilePath(String(rec.path || ''));
    const content = typeof rec.content === 'string' ? rec.content : null;
    if (!path || content === null) continue;
    updatedFiles.push({
      path,
      content,
      language:
        typeof rec.language === 'string' && rec.language.trim()
          ? rec.language.trim()
          : inferFileLanguage(path),
    });
  }

  const deletedPaths = Array.isArray(obj.deletedPaths)
    ? obj.deletedPaths.filter((p): p is string => typeof p === 'string')
    : [];

  if (updatedFiles.length === 0 && deletedPaths.length === 0) return null;

  const merged = applyIterativeFileUpdates(existingFiles, updatedFiles, deletedPaths);
  const summary =
    typeof obj.summary === 'string' && obj.summary.trim()
      ? obj.summary.trim().slice(0, 260)
      : `Updated ${merged.changedPaths.length} file${merged.changedPaths.length === 1 ? '' : 's'}.`;
  const assistantReply =
    typeof obj.assistantReply === 'string' && obj.assistantReply.trim()
      ? obj.assistantReply.trim().slice(0, 520)
      : summary;
  const suggestions = normalizeBuilderSuggestions(obj.suggestions, summary);

  return { ...merged, summary, assistantReply, suggestions };
}

export function hasCodeSnapshotContent(snapshot?: CodeSessionSnapshot | null): boolean {
  if (!snapshot) return false;
  if (snapshot.courseModules.length > 0) return true;
  if (snapshot.projectFiles.length > 0) return true;
  if (snapshot.buildPlan !== null) return true;
  if (Array.isArray(snapshot.builderMessages) && snapshot.builderMessages.length > 0) return true;
  return false;
}

export function deriveCodeSessionTitle(snapshot: CodeSessionSnapshot, maxLength = 42): string {
  const raw =
    snapshot.activeSubTab === 'builder' && snapshot.buildPlan?.title
      ? snapshot.buildPlan.title
      : snapshot.activeSubTab === 'builder' && snapshot.builderPrompt.trim()
        ? snapshot.builderPrompt.trim()
        : `${snapshot.courseLanguageLabel || resolveActiveLanguageLabel(snapshot.selectedLanguageId, snapshot.customLanguage)} Lab`;
  const clean = raw.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

export function upsertCodeSessionInList(
  sessions: readonly ChatSession[],
  input: {
    sessionId: string;
    snapshot: CodeSessionSnapshot;
    nowMs?: number;
  },
): ChatSession[] {
  const { sessionId, snapshot, nowMs = Date.now() } = input;
  if (!hasCodeSnapshotContent(snapshot)) {
    return [...sessions];
  }

  const autoTitle = deriveCodeSessionTitle(snapshot);
  const existing = sessions.find((s) => s.id === sessionId);
  const updated: ChatSession = existing
    ? {
        ...existing,
        kind: 'code',
        title: existing.title || autoTitle,
        updatedAt: nowMs,
        codeSnapshot: snapshot,
      }
    : {
        id: sessionId,
        kind: 'code',
        title: autoTitle,
        createdAt: nowMs,
        updatedAt: nowMs,
        messages: [],
        codeSnapshot: snapshot,
      };

  return [updated, ...sessions.filter((s) => s.id !== sessionId)];
}
