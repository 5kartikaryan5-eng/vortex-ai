import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  FileText,
  GraduationCap,
  HelpCircle,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { AttachmentItem } from '../types/chat';
import type {
  EducationBoard,
  EducationGrade,
  StudyConfig,
  StudyDoubtItem,
  StudyFlashcard,
  StudyLanguage,
  StudySessionSnapshot,
  StudySubject,
  StudyTabId,
  StudyTabOutput,
} from '../types/study';
import { hasStudySnapshotContent } from '../utils/studySession';
import { isTextCodeFile } from '../utils/chatUtils';
import { buildStudyPdfBlob } from '../utils/pdfExport';
import { fetchWithAutoRetry, toFriendlyClientErrorMessage } from '../utils/resilience';
import {
  buildStudyExportText,
  EDUCATION_BOARDS,
  EDUCATION_GRADE_GROUPS,
  getTopicSuggestions,
  makeStudyCacheKey,
  normalizeChapterInput,
  STUDY_LANGUAGES,
  STUDY_SUBJECTS,
  STUDY_TABS,
} from '../utils/studyUtils';
import { countWords } from '../utils/adSlots';
import { useIndianTts } from '../hooks/useIndianTts';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ModuleErrorBoundary } from './ModuleErrorBoundary';
import { PomodoroTimer } from './PomodoroTimer';

const StudyFlashcardsPanel = lazy(() =>
  import('./StudyFlashcardsPanel').then((m) => ({ default: m.StudyFlashcardsPanel })),
);
const StudyQuizPanel = lazy(() =>
  import('./StudyQuizPanel').then((m) => ({ default: m.StudyQuizPanel })),
);
const StudyRoutinePlanner = lazy(() =>
  import('./StudyRoutinePlanner').then((m) => ({ default: m.StudyRoutinePlanner })),
);

const STUDY_CONFIG_STORAGE_KEY = 'vortex_study_config_v1';

const DEFAULT_CONFIG: StudyConfig = {
  board: 'CBSE',
  grade: 'Class 10',
  subject: 'Physics',
  topic: '',
  language: 'English',
};

function loadStoredConfig(): StudyConfig {
  try {
    const raw = localStorage.getItem(STUDY_CONFIG_STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<StudyConfig>;
    return {
      board: parsed.board || DEFAULT_CONFIG.board,
      grade: parsed.grade || DEFAULT_CONFIG.grade,
      subject: parsed.subject || DEFAULT_CONFIG.subject,
      topic: typeof parsed.topic === 'string' ? parsed.topic : '',
      language: parsed.language || DEFAULT_CONFIG.language,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function makeFileId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface StudyHubProps {
  sessionId?: string | null;
  initialSnapshot?: StudySessionSnapshot | null;
  onSessionSnapshotChange?: (sessionId: string, snapshot: StudySessionSnapshot) => void;
  onStartNewStudySession?: () => void;
  onTotalWordsChange?: (totalWords: number) => void;
}

function makeStudySessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `study-${crypto.randomUUID()}`;
  }
  return `study-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeSnapshotSignature(snapshot: StudySessionSnapshot): string {
  return JSON.stringify({
    board: snapshot.config.board,
    grade: snapshot.config.grade,
    subject: snapshot.config.subject,
    topic: snapshot.config.topic,
    language: snapshot.config.language,
    activeTab: snapshot.activeTab,
    cacheKeys: Object.entries(snapshot.cache).map(([k, v]) => [k, v.generatedAt]),
    flashcardKeys: Object.entries(snapshot.flashcardsByKey).map(([k, v]) => [k, v.length]),
    doubtKeys: Object.entries(snapshot.doubtsByKey).map(([k, v]) => [k, v.length]),
    verifiedKeys: Object.entries(snapshot.verifiedChapters),
  });
}

export function StudyHub({
  sessionId,
  initialSnapshot,
  onSessionSnapshotChange,
  onStartNewStudySession,
  onTotalWordsChange,
}: StudyHubProps = {}) {
  const currentSessionIdRef = useRef<string>(sessionId || makeStudySessionId());
  const initialSigRef = useRef<string | null>(
    initialSnapshot ? makeSnapshotSignature(initialSnapshot) : null,
  );
  const lastSavedSigRef = useRef<string | null>(initialSigRef.current);

  const [config, setConfig] = useState<StudyConfig>(() =>
    initialSnapshot?.config ? { ...initialSnapshot.config } : loadStoredConfig(),
  );
  const [activeTab, setActiveTab] = useState<StudyTabId>(
    () => initialSnapshot?.activeTab || 'explainer',
  );
  const [attachment, setAttachment] = useState<AttachmentItem | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  const [cache, setCache] = useState<Record<string, StudyTabOutput>>(
    () => initialSnapshot?.cache ?? {},
  );
  const [verifiedChapters, setVerifiedChapters] = useState<Record<string, string>>(
    () => initialSnapshot?.verifiedChapters ?? {},
  );
  const [flashcardsByKey, setFlashcardsByKey] = useState<Record<string, StudyFlashcard[]>>(
    () => initialSnapshot?.flashcardsByKey ?? {},
  );
  const [flashcardsLoading, setFlashcardsLoading] = useState<boolean>(false);
  const [flashcardsError, setFlashcardsError] = useState<string | null>(null);

  const [doubtInput, setDoubtInput] = useState<string>('');
  const [doubtLoading, setDoubtLoading] = useState<boolean>(false);
  const [doubtError, setDoubtError] = useState<string | null>(null);
  const [doubtsByKey, setDoubtsByKey] = useState<Record<string, StudyDoubtItem[]>>(
    () => initialSnapshot?.doubtsByKey ?? {},
  );

  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const studyAbortRef = useRef<AbortController | null>(null);
  const flashcardsAbortRef = useRef<AbortController | null>(null);
  const doubtAbortRef = useRef<AbortController | null>(null);
  const {
    speakingId,
    speak: speakIndianTts,
    stopSpeaking: stopSpeech,
  } = useIndianTts();
  const isSpeaking = speakingId === 'study-aloud';

  // Auto-save Study Hub sessions into the shared Saved Conversations sidebar whenever content is generated or updated.
  useEffect(() => {
    if (!onSessionSnapshotChange) return;
    const snapshot: StudySessionSnapshot = {
      config,
      activeTab,
      cache,
      verifiedChapters,
      flashcardsByKey,
      doubtsByKey,
      ...(attachment
        ? {
            attachmentMeta: {
              name: attachment.name,
              kind: attachment.kind,
              mimeType: attachment.mimeType,
              size: attachment.size,
            },
          }
        : initialSnapshot?.attachmentMeta
          ? { attachmentMeta: initialSnapshot.attachmentMeta }
          : {}),
    };
    if (!hasStudySnapshotContent(snapshot)) return;
    const sig = makeSnapshotSignature(snapshot);
    if (sig === lastSavedSigRef.current) return;
    lastSavedSigRef.current = sig;
    onSessionSnapshotChange(currentSessionIdRef.current, snapshot);
  }, [
    activeTab,
    attachment,
    cache,
    config,
    doubtsByKey,
    flashcardsByKey,
    initialSnapshot?.attachmentMeta,
    onSessionSnapshotChange,
    verifiedChapters,
  ]);

  useEffect(() => {
    if (!onTotalWordsChange) return;
    let total = countWords(config.topic) + countWords(doubtInput);
    Object.values(cache).forEach((entry) => {
      total += countWords(entry?.content);
    });
    Object.values(doubtsByKey).forEach((list) => {
      list.forEach((item) => {
        total += countWords(item.question) + countWords(item.answer);
      });
    });
    Object.values(flashcardsByKey).forEach((cards) => {
      cards.forEach((card) => {
        total += countWords(card.front) + countWords(card.back);
      });
    });
    onTotalWordsChange(total);
  }, [cache, config.topic, doubtInput, doubtsByKey, flashcardsByKey, onTotalWordsChange]);

  useEffect(() => {
    return () => {
      studyAbortRef.current?.abort();
      flashcardsAbortRef.current?.abort();
      doubtAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STUDY_CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage errors
    }
  }, [config]);

  const currentTabMeta = useMemo(
    () => STUDY_TABS.find((t) => t.id === activeTab) ?? STUDY_TABS[0],
    [activeTab],
  );

  const topicSuggestions = useMemo(
    () => getTopicSuggestions(config.grade, config.subject),
    [config.grade, config.subject],
  );

  const currentChapterKey = useMemo(
    () =>
      `${config.board}|${config.grade}|${config.subject}|${normalizeChapterInput(config.topic).toLowerCase()}|${config.language}|${attachment ? `att:${attachment.id}` : 'text'}`,
    [config.board, config.grade, config.subject, config.topic, config.language, attachment],
  );

  const currentCacheKey = useMemo(
    () => makeStudyCacheKey(config, activeTab, Boolean(attachment), attachment?.id),
    [config, activeTab, attachment],
  );

  const activeOutput = cache[currentCacheKey] ?? null;
  const activeVerifiedChapter =
    activeOutput?.verifiedChapter ||
    verifiedChapters[currentChapterKey] ||
    normalizeChapterInput(config.topic) ||
    attachment?.name ||
    'Attached Material';
  const activeFlashcards = flashcardsByKey[currentChapterKey] ?? [];
  const activeDoubts = doubtsByKey[currentChapterKey] ?? [];

  const generateTabContent = async (
    targetTab: StudyTabId,
    overrideConfig?: StudyConfig,
    forceRefresh = false,
  ) => {
    const effectiveConfig = overrideConfig ?? config;
    const normalizedTopic = normalizeChapterInput(effectiveConfig.topic);
    if (!normalizedTopic && !attachment) {
      setErrorMsg('Enter a chapter/topic or attach a textbook/notes photo, PDF, or text file first.');
      return;
    }

    const key = makeStudyCacheKey(effectiveConfig, targetTab, Boolean(attachment), attachment?.id);
    if (!forceRefresh && cache[key]) {
      return;
    }

    const chapterKey = `${effectiveConfig.board}|${effectiveConfig.grade}|${effectiveConfig.subject}|${normalizedTopic.toLowerCase()}|${effectiveConfig.language}|${attachment ? `att:${attachment.id}` : 'text'}`;
    const existingHint = verifiedChapters[chapterKey];

    studyAbortRef.current?.abort();
    const controller = new AbortController();
    studyAbortRef.current = controller;

    stopSpeech();
    setErrorMsg(null);
    setIsGenerating(true);

    try {
      const response = await fetchWithAutoRetry(
        '/api/study/generate',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...effectiveConfig,
            topic: normalizedTopic,
            tab: targetTab,
            verifiedChapterHint: existingHint,
            attachment: attachment ?? undefined,
          }),
          signal: controller.signal,
        },
        { maxRetries: 3, baseDelayMs: 650, timeoutMs: 60000 },
      );

      const data = (await response.json()) as {
        content?: string;
        quiz?: StudyTabOutput['quiz'];
        verifiedChapter?: string;
        error?: string;
      };

      if (!response.ok || !data.content) {
        throw new Error(data.error || 'Could not generate study material right now.');
      }

      if (data.verifiedChapter) {
        setVerifiedChapters((prev) => ({
          ...prev,
          [chapterKey]: data.verifiedChapter!,
        }));
      }

      setCache((prev) => ({
        ...prev,
        [key]: {
          content: data.content!,
          quiz: data.quiz,
          verifiedChapter: data.verifiedChapter,
          generatedAt: Date.now(),
        },
      }));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const raw = err instanceof Error ? err.message : 'Unable to generate study content.';
      setErrorMsg(toFriendlyClientErrorMessage(raw));
    } finally {
      if (studyAbortRef.current === controller) {
        setIsGenerating(false);
        studyAbortRef.current = null;
      }
    }
  };

  const handleGenerateFlashcards = async () => {
    const normalizedTopic = normalizeChapterInput(config.topic);
    if (!normalizedTopic && !attachment && !activeOutput) {
      setFlashcardsError('Enter a chapter/topic or attach a study file above first.');
      return;
    }
    flashcardsAbortRef.current?.abort();
    const controller = new AbortController();
    flashcardsAbortRef.current = controller;

    setFlashcardsError(null);
    setFlashcardsLoading(true);
    try {
      const response = await fetchWithAutoRetry(
        '/api/study/flashcards',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...config,
            topic: normalizedTopic,
            verifiedChapterHint: activeVerifiedChapter,
            attachment: attachment ?? undefined,
          }),
          signal: controller.signal,
        },
        { maxRetries: 3, baseDelayMs: 650, timeoutMs: 60000 },
      );
      const data = (await response.json()) as {
        verifiedChapter?: string;
        flashcards?: StudyFlashcard[];
        error?: string;
      };
      if (!response.ok || !Array.isArray(data.flashcards) || data.flashcards.length === 0) {
        throw new Error(data.error || 'Could not create flashcards right now.');
      }
      if (data.verifiedChapter) {
        setVerifiedChapters((prev) => ({
          ...prev,
          [currentChapterKey]: data.verifiedChapter!,
        }));
      }
      setFlashcardsByKey((prev) => ({
        ...prev,
        [currentChapterKey]: data.flashcards!,
      }));
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const raw = err instanceof Error ? err.message : 'Unable to create flashcards.';
      setFlashcardsError(toFriendlyClientErrorMessage(raw));
    } finally {
      if (flashcardsAbortRef.current === controller) {
        setFlashcardsLoading(false);
        flashcardsAbortRef.current = null;
      }
    }
  };

  const handleSubmitDoubt = async (e: FormEvent) => {
    e.preventDefault();
    const cleanQuestion = normalizeChapterInput(doubtInput);
    if (!cleanQuestion) {
      setDoubtError('Type your doubt or numerical question first.');
      return;
    }
    doubtAbortRef.current?.abort();
    const controller = new AbortController();
    doubtAbortRef.current = controller;

    setDoubtError(null);
    setDoubtLoading(true);
    try {
      const response = await fetchWithAutoRetry(
        '/api/study/doubt',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...config,
            topic: normalizeChapterInput(config.topic),
            question: cleanQuestion,
            verifiedChapterHint: activeVerifiedChapter,
            attachment: attachment ?? undefined,
          }),
          signal: controller.signal,
        },
        { maxRetries: 3, baseDelayMs: 650, timeoutMs: 60000 },
      );
      const data = (await response.json()) as {
        verifiedChapter?: string;
        answer?: string;
        error?: string;
      };
      if (!response.ok || !data.answer) {
        throw new Error(data.error || 'Could not resolve your doubt right now.');
      }
      if (data.verifiedChapter) {
        setVerifiedChapters((prev) => ({
          ...prev,
          [currentChapterKey]: data.verifiedChapter!,
        }));
      }
      setDoubtsByKey((prev) => ({
        ...prev,
        [currentChapterKey]: [
          ...(prev[currentChapterKey] ?? []),
          {
            id: makeFileId(),
            question: cleanQuestion,
            answer: data.answer!,
            verifiedChapter: data.verifiedChapter,
            createdAt: Date.now(),
          },
        ],
      }));
      setDoubtInput('');
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const raw = err instanceof Error ? err.message : 'Unable to answer doubt right now.';
      setDoubtError(toFriendlyClientErrorMessage(raw));
    } finally {
      if (doubtAbortRef.current === controller) {
        setDoubtLoading(false);
        doubtAbortRef.current = null;
      }
    }
  };

  const handleSubmitTopic = (e: FormEvent) => {
    e.preventDefault();
    void generateTabContent(activeTab, config, true);
  };

  const handleSelectTab = (tabId: StudyTabId) => {
    setActiveTab(tabId);
    setErrorMsg(null);
    const key = makeStudyCacheKey(config, tabId, Boolean(attachment), attachment?.id);
    if (!cache[key] && (config.topic.trim() || attachment)) {
      void generateTabContent(tabId, config, false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setFileError(null);
    setErrorMsg(null);

    const lowerName = file.name.toLowerCase();
    const isImage = file.type.startsWith('image/');
    const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
    const isText = isTextCodeFile(file.name, file.type);

    try {
      if (isImage) {
        const base64Data = await readFileAsBase64(file);
        setAttachment({
          id: makeFileId(),
          name: file.name,
          mimeType: file.type || 'image/png',
          size: file.size,
          kind: 'image',
          base64Data,
          previewUrl: `data:${file.type || 'image/png'};base64,${base64Data}`,
        });
      } else if (isPdf) {
        const base64Data = await readFileAsBase64(file);
        setAttachment({
          id: makeFileId(),
          name: file.name,
          mimeType: 'application/pdf',
          size: file.size,
          kind: 'file',
          base64Data,
        });
      } else if (isText) {
        const textContent = await file.text();
        setAttachment({
          id: makeFileId(),
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          kind: 'file',
          textContent,
        });
      } else {
        setFileError('Please upload a textbook photo (PNG/JPG), PDF, or text notes file.');
      }
    } catch {
      setFileError(`Unable to read "${file.name}".`);
    }
  };

  const handleCopyNotes = async () => {
    if (!activeOutput) return;
    const text = buildStudyExportText(
      config,
      currentTabMeta.label,
      activeOutput.content,
      activeOutput.quiz,
    );
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleListenAloud = () => {
    if (!activeOutput) return;
    speakIndianTts('study-aloud', activeOutput.content, {
      hintLanguage: config.language,
    });
  };

  const handleDownloadTxt = () => {
    if (!activeOutput) return;
    const text = buildStudyExportText(
      config,
      currentTabMeta.label,
      activeOutput.content,
      activeOutput.quiz,
    );
    const safeSlug = (config.topic || 'vortex-study-notes')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42);
    triggerBlobDownload(
      new Blob([text], { type: 'text/plain;charset=utf-8' }),
      `${safeSlug || 'vortex-study'}-${activeTab}.txt`,
    );
  };

  const handleDownloadPdf = () => {
    if (!activeOutput) return;
    const text = buildStudyExportText(
      config,
      currentTabMeta.label,
      activeOutput.content,
      activeOutput.quiz,
    );
    const pdfBlob = buildStudyPdfBlob(
      `Vortex Study Hub - ${currentTabMeta.shortLabel}`,
      `${config.board} | ${config.grade} | ${config.subject} | ${config.topic || 'Notes'}`,
      text,
    );
    const safeSlug = (config.topic || 'vortex-study-notes')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 42);
    triggerBlobDownload(pdfBlob, `${safeSlug || 'vortex-study'}-${activeTab}.pdf`);
  };

  return (
    <div data-testid="study-hub-workspace" className="mx-auto max-w-6xl space-y-6 py-5 sm:py-7">
      {/* Hero Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-white/12 bg-[#16161C] text-sky-400 shadow-[0_6px_18px_rgba(0,0,0,0.4)]">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <h1 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold tracking-tight text-[#D2D6E0]">
              Vortex Study Hub
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400">
              Nursery to Competitive Exams — adaptive explainers, short notes, tricks, quizzes, exam guidance &amp; strategy
            </p>
          </div>
        </div>
        {onStartNewStudySession && (
          <button
            type="button"
            data-testid="study-new-session-button"
            onClick={onStartNewStudySession}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#16161C] px-3 py-2 text-xs font-semibold text-neutral-200 transition-all hover:border-sky-400/55 hover:bg-[#2563EB]/20 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <Plus className="h-3.5 w-3.5 text-sky-300" />
            <span>New Topic</span>
          </button>
        )}
      </div>

      {/* 1. Universal Education Level & Syllabus Selector Bar */}
      <section
        aria-label="Syllabus and level selector"
        className="vortex-glass rounded-2xl border border-white/10 p-4 sm:p-5 shadow-[0_14px_40px_rgba(0,0,0,0.5)]"
      >
        <form onSubmit={handleSubmitTopic} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Board / Curriculum */}
            <div>
              <label
                htmlFor="study-board-select"
                className="mb-1.5 block text-xs font-semibold text-neutral-300"
              >
                Board / Curriculum
              </label>
              <select
                id="study-board-select"
                data-testid="study-board-select"
                value={config.board}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, board: e.target.value as EducationBoard }))
                }
                className="w-full rounded-xl border border-white/12 bg-[#141419] px-3 py-2.5 text-sm text-white focus:border-[#3B82F6]/65 focus:outline-none"
              >
                {EDUCATION_BOARDS.map((b) => (
                  <option key={b} value={b} className="bg-[#141419] text-white">
                    {b}
                  </option>
                ))}
              </select>
            </div>

            {/* Grade / Level */}
            <div>
              <label
                htmlFor="study-grade-select"
                className="mb-1.5 block text-xs font-semibold text-neutral-300"
              >
                Grade / Level
              </label>
              <select
                id="study-grade-select"
                data-testid="study-grade-select"
                value={config.grade}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, grade: e.target.value as EducationGrade }))
                }
                className="w-full rounded-xl border border-white/12 bg-[#141419] px-3 py-2.5 text-sm text-white focus:border-[#3B82F6]/65 focus:outline-none"
              >
                {EDUCATION_GRADE_GROUPS.map((group) => (
                  <optgroup key={group.label} label={group.label} className="bg-[#141419] text-neutral-300">
                    {group.grades.map((g) => (
                      <option key={g} value={g} className="bg-[#141419] text-white">
                        {g}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Subject / Stream */}
            <div>
              <label
                htmlFor="study-subject-select"
                className="mb-1.5 block text-xs font-semibold text-neutral-300"
              >
                Subject / Stream
              </label>
              <select
                id="study-subject-select"
                data-testid="study-subject-select"
                value={config.subject}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, subject: e.target.value as StudySubject }))
                }
                className="w-full rounded-xl border border-white/12 bg-[#141419] px-3 py-2.5 text-sm text-white focus:border-[#3B82F6]/65 focus:outline-none"
              >
                {STUDY_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub} className="bg-[#141419] text-white">
                    {sub}
                  </option>
                ))}
              </select>
            </div>

            {/* Language Selector */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-neutral-300">
                Explanation Language
              </span>
              <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/12 bg-[#141419] p-1">
                {STUDY_LANGUAGES.map((lang) => {
                  const active = config.language === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      data-testid={`study-lang-${lang}`}
                      onClick={() =>
                        setConfig((prev) => ({ ...prev, language: lang as StudyLanguage }))
                      }
                      className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                        active
                          ? 'bg-[#2563EB]/25 text-white border border-[#3B82F6]/70 shadow-[0_0_12px_rgba(37,99,235,0.3)]'
                          : 'border border-transparent text-neutral-400 hover:text-white'
                      }`}
                    >
                      {lang}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Chapter / Topic Input + Book/Notes Upload + Submit */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <input
                type="text"
                data-testid="study-topic-input"
                value={config.topic}
                onChange={(e) => setConfig((prev) => ({ ...prev, topic: e.target.value }))}
                placeholder="Enter chapter, topic, or question (e.g., Ohm's Law, Photosynthesis, Phonics)..."
                aria-label="Chapter or topic"
                className="w-full rounded-xl border border-white/12 bg-[#141419] px-4 py-3 text-sm text-white placeholder:text-neutral-400 focus:border-[#3B82F6]/60 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.txt,.md"
                onChange={handleFileChange}
                aria-label="Upload Book or Notes Photo"
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-white/14 bg-[#18181F] px-3.5 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_16px_rgba(59,130,246,0.3)] whitespace-nowrap"
              >
                <Paperclip className="h-4 w-4 text-sky-400" />
                <span>Upload Book/Notes</span>
              </button>

              <button
                type="submit"
                disabled={isGenerating || (!config.topic.trim() && !attachment)}
                data-testid="study-generate-btn"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-sky-400/55 bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(37,99,235,0.34)] transition-all hover:bg-[#3B82F6] hover:border-sky-300/80 hover:shadow-[0_0_26px_rgba(56,189,248,0.5)] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none whitespace-nowrap"
              >
                {isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{isGenerating ? 'Preparing Lesson...' : 'Teach Me'}</span>
              </button>
            </div>
          </div>

          {/* Quick-Try Topic Prompts */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-neutral-400">Quick topics:</span>
            {topicSuggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => {
                  const next = { ...config, topic: suggestion };
                  setConfig(next);
                  void generateTabContent(activeTab, next, false);
                }}
                className="rounded-lg border border-white/10 bg-[#17171D] px-2.5 py-1 text-xs text-neutral-300 transition-all hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_12px_rgba(59,130,246,0.24)]"
              >
                {suggestion}
              </button>
            ))}
          </div>

          {/* Attached Book/Notes Chip */}
          {(attachment || fileError) && (
            <div className="flex flex-wrap items-center gap-2">
              {attachment && (
                <div
                  data-testid="study-attached-file-chip"
                  className="relative flex items-center gap-2 rounded-xl border border-sky-400/35 bg-[#191921] px-2.5 py-1.5 pr-8 text-xs text-neutral-100"
                >
                  {attachment.kind === 'image' && attachment.previewUrl ? (
                    <img
                      src={attachment.previewUrl}
                      alt={attachment.name}
                      className="h-8 w-8 rounded-lg object-cover"
                    />
                  ) : (
                    <FileCode2 className="h-4 w-4 text-sky-400" />
                  )}
                  <span className="max-w-[200px] truncate font-medium">{attachment.name}</span>
                  <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                    File Locked
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachment(null)}
                    aria-label="Remove attached study file"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-neutral-300 hover:bg-rose-500/70 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}
              {fileError && <span className="text-xs text-rose-300">{fileError}</span>}
            </div>
          )}
        </form>
      </section>

      {/* 2. Intelligent Level-Adaptive Teaching Engine (6 Dedicated Tabs) */}
      <section
        aria-label="Adaptive Teaching Engine"
        className="vortex-glass rounded-2xl border border-white/10 p-4 sm:p-6 shadow-[0_14px_40px_rgba(0,0,0,0.5)]"
      >
        {/* 6-Tab Strip (3x2 on desktop, 2x3 on mobile/tablet) */}
        <div
          role="tablist"
          aria-label="Study Hub learning modes"
          className="grid grid-cols-2 gap-2 border-b border-white/10 pb-4 lg:grid-cols-3"
        >
          {STUDY_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`study-tab-${tab.id}`}
                onClick={() => handleSelectTab(tab.id)}
                className={`flex flex-col items-start rounded-xl border px-3 py-2.5 sm:px-3.5 text-left transition-all ${
                  active
                    ? 'border-[#3B82F6]/75 bg-[#2563EB]/24 text-white shadow-[0_0_18px_rgba(37,99,235,0.34)] hover:bg-[#2563EB]/30'
                    : 'border-white/10 bg-[#15151B] text-neutral-300 hover:border-[#3B82F6]/45 hover:bg-[#1B1B24] hover:text-white'
                }`}
              >
                <span className="text-xs sm:text-sm font-semibold leading-snug">{tab.shortLabel}</span>
                <span className="mt-0.5 line-clamp-1 text-[11px] text-neutral-400">
                  {tab.description}
                </span>
              </button>
            );
          })}
        </div>

        {/* Output Action Bar */}
        {activeOutput && !isGenerating && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#141419] px-3.5 py-2.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-300">
              <BookOpen className="h-4 w-4 text-sky-400" />
              <span className="font-semibold text-white">{config.grade}</span>
              <span>•</span>
              <span>{config.board}</span>
              <span>•</span>
              <span>{config.subject}</span>
              {activeOutput.verifiedChapter && (
                <span
                  data-testid="study-verified-chapter"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-200"
                >
                  <CheckCircle2 className="h-3 w-3" />
                  <span>Syllabus Verified: {activeOutput.verifiedChapter}</span>
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid="study-copy-btn"
                onClick={() => void handleCopyNotes()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1A22] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-sky-400" />}
                <span>{copied ? 'Copied' : 'Copy Notes'}</span>
              </button>

              {isSpeaking ? (
                <div
                  data-testid="study-speaking-controls"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#3B82F6]/70 bg-[#2563EB]/22 px-2.5 py-1 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.34)]"
                >
                  <span className="inline-flex items-center gap-1 animate-pulse">
                    <span>🔊 Speaking (Indian Voice)...</span>
                  </span>
                  <button
                    type="button"
                    data-testid="study-listen-btn"
                    onClick={handleListenAloud}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35"
                  >
                    <span>⏹️ Stop</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="study-listen-btn"
                  onClick={handleListenAloud}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1A22] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
                >
                  <span>🔊 Listen Aloud</span>
                </button>
              )}

              <button
                type="button"
                data-testid="study-export-txt-btn"
                onClick={handleDownloadTxt}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1A22] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
              >
                <FileText className="h-3.5 w-3.5 text-sky-400" />
                <span>Save TXT</span>
              </button>

              <button
                type="button"
                data-testid="study-export-pdf-btn"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1A1A22] px-2.5 py-1.5 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
              >
                <Download className="h-3.5 w-3.5 text-sky-400" />
                <span>Save PDF</span>
              </button>

              <button
                type="button"
                onClick={() => void generateTabContent(activeTab, config, true)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#1A1A22] px-2.5 py-1.5 text-xs font-medium text-neutral-300 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
              >
                <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
                <span>Refresh</span>
              </button>
            </div>
          </div>
        )}

        {/* Content Viewport */}
        <div className="mt-5">
          {errorMsg && (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/35 bg-rose-500/12 px-4 py-3 text-sm text-rose-200"
            >
              <span>{errorMsg}</span>
              <button
                type="button"
                onClick={() => void generateTabContent(activeTab, config, true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-rose-300/40 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-500/35"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {isGenerating ? (
            <div
              data-testid="study-loading-state"
              className="space-y-5 rounded-2xl border border-white/10 bg-[#121217] p-5 sm:p-6"
            >
              <div className="flex flex-col items-center justify-center text-center sm:flex-row sm:justify-between sm:text-left">
                <div className="flex items-center gap-3">
                  <Loader2 className="h-6 w-6 animate-spin text-sky-400 shrink-0" />
                  <div>
                    <p className="font-[var(--font-display)] text-sm sm:text-base font-semibold text-white">
                      Crafting your {currentTabMeta.shortLabel} for {config.grade}...
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-400">
                      Adapting depth, examples &amp; {config.board} alignment in {config.language}
                    </p>
                  </div>
                </div>
              </div>

              <div aria-hidden="true" className="space-y-3 pt-1">
                <div className="relative h-5 w-2/5 overflow-hidden rounded-lg bg-white/8">
                  <div className="vortex-vision-shimmer absolute inset-0" />
                </div>
                <div className="relative h-3 w-full overflow-hidden rounded-full bg-white/6">
                  <div className="vortex-vision-shimmer absolute inset-0" />
                </div>
                <div className="relative h-3 w-11/12 overflow-hidden rounded-full bg-white/6">
                  <div className="vortex-vision-shimmer absolute inset-0" />
                </div>
                <div className="relative h-3 w-3/4 overflow-hidden rounded-full bg-white/5">
                  <div className="vortex-vision-shimmer absolute inset-0" />
                </div>
                <div className="grid gap-3 pt-2 sm:grid-cols-2">
                  <div className="relative h-24 overflow-hidden rounded-xl border border-white/8 bg-[#17171F]">
                    <div className="vortex-vision-shimmer absolute inset-0" />
                  </div>
                  <div className="relative h-24 overflow-hidden rounded-xl border border-white/8 bg-[#17171F]">
                    <div className="vortex-vision-shimmer absolute inset-0" />
                  </div>
                </div>
              </div>
            </div>
          ) : activeOutput ? (
            <div data-testid="study-output-area" className="rounded-2xl border border-white/10 bg-[#111116] p-4 sm:p-6">
              <MarkdownRenderer content={activeOutput.content} />
              {activeTab === 'practice' && activeOutput.quiz && activeOutput.quiz.length > 0 && (
                <ModuleErrorBoundary name="5-MCQ Quiz" compact resetKeys={[activeTab, activeOutput.generatedAt]}>
                  <Suspense
                    fallback={
                      <div className="mt-4 rounded-xl border border-white/10 bg-[#141419] p-4 text-xs text-neutral-300">
                        Loading interactive practice quiz…
                      </div>
                    }
                  >
                    <StudyQuizPanel questions={activeOutput.quiz} />
                  </Suspense>
                </ModuleErrorBoundary>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#121217]/60 px-6 py-10 text-center">
              <p className="font-[var(--font-display)] text-base font-semibold text-white">
                {currentTabMeta.label}
              </p>
              <p className="mx-auto mt-1.5 max-w-xl text-xs sm:text-sm text-neutral-400">
                Pick your Board, Grade (Nursery to Competitive), Subject, and enter any chapter above — or click one of the quick topics to start learning stress-free!
              </p>
            </div>
          )}

          {/* Interactive Flip Flashcards + Chapter Doubt Box (always ready once a topic, attachment, or lesson is active) */}
          {(config.topic.trim() || attachment || activeOutput) && (
            <div className="mt-6 space-y-5">
              <ModuleErrorBoundary name="Flashcards" compact resetKeys={[activeVerifiedChapter]}>
                <Suspense
                  fallback={
                    <div className="rounded-2xl border border-white/10 bg-[#121217] p-4 text-xs text-neutral-300">
                      Loading Flashcards…
                    </div>
                  }
                >
                  <StudyFlashcardsPanel
                    chapterTitle={activeVerifiedChapter}
                    flashcards={activeFlashcards}
                    isLoading={flashcardsLoading}
                    errorMsg={flashcardsError}
                    onGenerateFlashcards={() => void handleGenerateFlashcards()}
                  />
                </Suspense>
              </ModuleErrorBoundary>

              <section
                aria-label="Ask Any Doubt on This Chapter"
                data-testid="study-doubt-panel"
                className="rounded-2xl border border-white/10 bg-[#121217] p-4 sm:p-5"
              >
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 font-[var(--font-display)] text-base sm:text-lg font-semibold text-white">
                      <HelpCircle className="h-5 w-5 text-sky-400" />
                      <span>Ask Any Doubt on This Chapter</span>
                    </h3>
                    <p className="text-xs text-neutral-400">
                      Stuck on a concept, formula, or numerical in{' '}
                      <span className="font-medium text-neutral-200">{activeVerifiedChapter}</span>? Ask freely in English, Hindi, or Hinglish.
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSubmitDoubt} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    data-testid="study-doubt-input"
                    value={doubtInput}
                    onChange={(e) => setDoubtInput(e.target.value)}
                    placeholder={`Ask any doubt or numerical on ${activeVerifiedChapter}...`}
                    aria-label="Ask any doubt on this chapter"
                    className="flex-1 rounded-xl border border-white/12 bg-[#18181F] px-4 py-2.5 text-sm text-white placeholder:text-neutral-400 focus:border-[#3B82F6]/65 focus:outline-none"
                  />
                  <button
                    type="submit"
                    data-testid="study-doubt-submit-btn"
                    disabled={doubtLoading || !doubtInput.trim()}
                    className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/55 bg-[#2563EB] px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-[0_0_18px_rgba(37,99,235,0.34)] transition-all hover:bg-[#3B82F6] hover:border-sky-300/80 hover:shadow-[0_0_24px_rgba(56,189,248,0.48)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none whitespace-nowrap"
                  >
                    {doubtLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span>{doubtLoading ? 'Solving...' : 'Ask Doubt'}</span>
                  </button>
                </form>

                {doubtError && (
                  <div className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2 text-xs text-rose-200">
                    {doubtError}
                  </div>
                )}

                {activeDoubts.length > 0 && (
                  <div data-testid="study-doubt-list" className="mt-4 space-y-3">
                    {activeDoubts.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl border border-white/10 bg-[#17171D] p-4"
                      >
                        <div className="mb-2 flex items-start gap-2 border-b border-white/8 pb-2">
                          <span className="mt-0.5 text-xs font-bold text-sky-400">Q:</span>
                          <p className="text-sm font-semibold text-white">{item.question}</p>
                        </div>
                        <div className="text-sm text-neutral-200">
                          <MarkdownRenderer content={item.answer} />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      </section>

      {/* 3. AI Daily Study Routine & Built-in Pomodoro Focus Timer */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <ModuleErrorBoundary name="Timetable Generator" compact>
            <Suspense
              fallback={
                <div className="vortex-glass rounded-2xl border border-white/10 p-6 text-xs text-neutral-300">
                  Loading Smart Study Routine Planner…
                </div>
              }
            >
              <StudyRoutinePlanner
                board={config.board}
                grade={config.grade}
                language={config.language}
              />
            </Suspense>
          </ModuleErrorBoundary>
        </div>
        <div className="lg:col-span-4">
          <ModuleErrorBoundary name="Pomodoro Timer" compact>
            <PomodoroTimer />
          </ModuleErrorBoundary>
        </div>
      </div>
    </div>
  );
}
