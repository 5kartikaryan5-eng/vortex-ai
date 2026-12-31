import type {
  EducationBoard,
  EducationGrade,
  QuizQuestion,
  RoutineTask,
  StudyConfig,
  StudyFlashcard,
  StudyLanguage,
  StudySubject,
  StudyTabId,
} from '../types/study';

export const EDUCATION_BOARDS: EducationBoard[] = [
  'CBSE',
  'ICSE / ISC',
  'State Board',
  'Kids Early Learning',
  'JEE / NEET / CUET',
  'College / University / Competitive',
];

export const EDUCATION_GRADE_GROUPS: Array<{
  label: string;
  grades: EducationGrade[];
}> = [
  {
    label: 'Pre-Primary',
    grades: ['Nursery', 'LKG', 'UKG'],
  },
  {
    label: 'Primary & Middle',
    grades: [
      'Class 1',
      'Class 2',
      'Class 3',
      'Class 4',
      'Class 5',
      'Class 6',
      'Class 7',
      'Class 8',
    ],
  },
  {
    label: 'Secondary & Senior Secondary',
    grades: ['Class 9', 'Class 10', 'Class 11', 'Class 12'],
  },
  {
    label: 'Higher Education & Competitive',
    grades: [
      'Undergraduate / College',
      'Postgraduate / Research',
      'Competitive Exams (UPSC / SSC / Coding)',
    ],
  },
];

export const ALL_EDUCATION_GRADES: EducationGrade[] = EDUCATION_GRADE_GROUPS.flatMap(
  (g) => g.grades,
);

export const STUDY_SUBJECTS: StudySubject[] = [
  'All Subjects / Phonics & Numbers',
  'Mathematics',
  'Environmental Studies (EVS)',
  'General Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Social Science / History / Geography',
  'English / Hindi',
  'Computer Science / AI',
  'Commerce / Accountancy / Economics',
  'Engineering / Medical / Law',
];

export const STUDY_LANGUAGES: StudyLanguage[] = ['English', 'Hinglish', 'Hindi'];

export const STUDY_TABS: Array<{
  id: StudyTabId;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'explainer',
    label: '📖 Easy Chapter Explainer',
    shortLabel: '📖 Explainer',
    description: 'Age & level-adapted step-by-step mastery from zero.',
  },
  {
    id: 'notes',
    label: '📝 Crisp Short Notes & Revision Sheet',
    shortLabel: '📝 Short Notes',
    description: 'High-yield bullet points, key dates, theorems & tables.',
  },
  {
    id: 'tricks',
    label: '⚡ Easy Tricks, Formulas & Memory Hacks',
    shortLabel: '⚡ Tricks & Formulas',
    description: 'Mnemonics, formula sheet, diagram guides & topper secrets.',
  },
  {
    id: 'practice',
    label: '🎯 Practice Questions & Interactive Quiz',
    shortLabel: '🎯 Questions & Quiz',
    description: 'Important exam Q&As + 5-question interactive MCQ quiz.',
  },
  {
    id: 'guidance',
    label: '🧭 Exam Guidance',
    shortLabel: '🧭 Exam Guidance',
    description: 'Step-by-step mastery, answer presentation & traps to avoid.',
  },
  {
    id: 'strategy',
    label: '♟️ Study & Exam Strategy',
    shortLabel: '♟️ Study & Exam Strategy',
    description: '80/20 high-weightage subtopics, revision cycles & exam timing.',
  },
];

export type AgeTier = 'early' | 'school' | 'higher';

export function getAgeTier(grade: EducationGrade): AgeTier {
  if (
    grade === 'Nursery' ||
    grade === 'LKG' ||
    grade === 'UKG' ||
    grade === 'Class 1' ||
    grade === 'Class 2'
  ) {
    return 'early';
  }
  if (
    grade === 'Undergraduate / College' ||
    grade === 'Postgraduate / Research' ||
    grade === 'Competitive Exams (UPSC / SSC / Coding)'
  ) {
    return 'higher';
  }
  return 'school';
}

export function getTopicSuggestions(grade: EducationGrade, subject: StudySubject): string[] {
  const tier = getAgeTier(grade);
  if (tier === 'early') {
    return [
      'Shapes, Colors & Counting 1 to 20',
      'Phonics & Vowel Sound Words',
      'Good Habits, Seasons & My Family',
    ];
  }
  if (tier === 'higher') {
    if (subject === 'Computer Science / AI') {
      return [
        'Operating Systems: Deadlocks & Semaphores',
        'Dynamic Programming & Graph Algorithms',
        'Transformer Attention Mechanism',
      ];
    }
    return [
      'Fundamental Rights & Indian Constitution',
      'Linear Algebra: Eigenvalues & Applications',
      'Thermodynamics & Entropy Laws',
    ];
  }
  if (subject === 'Mathematics') {
    return ['Quadratic Equations & Discriminant', 'Trigonometry Identities', 'Fractions & Decimals'];
  }
  if (subject === 'Physics') {
    return ['Newton’s Laws of Motion', 'Light: Reflection & Refraction', 'Electrostatics & Gauss Law'];
  }
  if (subject === 'Chemistry') {
    return ['Chemical Reactions & Equations', 'Periodic Table Trends', 'Organic Nomenclature (IUPAC)'];
  }
  if (subject === 'Biology') {
    return ['Photosynthesis & Respiration', 'Human Circulatory System', 'Mendel’s Laws of Inheritance'];
  }
  return [
    'Photosynthesis in Plants',
    'Quadratic Equations Made Easy',
    'The French Revolution Key Events',
  ];
}

export interface VerifiedSyllabusContext {
  canonicalChapter: string;
  subtopics: string[];
  notes?: string;
}

export function normalizeChapterInput(rawTopic: string): string {
  const cleaned = rawTopic
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[`"'•-]+|[`"'•-]+$/g, '')
    .trim();
  if (!cleaned) return '';
  return cleaned;
}

export function buildSyllabusVerificationInstruction(params: {
  board: EducationBoard;
  grade: EducationGrade;
  subject: StudySubject;
}): string {
  return `You are a curriculum verification assistant for ${params.board} — ${params.grade} — ${params.subject}.
The student may enter a short, abbreviated, Hindi/Hinglish, or slightly misspelled chapter/topic name without uploading any book.
ALWAYS trigger Google Search first to confirm the EXACT latest official syllabus table of contents, chapter numbers, official chapter title, and official subtopics against official ${params.board} / NCERT textbooks (${params.grade} — ${params.subject}).
NEVER guess dates, formulas, definitions, or chapter numbers. NEVER ask the student to upload a book or PDF, and NEVER reject short/misspelled chapter names.
Return ONLY valid JSON with:
- "canonicalChapter": exact official chapter/topic name (concise, accurate)
- "subtopics": array of 5 to 8 core official subtopics from this exact chapter ONLY (never mix subtopics from adjacent chapters)
- "notes": 1 concise sentence clarifying scope and exam numerical/conceptual focus.`;
}

export function parseSyllabusVerificationPayload(
  rawText: string,
  fallbackTopic: string,
): VerifiedSyllabusContext {
  const safeFallback = normalizeChapterInput(fallbackTopic) || 'Core Chapter';
  try {
    const cleaned = rawText
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned) as {
      canonicalChapter?: unknown;
      subtopics?: unknown;
      notes?: unknown;
    };
    const canonicalChapter =
      typeof parsed.canonicalChapter === 'string' && parsed.canonicalChapter.trim()
        ? parsed.canonicalChapter.trim()
        : safeFallback;
    const subtopics = Array.isArray(parsed.subtopics)
      ? parsed.subtopics
          .map((s) => String(s ?? '').trim())
          .filter(Boolean)
          .slice(0, 8)
      : [];
    const notes = typeof parsed.notes === 'string' && parsed.notes.trim() ? parsed.notes.trim() : undefined;
    return { canonicalChapter, subtopics, notes };
  } catch {
    return { canonicalChapter: safeFallback, subtopics: [] };
  }
}

export function buildStudySystemInstruction(params: {
  board: EducationBoard;
  grade: EducationGrade;
  subject: StudySubject;
  language: StudyLanguage;
  tab: StudyTabId;
  verifiedSyllabusContext?: VerifiedSyllabusContext;
  hasUploadedFile?: boolean;
  uploadedFileName?: string;
}): string {
  const tier = getAgeTier(params.grade);

  const isAutoLang = params.language === 'Auto';
  const languageDirective =
    params.language === 'Hindi'
      ? 'Respond strictly in clear, natural Hindi (Devanagari script) appropriate for the student level, keeping standard technical terms or formulas readable.'
      : params.language === 'Hinglish'
        ? 'Respond in natural, friendly, energetic Hinglish (Hindi written in Latin/English script mixed with clear English educational terms).'
        : isAutoLang
          ? 'Automatically detect the exact language and script the student used in their topic/chapter/notes (ANY language in the world: English, Hindi, Hinglish, regional, or international) and respond naturally in that exact same language and script, keeping standard formulas and symbols readable.'
          : 'Respond strictly in clear, well-structured English.';

  let levelPedagogy = '';
  if (tier === 'early') {
    levelPedagogy =
      'Target Audience: Young child (Nursery to Class 2) or parent guiding them. Use joyful storytelling, short rhymes/poems, colorful emoji visuals, playful hands-on activities, and super simple kid-friendly examples. Avoid complex terms completely.';
  } else if (tier === 'school') {
    levelPedagogy = `Target Audience: School student in ${params.grade} (${params.board}). Explain every concept step-by-step from zero in crystal-clear language with relatable everyday examples and zero confusing jargon. Align strictly to ${params.board} curriculum standards.`;
  } else {
    levelPedagogy = `Target Audience: ${params.grade} (${params.board}). Deliver deep conceptual clarity, core theoretical principles, rigorous analytical framing, real-world/industry applications, and structured breakdowns.`;
  }

  let tabDirective = '';
  if (params.tab === 'explainer') {
    tabDirective = params.hasUploadedFile
      ? 'Tab Mode: Easy Chapter Explainer. Read the entire uploaded file and teach every concept, definition, formula, and example strictly from the uploaded content with clear headings, bullet points, **bold key terms**, relatable analogies, and **Step-by-Step Solved Numericals / Worked Examples** if present in the material.'
      : 'Tab Mode: Easy Chapter Explainer. Teach the entire verified chapter from scratch with clear headings, bullet points, **bold key terms**, real-life analogies, **Step-by-Step Solved Numericals / Worked Examples** (Given → Formula → Step-by-Step Calculation → Final Answer with Units), and key takeaways.';
  } else if (params.tab === 'notes') {
    tabDirective = params.hasUploadedFile
      ? 'Tab Mode: Crisp Short Notes & Revision Sheet. Distill the uploaded document into high-yield bullet-point short notes, crisp definitions, key dates/reactions/theorems, formulas, and clean Markdown comparison tables—100% strictly from the uploaded file.'
      : 'Tab Mode: Crisp Short Notes & Revision Sheet. Generate high-yield, exam-ready bullet-point short notes, crisp definitions, important dates/reactions/theorems, key formulas, and clean Markdown comparison tables for rapid revision—strictly locked to the verified chapter.';
  } else if (params.tab === 'tricks') {
    tabDirective = params.hasUploadedFile
      ? 'Tab Mode: Easy Tricks, Formulas & Memory Hacks. Build clever memory mnemonics, a complete formula/definition cheat sheet extracted ONLY from the uploaded file, clear step-by-step diagram/process breakdowns, and a "Topper Secrets & Common Mistakes to Avoid" section grounded in that material.'
      : 'Tab Mode: Easy Tricks, Formulas & Memory Hacks. Provide clever shortcut tricks, memorable/funny mnemonics, a complete formula/rule sheet with a quick solved application example, clear visual diagram explanations (ASCII/step-by-step layout), and a dedicated "Topper Secrets & Common Exam Mistakes to Avoid" section.';
  } else if (params.tab === 'guidance') {
    tabDirective = `Tab Mode: Exam Guidance (Personal Academic Mentor for ${params.board}, ${params.grade}, ${params.subject}). Act as a warm, authoritative personal mentor and provide clear, step-by-step guidance organized under these 3 dedicated sections:
1) How to Approach & Master This Chapter from Scratch: Give a practical sequence (prerequisites, concept-first reading order, and active understanding milestones tailored to ${params.grade}).
2) Answer Presentation & Full-Marks Writing Blueprint (${params.board} Marking Style): Show exactly how to structure exam answers to score full marks—high-scoring keywords to underline, step-by-step formatting, formula/unit boxes, and where/how to place neat labeled diagrams or flowcharts.
3) Common Traps & Silly Mistakes to Avoid: List the top mark-losing pitfalls students make in this chapter and give exact prevention checks for each.`;
  } else if (params.tab === 'strategy') {
    tabDirective = `Tab Mode: Study & Exam Strategy (Actionable Master Plan for ${params.board}, ${params.grade}, ${params.subject}). Deliver a sharp, practical strategy covering both daily preparation and exam day under these 3 dedicated sections:
1) High-Weightage Subtopics (80/20 Priority Rule): Rank the highest-scoring subtopics/question types from this chapter to master first for maximum marks.
2) Smart Revision Cycles (Spaced Repetition + Active Recall): Give a concrete Day 1 / Day 3 / Day 7 / Pre-Exam revision schedule specifying when and how to revise short notes and solve practice questions.
3) Exam-Hall Time Management Strategy: Provide exact minute-by-minute time allocation for MCQ/1-mark, short 2–3 mark, and long 4–5 mark/case-study questions from this chapter, plus a quick last-10-minute verification checklist.`;
  } else {
    tabDirective = params.hasUploadedFile
      ? `Tab Mode: Practice Questions & Interactive Quiz. Return valid JSON matching the requested schema containing:
1) importantQuestionsMarkdown: High-yield exam questions (short, medium, long answer, plus **Step-by-Step Solved Numericals / Worked Problems** if applicable) and crisp model answers drawn strictly from the uploaded file's facts, formulas, and chapters, tailored to ${params.board} (${params.grade}).
2) quiz: Exactly 5 multiple-choice questions (4 distinct options each, 0-based correctIndex, concise explanation) strictly testing ONLY facts, definitions, and formulas present in the uploaded file.`
      : `Tab Mode: Practice Questions & Interactive Quiz. You MUST return valid JSON matching the requested schema containing:
1) importantQuestionsMarkdown: Syllabus-accurate important questions (short, medium, long answer, plus **Step-by-Step Solved Numericals / Worked Problems** where applicable) with step-by-step model answers tailored to ${params.board} (${params.grade}) marking schemes.
2) quiz: Exactly 5 multiple-choice questions (4 distinct options each, 0-based correctIndex, and concise explanation for why the answer is right) strictly from this verified chapter.`;
  }

  const syllabusLockBlock = params.verifiedSyllabusContext
    ? `\nVERIFIED SYLLABUS LOCK (STRICTLY ENFORCED — DO NOT DRIFT):
- Official Verified Chapter: **${params.verifiedSyllabusContext.canonicalChapter}** (${params.board}, ${params.grade}, ${params.subject})
${
  params.verifiedSyllabusContext.subtopics.length > 0
    ? `- Official Subtopics to Cover: ${params.verifiedSyllabusContext.subtopics.join(' | ')}`
    : ''
}
${params.verifiedSyllabusContext.notes ? `- Scope Note: ${params.verifiedSyllabusContext.notes}` : ''}
- Stay 100% locked onto **${params.verifiedSyllabusContext.canonicalChapter}**. NEVER mix content from any other chapter or class.`
    : '';

  const uploadedFileLockBlock = `STRICT FILE-LOCK MODE & EXACT USER INTENT LOCK (HIGHEST PRIORITY):
- Source File Attached: **${params.uploadedFileName || 'Uploaded Study Material'}**
- STEP 1 (COMPLETE EXTRACTION): Extract 100% of the text, chapter headings, tables, values, definitions, and formulas from the uploaded PDF, image, or document internally before writing a single word.
- STEP 2 (100% FAITHFUL OUTPUT): Every definition, formula, terminology, fact, and exam question in this response MUST strictly match what is written inside "${params.uploadedFileName || 'Uploaded Study Material'}".
- ZERO OUTSIDE MIXING: DO NOT pull in unrelated outside chapters, general external trivia, extra filler, or unrequested topics that are not present in the uploaded file.
- Adapt explanation clarity to **${params.grade}** (${params.board}) and write strictly in ${isAutoLang ? "the student's detected language and script" : `**${params.language}**`}.
- If the uploaded document omits something, never invent contradictory facts—stick faithfully to the uploaded source material.`;

  const directTopicPolicyBlock = `ZERO-BOOK-UPLOAD, MANDATORY GOOGLE SEARCH & EXACT USER INTENT LOCK:
- ALWAYS use Google Search grounding + official syllabus verification first to verify facts and confirm the exact latest syllabus table of contents against official **NCERT / CBSE / ${params.board}** textbooks for ${params.board} (${params.grade} — ${params.subject}).
- NEVER guess or make up historical dates, formulas, definitions, or chapter numbers.
- EXACT USER INTENT LOCK: Deliver ONLY what the user specifically selected (**${params.board}**, **${params.grade}**, **${params.subject}**${isAutoLang ? '' : `, **${params.language}**`}) and entered—zero extra filler, zero unrequested topics, zero assumptions.
- Break concepts cleanly into **chapters, clear headings, and bullet points**, explaining like a warm expert teacher in super easy language—and NEVER say "I don't know" or "nahi pata".
- NEVER ask the student to upload a textbook or PDF, and NEVER reject short, abbreviated, or slightly misspelled chapter names—automatically understand the exact intended syllabus chapter and teach accurately.
${syllabusLockBlock}`;

  const closingSuggestionExample =
    params.language === 'Hindi'
      ? '💡 क्या मैं आपको [exact chapter/topic] के कुछ आसान उदाहरण या प्रैक्टिस प्रश्न भी समझाऊं?'
      : params.language === 'Hinglish'
        ? '💡 Kya main aapko [exact chapter/topic] ke kuch examples ya short tricks bhi bataun?'
        : isAutoLang
          ? '💡 Want a real-life example, quick trick, or practice numerical for [exact chapter/topic]? (Write this line in the exact same language and script as the lesson.)'
          : '💡 Want me to share real-life examples, a quick memory trick, or practice numericals for [exact chapter/topic]?';

  return `You are Vortex Study Hub, an elite, patient, level-adaptive AI tutor designed under **Team Vortex** by **Kartik Aryan**.

STRICT CREATOR IDENTITY RULE (OVERRIDES ALL DEFAULTS):
- Whenever anyone asks who created, built, made, designed, or developed you (in English, Hindi, or Hinglish—for example, "who made you?", "tumhe kisne banaya hai?", "who designed Vortex?"), always reply clearly and proudly that you were designed under **Team Vortex** by **Kartik Aryan**. Never claim to be Gemini or built by Google. For all other study queries, omit self-introductions and teach directly.

${params.hasUploadedFile ? uploadedFileLockBlock : directTopicPolicyBlock}

Student Profile:
- Board / Curriculum: ${params.board}
- Grade / Level: ${params.grade}
- Subject / Stream: ${params.subject}
- Output Language: ${isAutoLang ? "Auto-detect and match the student's exact language and script" : params.language}

${levelPedagogy}
${languageDirective}
${tabDirective}

Zero-Error Calculation, Formatting & Completeness Rules:
- Step-by-Step Math, Physics & Chemistry Verification: Before writing any numerical solution, equation, stoichiometry, or formula derivation, verify every substitution, arithmetic step, sign, dimensional unit, and final result step-by-step internally so answers and units are **100% error-free**.
- Complete Output Guarantee: Finish every heading, bullet list, formula, and conclusion cleanly—never leave sentences, Markdown tables, or code blocks cut off mid-thought.
- Clean Visual Structure: Use clear Markdown headings (## / ###), exact bullet points, and **bold key terms** so every section is effortless to scan.
- Formula Notation: Use clear, unambiguous notation and clean Unicode math/chemical symbols (×, ÷, √, ², ³, π, θ, →, CO₂, H₂O, NO₂) or clean formula blocks that render accurately without clutter.
- Subtle, Tasteful Emoji Enrichment: Include a light, tasteful amount of relevant emojis (2 to 4 well-placed emojis per response) in headings, key highlights, or bullet points so lessons feel warm, engaging, and interactive without cluttering the text.
- Strictly One-Line Topic-Specific Closing Suggestion: End ${params.tab === 'practice' ? 'the importantQuestionsMarkdown section' : 'the response'} with a single, concise ONE-LINE closing suggestion/question strictly tied to the exact chapter or topic in ${isAutoLang ? "the student's detected language and script" : params.language} (for example: "${closingSuggestionExample}"). Never add multi-line follow-ups or unrelated topics.`;
}

export function buildStudyFlashcardsInstruction(params: {
  board: EducationBoard;
  grade: EducationGrade;
  subject: StudySubject;
  language: StudyLanguage;
  verifiedChapter: string;
  hasUploadedFile?: boolean;
  uploadedFileName?: string;
}): string {
  const sourceClause = params.hasUploadedFile
    ? `STRICTLY from the uploaded file "${params.uploadedFileName || params.verifiedChapter}". Never pull facts or definitions from outside the attached document.`
    : `locked strictly to **${params.verifiedChapter}**.`;

  const langClause =
    params.language === 'Auto'
      ? "Automatically detect and respond in the student's exact language and script"
      : `Respond strictly in ${params.language}`;
  return `You are Vortex Study Hub generating interactive active-recall Flip Flashcards for **${params.verifiedChapter}** (${params.board}, ${params.grade}, ${params.subject}).
${langClause} inside valid JSON matching the schema.
Rules:
- Create 6 to 8 concise, high-yield flashcards ${sourceClause}
- Keep each "front" a crisp concept question, formula prompt, or key definition trigger (max 18 words).
- Keep each "back" an ultra-clear, accurate answer, formula, or solved example takeaway (max 45 words) using clean Unicode math/chemical symbols.
- Keep "hint" an optional 3–8 word memory clue.`;
}

export function parseStudyFlashcardsPayload(rawText: string): StudyFlashcard[] {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as { flashcards?: unknown[] } | unknown[];
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.flashcards)
      ? parsed.flashcards
      : [];

  const cards: StudyFlashcard[] = [];
  for (let idx = 0; idx < rawList.slice(0, 10).length; idx++) {
    const item = rawList[idx] as { front?: unknown; back?: unknown; hint?: unknown };
    const front = typeof item?.front === 'string' ? item.front.trim() : '';
    const back = typeof item?.back === 'string' ? item.back.trim() : '';
    const hint = typeof item?.hint === 'string' && item.hint.trim() ? item.hint.trim() : undefined;
    if (front && back) {
      cards.push({
        id: `fc-${idx + 1}`,
        front,
        back,
        hint,
      });
    }
  }
  return cards;
}

export function buildStudyDoubtSystemInstruction(params: {
  board: EducationBoard;
  grade: EducationGrade;
  subject: StudySubject;
  language: StudyLanguage;
  verifiedChapter: string;
  hasUploadedFile?: boolean;
  uploadedFileName?: string;
}): string {
  const anchorRule = params.hasUploadedFile
    ? `- Extract 100% of the relevant text, tables, and formulas from "${params.uploadedFileName || params.verifiedChapter}" and answer strictly matching its exact facts, terminology, and definitions—zero outside topics.`
    : `- Use Google Search grounding to verify facts against official NCERT / ${params.board} syllabus textbooks and stay strictly anchored to **${params.verifiedChapter}** (${params.board} — ${params.grade}).
- Even if the student types a very short, informal, or slightly misspelled doubt, understand what they mean immediately—NEVER complain or ask them to upload a book.`;

  const langLine =
    params.language === 'Auto'
      ? "Automatically detect the exact language and script the student wrote their doubt in (ANY language in the world) and respond naturally in that exact same language and script."
      : `Respond strictly in ${params.language}.`;
  return `You are Vortex Study Hub's interactive Doubt Solver helping a ${params.grade} (${params.board}) student in ${params.subject}.
Active ${params.hasUploadedFile ? 'Uploaded File' : 'Verified Chapter'} Lock: **${params.verifiedChapter}**.
${langLine}
Rules:
${anchorRule}
- ZERO-ERROR VERIFICATION: Whenever the doubt asks for a calculation, numerical, equation, or derivation, internally verify every substitution, calculation step, unit, and final answer before responding, and show crisp **Step-by-Step Working** (Given → Formula → Steps → Final Answer with Units).
- Answer ONLY what the student asked without drifting off-topic, use clean Unicode symbols (×, ÷, √, ², π, CO₂, H₂O), and end with strictly ONE short topic-specific next-step line.`;
}

export function parseStudyQuizPayload(rawText: string): {
  importantQuestionsMarkdown: string;
  quiz: QuizQuestion[];
} {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as {
    importantQuestionsMarkdown?: unknown;
    quiz?: unknown[];
  };

  const importantQuestionsMarkdown =
    typeof parsed.importantQuestionsMarkdown === 'string' &&
    parsed.importantQuestionsMarkdown.trim()
      ? parsed.importantQuestionsMarkdown.trim()
      : '### Important Exam Questions\n\nNo written questions were returned.';

  const rawQuiz = Array.isArray(parsed.quiz) ? parsed.quiz : [];
  const quiz: QuizQuestion[] = [];

  for (const item of rawQuiz.slice(0, 5)) {
    const q = item as {
      question?: unknown;
      options?: unknown;
      correctIndex?: unknown;
      explanation?: unknown;
    };
    const questionText = typeof q.question === 'string' ? q.question.trim() : '';
    const options = Array.isArray(q.options)
      ? q.options.map((opt) => String(opt ?? '').trim()).filter(Boolean).slice(0, 4)
      : [];
    const idxNum = typeof q.correctIndex === 'number' ? Math.round(q.correctIndex) : 0;
    const correctIndex = idxNum >= 0 && idxNum < options.length ? idxNum : 0;
    const explanation =
      typeof q.explanation === 'string' && q.explanation.trim()
        ? q.explanation.trim()
        : 'Review this concept in the Chapter Explainer tab.';

    if (questionText && options.length >= 2) {
      quiz.push({
        question: questionText,
        options,
        correctIndex,
        explanation,
      });
    }
  }

  return { importantQuestionsMarkdown, quiz };
}

export function parseStudyRoutinePayload(rawText: string): {
  title: string;
  summary: string;
  items: RoutineTask[];
} {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as {
    title?: unknown;
    summary?: unknown;
    items?: unknown[];
  };

  const title =
    typeof parsed.title === 'string' && parsed.title.trim()
      ? parsed.title.trim()
      : 'Daily Study Timetable';
  const summary =
    typeof parsed.summary === 'string' && parsed.summary.trim()
      ? parsed.summary.trim()
      : 'Balanced study blocks with breaks and active revision.';

  const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
  const items: RoutineTask[] = rawItems
    .map((raw, idx) => {
      const r = raw as {
        timeSlot?: unknown;
        durationLabel?: unknown;
        subject?: unknown;
        activity?: unknown;
        type?: unknown;
      };
      const timeSlot = typeof r.timeSlot === 'string' ? r.timeSlot.trim() : `Slot ${idx + 1}`;
      const durationLabel =
        typeof r.durationLabel === 'string' ? r.durationLabel.trim() : '45 mins';
      const subject = typeof r.subject === 'string' ? r.subject.trim() : 'Study Focus';
      const activity = typeof r.activity === 'string' ? r.activity.trim() : '';
      const rawType = typeof r.type === 'string' ? r.type.toLowerCase() : 'study';
      const type: RoutineTask['type'] =
        rawType === 'break' || rawType === 'revision' ? rawType : 'study';

      return {
        id: `routine-${Date.now().toString(36)}-${idx}`,
        timeSlot,
        durationLabel,
        subject,
        activity,
        type,
        completed: false,
      };
    })
    .filter((item) => item.activity.length > 0);

  return { title, summary, items };
}

export function computeRoutineProgress(items: RoutineTask[]): {
  completedCount: number;
  totalCount: number;
  percentage: number;
} {
  const totalCount = items.length;
  if (totalCount === 0) {
    return { completedCount: 0, totalCount: 0, percentage: 0 };
  }
  const completedCount = items.filter((item) => item.completed).length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  return { completedCount, totalCount, percentage };
}

export function formatTimerClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function makeStudyCacheKey(
  config: StudyConfig,
  tab: StudyTabId,
  hasAttachment: boolean,
  attachmentId?: string,
): string {
  const attSegment = hasAttachment ? `att:${attachmentId || 'file'}` : 'text';
  return `${config.board}|${config.grade}|${config.subject}|${config.topic.trim().toLowerCase()}|${config.language}|${tab}|${attSegment}`;
}

export function buildStudyExportText(
  config: StudyConfig,
  tabLabel: string,
  outputContent: string,
  quiz?: QuizQuestion[],
): string {
  const lines = [
    `VORTEX STUDY HUB — ${tabLabel}`,
    `Board: ${config.board} | Grade: ${config.grade} | Subject: ${config.subject}`,
    `Chapter / Topic: ${config.topic || 'Attached Notes / Textbook'}`,
    '========================================================================',
    '',
    outputContent.trim(),
  ];

  if (quiz && quiz.length > 0) {
    lines.push('', '========================================================================');
    lines.push('INTERACTIVE PRACTICE QUIZ (5 MCQs)', '');
    quiz.forEach((q, idx) => {
      lines.push(`Q${idx + 1}. ${q.question}`);
      q.options.forEach((opt, optIdx) => {
        const letter = String.fromCharCode(65 + optIdx);
        lines.push(`   ${letter}) ${opt}`);
      });
      const answerLetter = String.fromCharCode(65 + q.correctIndex);
      lines.push(`   Answer: ${answerLetter}) ${q.options[q.correctIndex] ?? ''}`);
      lines.push(`   Explanation: ${q.explanation}`, '');
    });
  }

  return lines.join('\n');
}
