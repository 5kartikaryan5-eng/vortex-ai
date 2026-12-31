import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStudyDoubtSystemInstruction,
  buildStudyExportText,
  buildStudyFlashcardsInstruction,
  buildStudySystemInstruction,
  buildSyllabusVerificationInstruction,
  computeRoutineProgress,
  formatTimerClock,
  getAgeTier,
  makeStudyCacheKey,
  normalizeChapterInput,
  parseStudyFlashcardsPayload,
  parseStudyQuizPayload,
  parseStudyRoutinePayload,
  parseSyllabusVerificationPayload,
  STUDY_TABS,
} from './studyUtils';
import { buildStudyPdfBytes } from './pdfExport';

test('getAgeTier maps Nursery through Competitive grades into early, school, and higher tiers', () => {
  assert.equal(getAgeTier('Nursery'), 'early');
  assert.equal(getAgeTier('UKG'), 'early');
  assert.equal(getAgeTier('Class 2'), 'early');
  assert.equal(getAgeTier('Class 3'), 'school');
  assert.equal(getAgeTier('Class 10'), 'school');
  assert.equal(getAgeTier('Class 12'), 'school');
  assert.equal(getAgeTier('Undergraduate / College'), 'higher');
  assert.equal(getAgeTier('Competitive Exams (UPSC / SSC / Coding)'), 'higher');
});

test('buildStudySystemInstruction adapts tone and language to grade, board, and all 6 tabs', () => {
  assert.equal(STUDY_TABS.length, 6);
  assert.deepEqual(
    STUDY_TABS.map((t) => t.id),
    ['explainer', 'notes', 'tricks', 'practice', 'guidance', 'strategy'],
  );

  const earlyPrompt = buildStudySystemInstruction({
    board: 'Kids Early Learning',
    grade: 'LKG',
    subject: 'All Subjects / Phonics & Numbers',
    language: 'English',
    tab: 'explainer',
  });
  assert.equal(/rhymes|stories|emoji/i.test(earlyPrompt), true);

  const schoolHinglishTricks = buildStudySystemInstruction({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Physics',
    language: 'Hinglish',
    tab: 'tricks',
  });
  assert.equal(/Hinglish/i.test(schoolHinglishTricks), true);
  assert.equal(/mnemonics|Topper Secrets/i.test(schoolHinglishTricks), true);

  const collegeHindiNotes = buildStudySystemInstruction({
    board: 'College / University / Competitive',
    grade: 'Undergraduate / College',
    subject: 'Computer Science / AI',
    language: 'Hindi',
    tab: 'notes',
  });
  assert.equal(/Devanagari/i.test(collegeHindiNotes), true);
  assert.equal(/deep conceptual clarity/i.test(collegeHindiNotes), true);
  assert.equal(/2 to 4 well-placed emojis/i.test(collegeHindiNotes), true);
  assert.equal(/ONE-LINE closing suggestion/i.test(collegeHindiNotes), true);
  assert.equal(collegeHindiNotes.includes('💡 क्या मैं आपको'), true);

  const icseGuidance = buildStudySystemInstruction({
    board: 'ICSE / ISC',
    grade: 'Class 10',
    subject: 'Chemistry',
    language: 'English',
    tab: 'guidance',
  });
  assert.equal(/ICSE \/ ISC/i.test(icseGuidance), true);
  assert.equal(/Answer Presentation/i.test(icseGuidance), true);
  assert.equal(/Common Traps/i.test(icseGuidance), true);

  const jeeStrategy = buildStudySystemInstruction({
    board: 'JEE / NEET / CUET',
    grade: 'Class 12',
    subject: 'Physics',
    language: 'Hinglish',
    tab: 'strategy',
  });
  assert.equal(/80\/20/i.test(jeeStrategy), true);
  assert.equal(/Revision Cycles/i.test(jeeStrategy), true);
  assert.equal(/Time Management/i.test(jeeStrategy), true);
  assert.equal(/Team Vortex/i.test(jeeStrategy), true);
  assert.equal(/Kartik Aryan/i.test(jeeStrategy), true);

  const autoLangPrompt = buildStudySystemInstruction({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Physics',
    language: 'Auto',
    tab: 'explainer',
  });
  assert.equal(/Automatically detect the exact language and script/i.test(autoLangPrompt), true);
});

test('parseStudyQuizPayload extracts fenced JSON questions safely', () => {
  const raw = `\`\`\`json
  {
    "importantQuestionsMarkdown": "### Important Q&As\\n1. Define Ohm's Law.",
    "quiz": [
      {
        "question": "What is the SI unit of electrical resistance?",
        "options": ["Volt", "Ampere", "Ohm", "Watt"],
        "correctIndex": 2,
        "explanation": "Resistance is measured in Ohms (Ω)."
      },
      {
        "question": "Which law relates V, I, and R?",
        "options": ["Newton's Law", "Ohm's Law", "Boyle's Law", "Hooke's Law"],
        "correctIndex": 1,
        "explanation": "V = I × R is Ohm's Law."
      }
    ]
  }
  \`\`\``;
  const parsed = parseStudyQuizPayload(raw);
  assert.equal(parsed.importantQuestionsMarkdown.includes("Define Ohm's Law"), true);
  assert.equal(parsed.quiz.length, 2);
  assert.equal(parsed.quiz[0].correctIndex, 2);
  assert.equal(parsed.quiz[1].options[1], "Ohm's Law");
});

test('parseStudyRoutinePayload and computeRoutineProgress compute completion percentage accurately', () => {
  const parsed = parseStudyRoutinePayload(
    JSON.stringify({
      title: 'Class 10 Board Booster',
      summary: '4-hour focused plan',
      items: [
        {
          timeSlot: '04:00 PM - 04:50 PM',
          durationLabel: '50 mins',
          subject: 'Mathematics',
          activity: 'Quadratic Equations practice set',
          type: 'study',
        },
        {
          timeSlot: '04:50 PM - 05:00 PM',
          durationLabel: '10 mins',
          subject: 'Break',
          activity: 'Stretch and hydrate',
          type: 'break',
        },
        {
          timeSlot: '05:00 PM - 05:45 PM',
          durationLabel: '45 mins',
          subject: 'Science',
          activity: 'Quick revision flashcards',
          type: 'revision',
        },
      ],
    }),
  );

  assert.equal(parsed.items.length, 3);
  assert.equal(computeRoutineProgress(parsed.items).percentage, 0);

  const updated = parsed.items.map((item, idx) =>
    idx < 2 ? { ...item, completed: true } : item,
  );
  assert.deepEqual(computeRoutineProgress(updated), {
    completedCount: 2,
    totalCount: 3,
    percentage: 67,
  });
});

test('formatTimerClock and export builders format timers, TXT, and valid PDF headers', () => {
  assert.equal(formatTimerClock(1500), '25:00');
  assert.equal(formatTimerClock(300), '05:00');
  assert.equal(formatTimerClock(9), '00:09');

  const txt = buildStudyExportText(
    {
      board: 'CBSE',
      grade: 'Class 10',
      subject: 'General Science',
      topic: 'Photosynthesis',
      language: 'English',
    },
    'Short Notes',
    'Plants convert light energy into chemical energy.',
  );
  assert.equal(txt.includes('Photosynthesis'), true);
  assert.equal(txt.includes('CBSE'), true);

  const pdfBytes = buildStudyPdfBytes('Photosynthesis', 'CBSE | Class 10', txt);
  const pdfText = new TextDecoder().decode(pdfBytes);
  assert.equal(pdfText.startsWith('%PDF-1.4'), true);
  assert.equal(pdfText.includes('%%EOF'), true);
});

test('syllabus verification, chapter lock, solved numericals, flashcards, and doubt solver work cleanly on misspelled input', () => {
  assert.equal(normalizeChapterInput('  "ohm lw"  '), 'ohm lw');

  const verInst = buildSyllabusVerificationInstruction({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Physics',
  });
  assert.equal(verInst.includes('NEVER ask the student to upload a book'), true);
  assert.equal(verInst.includes('Google Search'), true);

  const parsedSyllabus = parseSyllabusVerificationPayload(
    '```json\n{"canonicalChapter":"Electricity — Ohm\'s Law","subtopics":["Ohm\'s Law V = IR","Resistance & Resistivity","Series & Parallel Resistors"]}\n```',
    'ohm lw',
  );
  assert.equal(parsedSyllabus.canonicalChapter, "Electricity — Ohm's Law");
  assert.equal(parsedSyllabus.subtopics.length, 3);

  // Safe fallback if malformed JSON
  const fallbackSyllabus = parseSyllabusVerificationPayload('not-json', 'photosynthsis');
  assert.equal(fallbackSyllabus.canonicalChapter, 'photosynthsis');

  const lockedExplainer = buildStudySystemInstruction({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Physics',
    language: 'English',
    tab: 'explainer',
    verifiedSyllabusContext: parsedSyllabus,
  });
  assert.equal(lockedExplainer.includes('VERIFIED SYLLABUS LOCK'), true);
  assert.equal(lockedExplainer.includes("Electricity — Ohm's Law"), true);
  assert.equal(lockedExplainer.includes('Step-by-Step Solved Numericals'), true);

  const fcInst = buildStudyFlashcardsInstruction({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Physics',
    language: 'English',
    verifiedChapter: "Electricity — Ohm's Law",
  });
  assert.equal(fcInst.includes("Electricity — Ohm's Law"), true);

  const cards = parseStudyFlashcardsPayload(
    JSON.stringify({
      flashcards: [
        { front: 'State Ohm’s Law.', back: 'V = I × R at constant temperature.', hint: 'V, I, R' },
        { front: 'SI unit of resistance?', back: 'Ohm (Ω).' },
      ],
    }),
  );
  assert.equal(cards.length, 2);
  assert.equal(cards[0].id, 'fc-1');
  assert.equal(cards[0].hint, 'V, I, R');

  const doubtInst = buildStudyDoubtSystemInstruction({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Physics',
    language: 'Hinglish',
    verifiedChapter: "Electricity — Ohm's Law",
  });
  assert.equal(doubtInst.includes("Electricity — Ohm's Law"), true);
  assert.equal(doubtInst.includes('Step-by-Step Working'), true);
});

test('uploaded file mode enforces strict source lock and unique attachment cache keys', () => {
  const fileInst = buildStudySystemInstruction({
    board: 'CBSE',
    grade: 'Class 9',
    subject: 'Physics',
    language: 'Hinglish',
    tab: 'notes',
    hasUploadedFile: true,
    uploadedFileName: 'Motion_Chapter_Notes.pdf',
  });
  assert.equal(fileInst.includes('STRICT FILE-LOCK MODE & EXACT USER INTENT LOCK'), true);
  assert.equal(fileInst.includes('Extract 100% of the text, chapter headings, tables, values, definitions, and formulas'), true);
  assert.equal(fileInst.includes('Motion_Chapter_Notes.pdf'), true);
  assert.equal(fileInst.includes('ZERO OUTSIDE MIXING'), true);
  assert.equal(fileInst.includes('Step-by-Step Math, Physics & Chemistry Verification'), true);
  assert.equal(fileInst.includes('Class 9'), true);
  assert.equal(fileInst.includes('Hinglish'), true);
  assert.equal(fileInst.includes('Google Search grounding'), false);

  const directInst = buildStudySystemInstruction({
    board: 'CBSE',
    grade: 'Class 10',
    subject: 'Social Science / History / Geography',
    language: 'English',
    tab: 'explainer',
  });
  assert.equal(directInst.includes('exact latest syllabus table of contents'), true);
  assert.equal(directInst.includes('EXACT USER INTENT LOCK'), true);

  const fileFcInst = buildStudyFlashcardsInstruction({
    board: 'CBSE',
    grade: 'Class 9',
    subject: 'Physics',
    language: 'English',
    verifiedChapter: 'Motion_Chapter_Notes.pdf',
    hasUploadedFile: true,
    uploadedFileName: 'Motion_Chapter_Notes.pdf',
  });
  assert.equal(fileFcInst.includes('STRICTLY from the uploaded file "Motion_Chapter_Notes.pdf"'), true);

  const fileDoubtInst = buildStudyDoubtSystemInstruction({
    board: 'CBSE',
    grade: 'Class 9',
    subject: 'Physics',
    language: 'Hindi',
    verifiedChapter: 'Motion_Chapter_Notes.pdf',
    hasUploadedFile: true,
    uploadedFileName: 'Motion_Chapter_Notes.pdf',
  });
  assert.equal(fileDoubtInst.includes('Uploaded File'), true);
  assert.equal(fileDoubtInst.includes('Extract 100% of the relevant text, tables, and formulas'), true);
  assert.equal(fileDoubtInst.includes('ZERO-ERROR VERIFICATION'), true);

  const cfg = {
    board: 'CBSE' as const,
    grade: 'Class 9' as const,
    subject: 'Physics' as const,
    topic: '',
    language: 'English' as const,
  };
  const keyFileA = makeStudyCacheKey(cfg, 'explainer', true, 'att-1');
  const keyFileB = makeStudyCacheKey(cfg, 'explainer', true, 'att-2');
  const keyText = makeStudyCacheKey(cfg, 'explainer', false);
  assert.notEqual(keyFileA, keyFileB);
  assert.notEqual(keyFileA, keyText);
});
