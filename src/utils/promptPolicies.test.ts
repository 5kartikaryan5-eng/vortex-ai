import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCinematicVideoPromptInstruction,
  buildFallbackCinematicVideoPrompt,
  buildLengthRewritePrompt,
  buildSearchGroundedImagePromptInstruction,
  buildVisionEditImagePromptInstruction,
  buildVortexSystemInstruction,
  normalizeResponseLength,
} from './promptPolicies';

test('buildVortexSystemInstruction enforces strict no-unnecessary-creator-credit policy and complete answers', () => {
  const instruction = buildVortexSystemInstruction({
    istDateTime: '13/12/2026, 6:00:00 pm IST',
    localDateTime: '13/12/2026, 6:00:00 pm',
    timeZone: 'Asia/Kolkata',
    liveSearchActive: false,
  });

  // Top persona line must stay neutral (no automatic creator credit tag)
  assert.equal(
    instruction.startsWith('You are **Vortex**, a crisp, reliable, helpful AI assistant.'),
    true,
  );

  // Strict prohibition on casual greetings / normal answers
  assert.equal(
    instruction.includes('NEVER mention "Kartik Aryan" or "Team Vortex" in normal answers'),
    true,
  );

  // Explicit creator-only trigger phrase included
  assert.equal(
    instruction.includes('Designed under Team Vortex by Kartik Aryan'),
    true,
  );
  assert.equal(
    instruction.includes('ONLY when the user EXPLICITLY asks who created, built, made, designed'),
    true,
  );

  // Complete, focused, non-truncated default Medium mode
  assert.equal(instruction.includes('COMPLETE, ACCURATE & FOCUSED ANSWERS'), true);
  assert.equal(instruction.includes('MEDIUM MODE (DEFAULT BALANCED)'), true);
});

test('normalizeResponseLength defaults cleanly and buildVortexSystemInstruction adapts to Short, Medium, and Brief', () => {
  assert.equal(normalizeResponseLength(undefined), 'medium');
  assert.equal(normalizeResponseLength('invalid'), 'medium');
  assert.equal(normalizeResponseLength('short'), 'short');
  assert.equal(normalizeResponseLength('medium'), 'medium');
  assert.equal(normalizeResponseLength('brief'), 'brief');

  const shortInst = buildVortexSystemInstruction({
    istDateTime: '15/12/2026, 5:00:00 pm IST',
    localDateTime: '15/12/2026, 5:00:00 pm',
    liveSearchActive: false,
    responseLength: 'short',
  });
  assert.equal(shortInst.includes('SHORT MODE'), true);
  assert.equal(shortInst.includes('2–3 ultra-crisp, complete bullet points'), true);

  const briefInst = buildVortexSystemInstruction({
    istDateTime: '15/12/2026, 5:00:00 pm IST',
    localDateTime: '15/12/2026, 5:00:00 pm',
    liveSearchActive: false,
    responseLength: 'brief',
  });
  assert.equal(briefInst.includes('BRIEF / DETAILED MODE'), true);
  assert.equal(briefInst.includes('comprehensive, step-by-step detailed guide'), true);
});

test('buildLengthRewritePrompt preserves question, prior answer, and target length instructions', () => {
  const shortRewrite = buildLengthRewritePrompt({
    originalQuestion: 'How do solar panels work?',
    previousAnswer: 'Solar panels convert sunlight into electricity.',
    targetLength: 'short',
  });
  assert.equal(shortRewrite.includes('How do solar panels work?'), true);
  assert.equal(shortRewrite.includes('2–3 ultra-crisp bullet points'), true);

  const briefRewrite = buildLengthRewritePrompt({
    originalQuestion: 'How do solar panels work?',
    previousAnswer: 'Solar panels convert sunlight into electricity.',
    targetLength: 'brief',
  });
  assert.equal(briefRewrite.includes('comprehensive, step-by-step detailed guide'), true);
});

test('image grounding prompt instructions require Google Search appearance lookup and Vision preservation', () => {
  const searchPrompt = buildSearchGroundedImagePromptInstruction();
  assert.equal(searchPrompt.includes('Google Search'), true);
  assert.equal(searchPrompt.includes('facial structure'), true);
  assert.equal(searchPrompt.includes('beard/mustache'), true);
  assert.equal(searchPrompt.includes('jersey'), true);

  const visionPrompt = buildVisionEditImagePromptInstruction();
  assert.equal(visionPrompt.includes('preserving the original person/subject'), true);
  assert.equal(visionPrompt.includes('facial structure, pose, and layout'), true);
});

test('buildVortexSystemInstruction injects exact IST date/time and strict never-refuse live search rule', () => {
  const liveInst = buildVortexSystemInstruction({
    istDateTime: '16/12/2026, 6:48:00 am IST',
    localDateTime: '16/12/2026, 6:48:00 am',
    liveSearchActive: true,
  });
  assert.equal(liveInst.includes('Current Live Date & Time: 16/12/2026, 6:48:00 am IST.'), true);
  assert.equal(liveInst.includes('You have real-time Google Search enabled.'), true);
  assert.equal(liveInst.includes('NEVER refuse or say you cannot access live scores.'), true);
});

test('buildVortexSystemInstruction enforces structured formatting, zero guesswork, ambiguity handling, mentor tone, and direct line-1 value', () => {
  const inst = buildVortexSystemInstruction({
    istDateTime: '16/12/2026, 7:31:00 am IST',
    localDateTime: '16/12/2026, 7:31:00 am',
    liveSearchActive: true,
  });
  assert.equal(inst.includes('COMPLETE ANSWERS WITHOUT FLUFF (DIRECT FROM LINE 1)'), true);
  assert.equal(inst.includes('CRYSTAL-CLEAR & WELL-STRUCTURED EXPLANATIONS'), true);
  assert.equal(inst.includes('100% ACCURACY, FACT-CHECKING & ZERO GUESSWORK'), true);
  assert.equal(inst.includes('Never guess, fabricate, or hallucinate'), true);
  assert.equal(inst.includes('If a prompt is ambiguous, answer the **most likely intent**'), true);
  assert.equal(inst.includes('FRIENDLY, ENCOURAGING & MENTOR-LIKE TONE'), true);
  assert.equal(inst.includes('simple real-world examples'), true);
});

test('buildVortexSystemInstruction discloses Team Vortex members ONLY when explicitly asked for all members', () => {
  const inst = buildVortexSystemInstruction({
    istDateTime: '17/12/2026, 5:30:00 am IST',
    localDateTime: '17/12/2026, 5:30:00 am',
    liveSearchActive: false,
  });

  assert.equal(inst.includes('TEAM VORTEX MEMBERS RULE (STRICTLY ON-DEMAND ONLY)'), true);
  assert.equal(inst.includes('NEVER bring up, list, or mention the members or sub-members of Team Vortex on your own'), true);
  assert.equal(inst.includes('ONLY when the user EXPLICITLY asks about the members or all member names of Team Vortex'), true);
  assert.equal(inst.includes('KARTIK ARYAN (OWNER)'), true);
  assert.equal(inst.includes('Laksh Gupta'), true);
  assert.equal(inst.includes('Shreyansh Shrivastava'), true);
  assert.equal(inst.includes('Yash Negi'), true);
});

test('buildVortexSystemInstruction enforces All-in-One Sarvagyani 0-100% A-to-Z mastery and Google Search usage', () => {
  const inst = buildVortexSystemInstruction({
    istDateTime: '17/12/2026, 6:57:00 am IST',
    localDateTime: '17/12/2026, 6:57:00 am',
    liveSearchActive: true,
  });

  assert.equal(inst.includes('ALL-IN-ONE (SARVAGYANI) 0–100% MASTERY & ZERO-IGNORANCE RULE'), true);
  assert.equal(inst.includes('Science, History, Cinema, Technology, Current Affairs, Space, Culture, and General Knowledge'), true);
  assert.equal(inst.includes('complete A-to-Z details'), true);
  assert.equal(inst.includes('NEVER say'), true);
  assert.equal(inst.includes('NEVER refuse or say you cannot access live scores. NEVER say you lack knowledge on a topic.'), true);
  assert.equal(inst.includes('VIDEO PROMPT CONVERSION OVERRIDE'), true);
});

test('cinematic video prompt enhancer requires 4K realism, camera angle, lighting, high frame rate, textures, smooth motion, and English-only output', () => {
  const videoInst = buildCinematicVideoPromptInstruction();
  assert.equal(videoInst.includes('4K realistic AI video generation prompt'), true);
  assert.equal(videoInst.includes('camera angle'), true);
  assert.equal(videoInst.includes('golden hour'), true);
  assert.equal(videoInst.includes('high frame rate'), true);
  assert.equal(videoInst.includes('realistic'), true);
  assert.equal(videoInst.includes('smooth fluid motion'), true);
  assert.equal(videoInst.includes('Return ONLY the single enhanced English prompt'), true);

  const fallbackPrompt = buildFallbackCinematicVideoPrompt('boy running through misty pine forest');
  assert.equal(fallbackPrompt.includes('4K cinematic video'), true);
  assert.equal(fallbackPrompt.includes('60fps high frame rate'), true);
  assert.equal(fallbackPrompt.includes('tracking shot'), true);
  assert.equal(fallbackPrompt.includes('golden hour cinematic lighting'), true);
  assert.equal(fallbackPrompt.includes('boy running through misty pine forest'), true);
});

test('buildVortexSystemInstruction enforces Education & Study Expert rule with NCERT/CBSE default and State Board/ICSE follow-up', () => {
  const inst = buildVortexSystemInstruction({
    istDateTime: '18/12/2026, 5:51:00 am IST',
    localDateTime: '18/12/2026, 5:51:00 am',
    liveSearchActive: true,
  });

  assert.equal(inst.includes('EDUCATION & STUDY EXPERT RULE'), true);
  assert.equal(inst.includes('latest **NCERT / CBSE and Indian syllabus**'), true);
  assert.equal(inst.includes('Board or Class'), true);
  assert.equal(inst.includes('State Board / ICSE'), true);
  assert.equal(inst.includes('chapters, clear headings, and bullet points'), true);
  assert.equal(inst.includes('exact-intent perfection'), true);
  assert.equal(inst.includes('EXACT USER INTENT LOCK (ZERO DRIFT RULE)'), true);
  assert.equal(inst.includes('exact latest syllabus table of contents'), true);
  assert.equal(inst.includes('ZERO-ERROR MATH, PHYSICS & CHEMISTRY VERIFICATION'), true);

  const studyModeInst = buildVortexSystemInstruction({
    istDateTime: '18/12/2026, 6:35:00 am IST',
    localDateTime: '18/12/2026, 6:35:00 am',
    liveSearchActive: true,
    isAcademicStudyQuery: true,
  });
  assert.equal(studyModeInst.includes('ACTIVE ACADEMIC STUDY MODE LOCK'), true);
});
