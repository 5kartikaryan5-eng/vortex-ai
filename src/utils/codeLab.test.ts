import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CODE_LANGUAGE_CATEGORIES,
  CODING_LANGUAGES,
  applyIterativeFileUpdates,
  buildEnhancedPromptFallback,
  buildFallbackNextModulesBatch,
  buildPreviewSrcDoc,
  buildReactPreviewSrcDoc,
  computeCourseProgress,
  filterCodingLanguages,
  getModuleStageInfo,
  groupLanguagesByCategory,
  isAdRefreshAllowed,
  parseCodeCoursePayload,
  parseCodeIterativeUpdatePayload,
  parseCodeProjectPayload,
  sanitizeProjectFilePath,
  unifyFilesToSingleCodeFile,
  upsertCodeSessionInList,
  userRequestedMultipleFiles,
} from './codeLab';
import { CODE_STARTER_TEMPLATES, getStarterTemplateBundle } from './codeTemplates';
import { shouldRunActiveModeAdTimer } from './adSlots';

test('CODING_LANGUAGES covers all 8 categories and major/niche languages with search filtering', () => {
  assert.equal(CODE_LANGUAGE_CATEGORIES.length, 8);
  const required = [
    'html-css', 'css3', 'javascript', 'typescript', 'react', 'nextjs', 'vuejs', 'angular', 'svelte', 'tailwindcss', 'wasm',
    'python', 'nodejs', 'java', 'csharp', 'php', 'go', 'ruby', 'rust', 'kotlin', 'scala', 'elixir', 'erlang', 'perl', 'coldfusion',
    'c', 'cpp', 'assembly', 'zig', 'nim', 'd', 'fortran', 'cobol', 'ada', 'vhdl', 'verilog',
    'swift', 'objective-c', 'kotlin-android', 'dart', 'react-native',
    'r', 'matlab', 'julia', 'sas', 'octave', 'wolfram',
    'sql', 'plsql', 'tsql', 'graphql', 'mql', 'cypher',
    'bash', 'powershell', 'zsh', 'lua', 'groovy', 'awk', 'tcl',
    'solidity', 'vyper', 'move', 'gdscript', 'shaders', 'haskell', 'clojure', 'fsharp', 'ocaml', 'lisp', 'scheme', 'prolog', 'scratch',
  ];
  const ids = new Set(CODING_LANGUAGES.map((l) => l.id));
  for (const id of required) {
    assert.ok(ids.has(id), `Missing language id: ${id}`);
  }
  const grouped = groupLanguagesByCategory(CODING_LANGUAGES);
  assert.equal(grouped.length, 8);
  assert.ok(filterCodingLanguages('rust').some((l) => l.id === 'rust'));
  assert.ok(filterCodingLanguages('blockchain').some((l) => l.id === 'solidity'));
  assert.equal(filterCodingLanguages('').length, CODING_LANGUAGES.length);
});

test('sanitizeProjectFilePath blocks path traversal and keeps safe nested paths', () => {
  assert.equal(sanitizeProjectFilePath('src/app.js'), 'src/app.js');
  assert.equal(sanitizeProjectFilePath('./styles/main.css'), 'styles/main.css');
  assert.equal(sanitizeProjectFilePath('../etc/passwd'), null);
  assert.equal(sanitizeProjectFilePath('src/../../secret.env'), null);
  assert.equal(sanitizeProjectFilePath('C:\\Windows\\System32'), null);
});

test('buildPreviewSrcDoc and buildReactPreviewSrcDoc bundle runnable sandboxed HTML', () => {
  const bundle = getStarterTemplateBundle('whatsapp-status-maker');
  assert.ok(bundle);
  assert.ok(CODE_STARTER_TEMPLATES.some((t) => t.id === 'whatsapp-status-maker'));

  const doc = buildPreviewSrcDoc(bundle.files, bundle.plan.entryFile);
  assert.ok(doc);
  assert.match(doc, /<style data-file="styles\.css">/);
  assert.match(doc, /<script data-file="app\.js">/);
  assert.match(doc, /statusCanvas/);

  const reactDoc = buildReactPreviewSrcDoc('function App() { return React.createElement("div", null, "Hi"); } renderApp(App);');
  assert.match(reactDoc, /window\.React = \{ createElement, useState, useEffect \}/);
  assert.match(reactDoc, /renderApp\(App\)/);
});

test('parseCodeCoursePayload validates 4-level Pro Mastery course JSON and pitfalls', () => {
  const validJson = JSON.stringify({
    modules: [
      {
        title: 'Python Basics',
        summary: 'Learn variables',
        keyConcepts: ['Variables', 'Loops'],
        lessonMarkdown: '### Intro\nWrite your first line.',
        runnableCode: 'print("hi")',
        commonPitfalls: ['Wrong indentation'],
        challengePrompt: 'Print your name',
      },
      {
        title: 'Python Functions',
        summary: 'Write helpers',
        keyConcepts: ['def', 'return'],
        lessonMarkdown: '### Functions\nReuse logic cleanly.',
        runnableCode: 'def add(a,b): return a+b\nprint(add(2,3))',
        challengePrompt: 'Add multiply()',
      },
      {
        title: 'Python Lists',
        summary: 'Group items together',
        keyConcepts: ['list', 'loop'],
        lessonMarkdown: '### Lists\nStore ordered data cleanly.',
        runnableCode: 'items = [1, 2, 3]\nprint(items)',
        challengePrompt: 'Append 4 to the list',
      },
    ],
  });
  const modules = parseCodeCoursePayload(validJson, 'Python');
  assert.equal(modules.length, 3);
  assert.equal(modules[0].level, 'Beginner');
  assert.equal(modules[0].stepNumber, 1);
  assert.deepEqual(modules[0].commonPitfalls, ['Wrong indentation']);
  assert.equal(modules[1].level, 'Beginner');
  assert.equal(modules[2].level, 'Beginner');

  const fallback = parseCodeCoursePayload('not json', 'Solidity');
  assert.equal(fallback.length, 7);
  assert.equal(fallback[0].title, 'Basics & Setup');
  assert.equal(fallback[6].level, 'Pro Mastery');
  assert.ok(fallback[0].commonPitfalls.length > 0);
});

test('buildEnhancedPromptFallback upgrades rough project ideas into structured specs', () => {
  const enhanced = buildEnhancedPromptFallback('Build a habit tracker app');
  assert.match(enhanced, /Build a habit tracker app/);
  assert.match(enhanced, /Requirements:/);
  assert.match(enhanced, /beginner-friendly/i);
  assert.equal(buildEnhancedPromptFallback('   '), '');
});

test('parseCodeProjectPayload and iterative patch merge preserve untouched files', () => {
  const built = parseCodeProjectPayload(
    JSON.stringify({
      title: 'Mini App',
      summary: 'Simple web app',
      entryFile: 'index.html',
      files: [
        { path: 'index.html', content: '<h1>Hi</h1>', language: 'html' },
        { path: 'styles.css', content: 'body{color:#fff}', language: 'css' },
        { path: '../bad.js', content: 'nope', language: 'javascript' },
      ],
    }),
    'mini app',
  );
  assert.ok(built);
  assert.equal(built.files.length, 2);
  assert.ok(built.assistantReply.length > 0);
  assert.ok(built.suggestions.length >= 2);

  const patched = parseCodeIterativeUpdatePayload(
    JSON.stringify({
      summary: 'Added dark theme',
      assistantReply: 'I switched the background to dark so it feels easier on the eyes.',
      suggestions: ['Add a light/dark toggle button', 'Save theme choice in browser'],
      updatedFiles: [{ path: 'styles.css', content: 'body{background:#000;color:#fff}' }],
    }),
    built.files,
  );
  assert.ok(patched);
  assert.equal(patched.files.length, 2);
  assert.match(patched.assistantReply, /dark/i);
  assert.equal(patched.suggestions.length, 2);
  assert.equal(patched.files.find((f) => f.path === 'index.html')?.content, '<h1>Hi</h1>');
  assert.match(patched.files.find((f) => f.path === 'styles.css')?.content || '', /background:#000/);

  const deleted = applyIterativeFileUpdates(built.files, [], ['styles.css']);
  assert.equal(deleted.files.length, 1);
});

test('upsertCodeSessionInList saves and updates code sessions in Saved Conversations', () => {
  const snapshot = {
    activeSubTab: 'builder' as const,
    selectedLanguageId: 'python',
    customLanguage: '',
    courseLanguageLabel: 'Python',
    courseModules: [],
    activeModuleIndex: 0,
    runnerCode: 'print(1)',
    runnerStdin: '',
    lastRunResult: null,
    builderPrompt: 'Build a habit tracker',
    activeTemplateId: null,
    buildPlan: getStarterTemplateBundle('whatsapp-status-maker')!.plan,
    projectFiles: getStarterTemplateBundle('whatsapp-status-maker')!.files,
    activeFilePath: 'index.html',
    builderHistory: [],
  };

  const list = upsertCodeSessionInList([], { sessionId: 'code-1', snapshot, nowMs: 1000 });
  assert.equal(list.length, 1);
  assert.equal(list[0].kind, 'code');
  assert.equal(list[0].title, 'WhatsApp Status Maker & Downloader');

  const renamed = [{ ...list[0], title: 'My Custom Status App' }];
  const updated = upsertCodeSessionInList(renamed, { sessionId: 'code-1', snapshot, nowMs: 2000 });
  assert.equal(updated.length, 1);
  assert.equal(updated[0].title, 'My Custom Status App');
});

test('ad refresh cooldown and active-mode timer include code workspace', () => {
  assert.equal(isAdRefreshAllowed(10_000, 20_000, 25_000), false);
  assert.equal(isAdRefreshAllowed(10_000, 36_000, 25_000), true);
  assert.equal(
    shouldRunActiveModeAdTimer({
      liveModalOpen: false,
      isSpaceActive: false,
      workspaceView: 'code',
      pageVisible: true,
    }),
    true,
  );
});

test('progressive course modules scale past module 7 with accurate stage labels and progress levels', () => {
  assert.equal(getModuleStageInfo(1).stageLabel, 'Foundations & Core Concepts');
  assert.equal(getModuleStageInfo(8).stageLabel, 'Intermediate Patterns');
  assert.equal(getModuleStageInfo(13).stageLabel, 'Advanced & Real-World Architecture');
  assert.equal(getModuleStageInfo(18).stageLabel, 'Expert Mastery & Interview Projects');

  const p7 = computeCourseProgress([0, 1, 2, 3, 4, 5, 6], 12);
  assert.equal(p7.completedCount, 7);
  assert.equal(p7.currentLevel, 'Intermediate');

  const p12 = computeCourseProgress(Array.from({ length: 12 }, (_, i) => i), 17);
  assert.equal(p12.currentLevel, 'Advanced');

  const p17 = computeCourseProgress(Array.from({ length: 17 }, (_, i) => i), 22);
  assert.equal(p17.currentLevel, 'Pro Mastery');

  const batch8 = buildFallbackNextModulesBatch('Python', 8, 5);
  assert.equal(batch8.length, 5);
  assert.equal(batch8[0].stepNumber, 8);
  assert.equal(batch8[4].stepNumber, 12);
  assert.equal(batch8[0].level, 'Intermediate');

  const parsedNext = parseCodeCoursePayload('invalid json', 'Python', {
    startStepNumber: 13,
    maxCount: 5,
  });
  assert.equal(parsedNext.length, 5);
  assert.equal(parsedNext[0].stepNumber, 13);
  assert.equal(parsedNext[0].level, 'Advanced');
});

test('userRequestedMultipleFiles and unifyFilesToSingleCodeFile default to one self-contained file', () => {
  assert.equal(userRequestedMultipleFiles('Build a colorful todo list app'), false);
  assert.equal(userRequestedMultipleFiles('Make a snake game in HTML'), false);
  assert.equal(userRequestedMultipleFiles('Build a portfolio split into separate files'), true);
  assert.equal(userRequestedMultipleFiles('Create a multi-file Python project structure'), true);

  const unified = unifyFilesToSingleCodeFile([
    {
      path: 'index.html',
      language: 'html',
      content: '<!DOCTYPE html><html><head><link rel="stylesheet" href="style.css"></head><body><h1>Hi</h1><script src="app.js"></script></body></html>',
    },
    { path: 'style.css', language: 'css', content: 'body { background: #111; }' },
    { path: 'app.js', language: 'javascript', content: 'console.log("ready");' },
  ]);
  assert.equal(unified.path, 'index.html');
  assert.equal(unified.language, 'html');
  assert.match(unified.content, /<style>[\s\S]*background: #111/);
  assert.match(unified.content, /<script>[\s\S]*console\.log\("ready"\)/);
  assert.doesNotMatch(unified.content, /<link[^>]+style\.css/);
  assert.doesNotMatch(unified.content, /<script[^>]+src="app\.js"/);

  const pyMerged = unifyFilesToSingleCodeFile([
    { path: 'main.py', language: 'python', content: 'print(helper())' },
    { path: 'helper.py', language: 'python', content: 'def helper(): return 42' },
  ]);
  assert.equal(pyMerged.path, 'main.py');
  assert.match(pyMerged.content, /# ===== helper\.py =====/);
});
