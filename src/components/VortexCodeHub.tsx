import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Download,
  FileCode2,
  FilePlus2,
  Hammer,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Terminal,
  Trash2,
} from 'lucide-react';
import type {
  CodeBuildPlan,
  CodeBuilderChatMessage,
  CodeBuilderHistoryItem,
  CodeCourseLevel,
  CodeCourseModule,
  CodeLanguageCategory,
  CodeLessonDoubtMessage,
  CodeProjectFile,
  CodeRunResult,
  CodeSessionSnapshot,
  CodeSubTab,
} from '../types/code';
import {
  buildReactPreviewSrcDoc,
  CODE_LANGUAGE_CATEGORIES,
  CODING_LANGUAGES,
  computeCourseProgress,
  filterCodingLanguages,
  findLanguageOption,
  getModuleStageInfo,
  groupLanguagesByCategory,
  hasCodeSnapshotContent,
  inferFileLanguage,
  normalizeBuilderSuggestions,
  resolveActiveLanguageLabel,
  sanitizeProjectFilePath,
  unifyFilesToSingleCodeFile,
  userRequestedMultipleFiles,
} from '../utils/codeLab';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { CodeSyntaxEditor } from './CodeSyntaxEditor';
import { MarkdownRenderer } from './MarkdownRenderer';

interface VortexCodeHubProps {
  sessionId: string | null;
  initialSnapshot: CodeSessionSnapshot | null;
  onSessionSnapshotChange: (sessionId: string, snapshot: CodeSessionSnapshot) => void;
  onStartNewCodeSession: () => void;
  onTriggerAdRefresh: () => void;
}

function makeCodeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `code-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

const LEVEL_STYLES: Record<CodeCourseLevel, string> = {
  Beginner: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200',
  Intermediate: 'border-sky-400/35 bg-sky-500/12 text-sky-200',
  Advanced: 'border-violet-400/35 bg-violet-500/12 text-violet-200',
  'Pro Mastery': 'border-amber-400/35 bg-amber-500/12 text-amber-200',
};

const SHORT_CATEGORY_LABEL: Record<CodeLanguageCategory, string> = {
  'Web & Frontend': 'Web',
  'Backend & Enterprise': 'Backend',
  'Systems, Low-Level & Hardware': 'Systems',
  'Mobile & Cross-Platform': 'Mobile',
  'Data Science, AI & Math': 'Data & AI',
  'Databases & Query Languages': 'Databases',
  'Scripting, DevOps & Shell': 'Scripting',
  'Blockchain, Game Dev & Functional': 'Web3 / Games / FP',
};

export function VortexCodeHub({
  sessionId,
  initialSnapshot,
  onSessionSnapshotChange,
  onStartNewCodeSession,
  onTriggerAdRefresh,
}: VortexCodeHubProps) {
  const localSessionIdRef = useRef<string>(sessionId || makeCodeId());
  useEffect(() => {
    if (sessionId) {
      localSessionIdRef.current = sessionId;
    }
  }, [sessionId]);

  const initialLang = findLanguageOption(initialSnapshot?.selectedLanguageId || 'python');

  const [activeSubTab, setActiveSubTab] = useState<CodeSubTab>(
    initialSnapshot?.activeSubTab || 'courses',
  );

  // Languages & Courses State
  const [selectedLanguageId, setSelectedLanguageId] = useState<string>(initialLang.id);
  const [customLanguage, setCustomLanguage] = useState<string>(
    initialSnapshot?.customLanguage || '',
  );
  const [langSearch, setLangSearch] = useState<string>('');
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<CodeLanguageCategory | 'ALL'>(
    'ALL',
  );
  const [selectedCourseLevel, setSelectedCourseLevel] = useState<CodeCourseLevel>(
    initialSnapshot?.selectedCourseLevel || 'Beginner',
  );
  const [courseLanguageLabel, setCourseLanguageLabel] = useState<string>(
    initialSnapshot?.courseLanguageLabel || initialLang.label,
  );
  const [courseModules, setCourseModules] = useState<CodeCourseModule[]>(
    initialSnapshot?.courseModules || [],
  );
  const [activeModuleIndex, setActiveModuleIndex] = useState<number>(
    initialSnapshot?.activeModuleIndex || 0,
  );
  const [runnerCode, setRunnerCode] = useState<string>(
    initialSnapshot?.runnerCode ?? initialLang.defaultCode,
  );
  const [runnerStdin, setRunnerStdin] = useState<string>(initialSnapshot?.runnerStdin || '');
  const [lastRunResult, setLastRunResult] = useState<CodeRunResult | null>(
    initialSnapshot?.lastRunResult || null,
  );
  const [webPreviewKey, setWebPreviewKey] = useState<number>(0);
  const [webPreviewCode, setWebPreviewCode] = useState<string>(() =>
    initialLang.isWebRunner ? (initialSnapshot?.runnerCode ?? initialLang.defaultCode) : '',
  );
  const [isGeneratingCourse, setIsGeneratingCourse] = useState<boolean>(false);
  const [isRunningCode, setIsRunningCode] = useState<boolean>(false);
  const [courseError, setCourseError] = useState<string | null>(null);

  // Code Builder State (clean clutter-free entry screen)
  const [builderPrompt, setBuilderPrompt] = useState<string>(initialSnapshot?.builderPrompt || '');
  const [buildPlan, setBuildPlan] = useState<CodeBuildPlan | null>(
    initialSnapshot?.buildPlan || null,
  );
  const [projectFiles, setProjectFiles] = useState<CodeProjectFile[]>(
    initialSnapshot?.projectFiles || [],
  );
  const [activeFilePath, setActiveFilePath] = useState<string | null>(
    initialSnapshot?.activeFilePath || initialSnapshot?.projectFiles?.[0]?.path || null,
  );
  const [builderHistory, setBuilderHistory] = useState<CodeBuilderHistoryItem[]>(
    initialSnapshot?.builderHistory || [],
  );
  const [builderMessages, setBuilderMessages] = useState<CodeBuilderChatMessage[]>(() => {
    if (Array.isArray(initialSnapshot?.builderMessages) && initialSnapshot.builderMessages.length > 0) {
      return initialSnapshot.builderMessages;
    }
    if (Array.isArray(initialSnapshot?.builderHistory) && initialSnapshot.builderHistory.length > 0) {
      const rebuilt: CodeBuilderChatMessage[] = [];
      for (const h of [...initialSnapshot.builderHistory].reverse()) {
        rebuilt.push({
          id: `${h.id}-u`,
          role: 'user',
          text: h.prompt,
          timestamp: h.timestamp,
        });
        rebuilt.push({
          id: `${h.id}-a`,
          role: 'assistant',
          text: h.summary,
          changedFiles: h.changedFiles,
          timestamp: h.timestamp,
        });
      }
      return rebuilt;
    }
    return [];
  });
  const [latestSuggestions, setLatestSuggestions] = useState<string[]>(
    initialSnapshot?.latestSuggestions || [],
  );
  const [completedModuleIndices, setCompletedModuleIndices] = useState<number[]>(
    () => initialSnapshot?.completedModuleIndices || [],
  );
  const [lessonDoubts, setLessonDoubts] = useState<Record<number, CodeLessonDoubtMessage[]>>(
    () => initialSnapshot?.lessonDoubts || {},
  );
  const [doubtQuestion, setDoubtQuestion] = useState<string>('');
  const [isAskingDoubt, setIsAskingDoubt] = useState<boolean>(false);
  const [doubtError, setDoubtError] = useState<string | null>(null);
  const [isLoadingNextModules, setIsLoadingNextModules] = useState<boolean>(false);
  const [builderPhase, setBuilderPhase] = useState<
    'idle' | 'enhancing' | 'planning' | 'building' | 'iterating'
  >('idle');
  const [builderError, setBuilderError] = useState<string | null>(null);
  const [iteratePrompt, setIteratePrompt] = useState<string>('');
  const [newFileName, setNewFileName] = useState<string>('');
  const [showNewFileInput, setShowNewFileInput] = useState<boolean>(false);
  const [copiedFullCode, setCopiedFullCode] = useState<boolean>(false);
  const [isZipping, setIsZipping] = useState<boolean>(false);
  const [activeVoiceTarget, setActiveVoiceTarget] = useState<'entry' | 'followup' | 'doubt'>('entry');
  const voiceTargetRef = useRef<'entry' | 'followup' | 'doubt'>('entry');
  const courseAbortRef = useRef<AbortController | null>(null);
  const roadmapTrackRef = useRef<HTMLDivElement | null>(null);
  const runnerSectionRef = useRef<HTMLElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const handleVoiceTranscript = useCallback((transcript: string) => {
    if (voiceTargetRef.current === 'followup') {
      setIteratePrompt(transcript);
    } else if (voiceTargetRef.current === 'doubt') {
      setDoubtQuestion(transcript);
    } else {
      setBuilderPrompt(transcript);
    }
  }, []);

  const {
    isListening: isVoiceListening,
    voiceError,
    clearVoiceError,
    startListening,
    stopListening,
  } = useVoiceInput(handleVoiceTranscript);

  const toggleVoiceFor = useCallback(
    (target: 'entry' | 'followup' | 'doubt') => {
      clearVoiceError();
      if (isVoiceListening && voiceTargetRef.current === target) {
        stopListening();
        return;
      }
      if (isVoiceListening) {
        stopListening();
      }
      voiceTargetRef.current = target;
      setActiveVoiceTarget(target);
      startListening();
    },
    [clearVoiceError, isVoiceListening, startListening, stopListening],
  );

  const selectedLanguage = useMemo(
    () => findLanguageOption(selectedLanguageId),
    [selectedLanguageId],
  );

  const groupedLanguages = useMemo(() => {
    const matched = filterCodingLanguages(langSearch).filter(
      (lang) => activeCategoryFilter === 'ALL' || lang.category === activeCategoryFilter,
    );
    return groupLanguagesByCategory(matched);
  }, [langSearch, activeCategoryFilter]);

  const activeLanguageLabel = useMemo(
    () => resolveActiveLanguageLabel(selectedLanguageId, customLanguage),
    [selectedLanguageId, customLanguage],
  );
  const isWebMode = useMemo(
    () => !customLanguage.trim() && Boolean(selectedLanguage.isWebRunner),
    [customLanguage, selectedLanguage.isWebRunner],
  );
  const isReactMode = useMemo(
    () => !customLanguage.trim() && Boolean(selectedLanguage.isReactRunner),
    [customLanguage, selectedLanguage.isReactRunner],
  );

  const activeWebSrcDoc = useMemo(() => {
    if (!isWebMode) return '';
    const src = webPreviewCode || runnerCode;
    return isReactMode ? buildReactPreviewSrcDoc(src) : src;
  }, [isWebMode, isReactMode, webPreviewCode, runnerCode]);

  const activeModule = courseModules[activeModuleIndex] || null;
  const activeModuleDoubts = lessonDoubts[activeModuleIndex] || [];
  const courseProgress = useMemo(
    () => computeCourseProgress(completedModuleIndices, courseModules.length),
    [completedModuleIndices, courseModules.length],
  );
  const nextBatchStage = useMemo(() => {
    const nextStep =
      courseModules.length > 0
        ? (courseModules[courseModules.length - 1].stepNumber ?? courseModules.length) + 1
        : 8;
    return { nextStep, ...getModuleStageInfo(nextStep) };
  }, [courseModules]);
  const activeFile = useMemo(
    () => projectFiles.find((f) => f.path === activeFilePath) || projectFiles[0] || null,
    [projectFiles, activeFilePath],
  );

  const hasBuiltProject = projectFiles.length > 0 || buildPlan !== null;

  // Auto-save snapshot to parent App.tsx so Sidebar "Saved Conversations" updates automatically
  const hasMountedRef = useRef(false);
  useEffect(() => {
    const snapshot: CodeSessionSnapshot = {
      activeSubTab,
      selectedLanguageId,
      customLanguage,
      selectedCourseLevel,
      courseLanguageLabel,
      courseModules,
      activeModuleIndex,
      completedModuleIndices,
      lessonDoubts,
      runnerCode,
      runnerStdin,
      lastRunResult,
      builderPrompt,
      activeTemplateId: null,
      buildPlan,
      projectFiles,
      activeFilePath: activeFile?.path || null,
      builderHistory,
      builderMessages,
      latestSuggestions,
    };
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (!hasCodeSnapshotContent(snapshot)) return;
    }
    if (!hasCodeSnapshotContent(snapshot)) return;
    const timer = window.setTimeout(() => {
      onSessionSnapshotChange(localSessionIdRef.current, snapshot);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    activeSubTab,
    selectedLanguageId,
    customLanguage,
    selectedCourseLevel,
    courseLanguageLabel,
    courseModules,
    activeModuleIndex,
    completedModuleIndices,
    lessonDoubts,
    runnerCode,
    runnerStdin,
    lastRunResult,
    builderPrompt,
    buildPlan,
    projectFiles,
    activeFile?.path,
    builderHistory,
    builderMessages,
    latestSuggestions,
    onSessionSnapshotChange,
  ]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [builderMessages.length, builderPhase]);

  useEffect(() => {
    return () => {
      courseAbortRef.current?.abort();
    };
  }, []);

  const handleGenerateCourse = useCallback(
    async (overrides?: { languageId?: string; customLanguage?: string; label?: string }) => {
      courseAbortRef.current?.abort();
      const controller = new AbortController();
      courseAbortRef.current = controller;

      const targetLangId = overrides?.languageId ?? selectedLanguageId;
      const targetCustom = (overrides?.customLanguage ?? customLanguage).trim();
      const targetLabel = overrides?.label ?? resolveActiveLanguageLabel(targetLangId, targetCustom);

      setIsGeneratingCourse(true);
      setCourseError(null);
      setCompletedModuleIndices([]);
      setLessonDoubts({});
      setDoubtQuestion('');
      setDoubtError(null);
      onTriggerAdRefresh();
      try {
        const res = await fetch('/api/code/course', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            languageId: targetLangId,
            customLanguage: targetCustom,
            targetLevel: selectedCourseLevel,
          }),
        });
        const json = (await res.json().catch(() => ({}))) as {
          languageLabel?: string;
          modules?: CodeCourseModule[];
          error?: string;
        };
        if (controller.signal.aborted) return;
        if (!res.ok || !Array.isArray(json.modules) || json.modules.length === 0) {
          setCourseError(json.error || 'Could not load the roadmap right now. Please try again.');
          return;
        }
        setCourseLanguageLabel(json.languageLabel || targetLabel);
        setCourseModules(json.modules);
        setActiveModuleIndex(0);
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        setCourseError('Network interruption while building your roadmap. Please retry.');
      } finally {
        if (courseAbortRef.current === controller) {
          setIsGeneratingCourse(false);
          courseAbortRef.current = null;
        }
      }
    },
    [selectedLanguageId, customLanguage, selectedCourseLevel, onTriggerAdRefresh],
  );

  // Automatically generate the A-to-Z roadmap when opening Languages & Courses with no modules yet
  const autoCourseTriggeredRef = useRef(false);
  useEffect(() => {
    if (autoCourseTriggeredRef.current) return;
    if (activeSubTab !== 'courses') return;
    if (courseModules.length > 0) return;
    autoCourseTriggeredRef.current = true;
    void handleGenerateCourse({
      languageId: selectedLanguageId,
      customLanguage,
      label: activeLanguageLabel,
    });
  }, [activeSubTab, courseModules.length, handleGenerateCourse, selectedLanguageId, customLanguage, activeLanguageLabel]);

  const handleSelectLanguage = (langId: string) => {
    const lang = findLanguageOption(langId);
    setSelectedLanguageId(lang.id);
    setCustomLanguage('');
    setCourseError(null);
    setRunnerCode(lang.defaultCode);
    setLastRunResult(null);
    if (lang.isWebRunner) {
      setWebPreviewCode(lang.defaultCode);
      setWebPreviewKey((k) => k + 1);
    }
    setCourseLanguageLabel(lang.label);
    void handleGenerateCourse({ languageId: lang.id, customLanguage: '', label: lang.label });
  };

  const handleUseCustomLanguage = () => {
    const trimmed = customLanguage.trim();
    if (!trimmed) return;
    setCourseError(null);
    setCourseLanguageLabel(trimmed);
    setLastRunResult(null);
    void handleGenerateCourse({
      languageId: selectedLanguageId,
      customLanguage: trimmed,
      label: trimmed,
    });
  };

  const handleLoadModuleCode = (mod: CodeCourseModule, scrollToRunner = false) => {
    setRunnerCode(mod.runnableCode);
    setLastRunResult(null);
    if (isWebMode) {
      setWebPreviewCode(mod.runnableCode);
      setWebPreviewKey((k) => k + 1);
    }
    setCompletedModuleIndices((prev) =>
      prev.includes(activeModuleIndex) ? prev : [...prev, activeModuleIndex],
    );
    if (scrollToRunner) {
      window.setTimeout(() => {
        runnerSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const handleLoadNextModules = async (advanceToFirstNew = false) => {
    if (isLoadingNextModules || isGeneratingCourse) return;
    const startStepNumber =
      courseModules.length > 0
        ? (courseModules[courseModules.length - 1].stepNumber ?? courseModules.length) + 1
        : 8;
    const previousTitles = courseModules.map((m) => m.title);
    const prevLength = courseModules.length;

    setIsLoadingNextModules(true);
    setCourseError(null);
    onTriggerAdRefresh();
    try {
      const res = await fetch('/api/code/course/next', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          languageId: selectedLanguageId,
          customLanguage: customLanguage.trim(),
          startStepNumber,
          count: 5,
          previousTitles,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        modules?: CodeCourseModule[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(json.modules) || json.modules.length === 0) {
        setCourseError(json.error || 'Could not load the next modules right now. Please retry.');
        return;
      }
      setCourseModules((prev) => [...prev, ...json.modules!]);
      if (advanceToFirstNew) {
        setActiveModuleIndex(prevLength);
        setDoubtQuestion('');
        setDoubtError(null);
      }
      window.setTimeout(() => {
        roadmapTrackRef.current?.scrollTo({
          left: roadmapTrackRef.current.scrollWidth,
          behavior: 'smooth',
        });
      }, 100);
    } catch {
      setCourseError('Network interruption while loading more modules. Please retry.');
    } finally {
      setIsLoadingNextModules(false);
    }
  };

  const handleAdvanceModule = () => {
    setCompletedModuleIndices((prev) =>
      prev.includes(activeModuleIndex) ? prev : [...prev, activeModuleIndex],
    );
    setDoubtQuestion('');
    setDoubtError(null);
    if (activeModuleIndex < courseModules.length - 1) {
      setActiveModuleIndex(activeModuleIndex + 1);
    } else {
      void handleLoadNextModules(true);
    }
  };

  const handleAskLessonDoubt = async () => {
    const cleanQ = doubtQuestion.trim();
    if (!cleanQ || !activeModule || isAskingDoubt) return;
    if (isVoiceListening && voiceTargetRef.current === 'doubt') {
      stopListening();
    }

    const targetIndex = activeModuleIndex;
    const priorForModule = lessonDoubts[targetIndex] || [];
    setDoubtError(null);
    setIsAskingDoubt(true);
    setDoubtQuestion('');

    try {
      const res = await fetch('/api/code/doubt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          languageLabel: activeLanguageLabel,
          moduleTitle: activeModule.title,
          moduleNumber: activeModule.stepNumber ?? targetIndex + 1,
          lessonMarkdown: activeModule.lessonMarkdown,
          runnableCode: activeModule.runnableCode,
          question: cleanQ,
          previousDoubts: priorForModule.slice(-4).map((d) => ({
            question: d.question,
            answer: d.answer,
          })),
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        answer?: string;
        error?: string;
      };
      if (!res.ok || !json.answer?.trim()) {
        setDoubtQuestion(cleanQ);
        setDoubtError(json.error || 'Could not answer your doubt right now. Please try again.');
        return;
      }

      const entry: CodeLessonDoubtMessage = {
        id: makeCodeId(),
        question: cleanQ,
        answer: json.answer.trim(),
        timestamp: Date.now(),
      };
      setLessonDoubts((prev) => ({
        ...prev,
        [targetIndex]: [...(prev[targetIndex] || []), entry],
      }));
    } catch {
      setDoubtQuestion(cleanQ);
      setDoubtError('Connection dropped while asking your doubt. Please retry.');
    } finally {
      setIsAskingDoubt(false);
    }
  };

  const handleRunCode = async () => {
    if (!runnerCode.trim()) return;
    setCourseError(null);
    onTriggerAdRefresh();

    if (isWebMode) {
      setWebPreviewCode(runnerCode);
      setWebPreviewKey((k) => k + 1);
      setLastRunResult({
        stdout: isReactMode
          ? 'Live React preview rendered in the sandboxed viewport.'
          : 'Live web preview updated in the sandboxed viewport.',
        stderr: '',
        exitCode: 0,
        durationMs: 4,
        engineLabel: isReactMode ? 'Vortex React Sandbox' : 'Vortex Live Web Sandbox',
        isSimulated: false,
      });
      return;
    }

    setIsRunningCode(true);
    try {
      const res = await fetch('/api/code/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          languageId: selectedLanguageId,
          customLanguage: customLanguage.trim(),
          code: runnerCode,
          stdin: runnerStdin,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as CodeRunResult & { error?: string };
      if (!res.ok) {
        setLastRunResult({
          stdout: '',
          stderr: json.error || 'Could not execute code right now.',
          exitCode: 1,
          durationMs: 0,
          engineLabel: `Vortex Code Sandbox (${activeLanguageLabel})`,
          isSimulated: true,
        });
        return;
      }
      setLastRunResult({
        stdout: String(json.stdout ?? ''),
        stderr: String(json.stderr ?? ''),
        exitCode: Number.isFinite(Number(json.exitCode)) ? Number(json.exitCode) : 0,
        durationMs: Number.isFinite(Number(json.durationMs)) ? Number(json.durationMs) : 0,
        engineLabel: json.engineLabel || `Vortex Code Runner (${activeLanguageLabel})`,
        isSimulated: Boolean(json.isSimulated),
      });
    } catch {
      setLastRunResult({
        stdout: '',
        stderr: 'Connection lost while running code. Please try again.',
        exitCode: 1,
        durationMs: 0,
        engineLabel: `Vortex Code Runner (${activeLanguageLabel})`,
        isSimulated: true,
      });
    } finally {
      setIsRunningCode(false);
    }
  };

  const handleEnhancePrompt = async () => {
    const rough = builderPrompt.trim();
    if (!rough || builderPhase !== 'idle') return;
    setBuilderError(null);
    setBuilderPhase('enhancing');
    onTriggerAdRefresh();
    try {
      const res = await fetch('/api/code/enhance-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: rough }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        enhancedPrompt?: string;
        error?: string;
      };
      if (!res.ok || !json.enhancedPrompt) {
        setBuilderError(json.error || 'Could not enhance prompt right now.');
        return;
      }
      setBuilderPrompt(json.enhancedPrompt);
    } catch {
      setBuilderError('Connection interrupted while enhancing prompt.');
    } finally {
      setBuilderPhase('idle');
    }
  };

  const runAutonomousBuild = async () => {
    const cleanPrompt = builderPrompt.trim();
    if (!cleanPrompt || builderPhase !== 'idle') {
      if (!cleanPrompt) {
        setBuilderError('Describe your app, website, game, or script first.');
      }
      return;
    }

    setBuilderError(null);
    setBuilderPhase('building');
    onTriggerAdRefresh();

    try {
      const wantsMultiFile = userRequestedMultipleFiles(cleanPrompt);
      const buildRes = await fetch('/api/code/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
        }),
      });
      const buildJson = (await buildRes.json().catch(() => ({}))) as {
        plan?: CodeBuildPlan;
        files?: CodeProjectFile[];
        summary?: string;
        assistantReply?: string;
        suggestions?: string[];
        error?: string;
      };

      if (!buildRes.ok || !Array.isArray(buildJson.files) || buildJson.files.length === 0) {
        setBuilderError(
          buildJson.error || 'Could not generate code right now. Please try again.',
        );
        return;
      }

      const normalizedFiles =
        !wantsMultiFile && buildJson.files.length > 1
          ? [unifyFilesToSingleCodeFile(buildJson.files, buildJson.plan?.entryFile)]
          : buildJson.files;
      const finalPlan = buildJson.plan || null;
      const now = Date.now();
      const friendlyReply =
        buildJson.assistantReply?.trim() ||
        buildJson.summary?.trim() ||
        `Here is your complete, ready-to-use code in ${normalizedFiles[0].path}. Copy it with one click or tweak it below!`;
      const smartSuggestions = normalizeBuilderSuggestions(
        buildJson.suggestions,
        `${cleanPrompt} ${finalPlan?.title || ''}`,
      );
      const changedPaths = normalizedFiles.map((f) => f.path);

      setBuildPlan(finalPlan);
      setProjectFiles(normalizedFiles);
      const preferredEntry =
        (finalPlan?.entryFile &&
          normalizedFiles.find((f) => f.path === finalPlan.entryFile)?.path) ||
        normalizedFiles.find((f) => f.path.toLowerCase() === 'index.html')?.path ||
        normalizedFiles[0].path;
      setActiveFilePath(preferredEntry);
      setLatestSuggestions(smartSuggestions);
      setBuilderMessages([
        {
          id: makeCodeId(),
          role: 'user',
          text: cleanPrompt,
          timestamp: now,
        },
        {
          id: makeCodeId(),
          role: 'assistant',
          text: friendlyReply,
          changedFiles: changedPaths,
          suggestions: smartSuggestions,
          timestamp: now + 1,
        },
      ]);

      setBuilderHistory((prev) => [
        {
          id: makeCodeId(),
          prompt: cleanPrompt,
          summary: friendlyReply,
          changedFiles: changedPaths,
          timestamp: now,
        },
        ...prev,
      ]);
    } catch {
      setBuilderError('Connection interrupted while building project. Please retry.');
    } finally {
      setBuilderPhase('idle');
    }
  };

  const handleIterateBuild = async (promptOverride?: string) => {
    const cleanPrompt = (promptOverride ?? iteratePrompt).trim();
    if (!cleanPrompt || projectFiles.length === 0 || builderPhase !== 'idle') return;

    setBuilderError(null);
    setBuilderPhase('iterating');
    if (!promptOverride) setIteratePrompt('');
    onTriggerAdRefresh();

    const userMsgId = makeCodeId();
    const userMsgTime = Date.now();
    setBuilderMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        text: cleanPrompt,
        timestamp: userMsgTime,
      },
    ]);

    try {
      const res = await fetch('/api/code/iterate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cleanPrompt,
          currentFiles: projectFiles,
          activeFilePath: activeFile?.path || null,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        files?: CodeProjectFile[];
        changedPaths?: string[];
        summary?: string;
        assistantReply?: string;
        suggestions?: string[];
        error?: string;
      };
      if (!res.ok || !Array.isArray(json.files) || json.files.length === 0) {
        setBuilderError(
          json.error || 'Could not apply this update right now. Try rephrasing your request.',
        );
        return;
      }

      setProjectFiles(json.files);
      const firstUpdated = (json.changedPaths || []).find((p) => !p.startsWith('deleted:'));
      if (firstUpdated && json.files.some((f) => f.path === firstUpdated)) {
        setActiveFilePath(firstUpdated);
      } else if (activeFilePath && !json.files.some((f) => f.path === activeFilePath)) {
        setActiveFilePath(json.files[0].path);
      }

      const friendlyReply =
        json.assistantReply?.trim() ||
        json.summary?.trim() ||
        `Done! I updated ${(json.changedPaths || []).length} file${(json.changedPaths || []).length === 1 ? '' : 's'} for you.`;
      const smartSuggestions = normalizeBuilderSuggestions(json.suggestions, cleanPrompt);
      setLatestSuggestions(smartSuggestions);
      setBuilderMessages((prev) => [
        ...prev,
        {
          id: makeCodeId(),
          role: 'assistant',
          text: friendlyReply,
          changedFiles: json.changedPaths || [],
          suggestions: smartSuggestions,
          timestamp: Date.now(),
        },
      ]);

      setBuilderHistory((prev) => [
        {
          id: makeCodeId(),
          prompt: cleanPrompt,
          summary: friendlyReply,
          changedFiles: json.changedPaths || [],
          timestamp: Date.now(),
        },
        ...prev,
      ]);
    } catch {
      setBuilderError('Connection interrupted while updating files. Please retry.');
    } finally {
      setBuilderPhase('idle');
    }
  };

  const handleUpdateActiveFileContent = (nextContent: string) => {
    if (!activeFile) return;
    setProjectFiles((prev) =>
      prev.map((f) => (f.path === activeFile.path ? { ...f, content: nextContent } : f)),
    );
  };

  const handleAddProjectFile = () => {
    const clean = sanitizeProjectFilePath(newFileName);
    if (!clean) {
      setBuilderError('Enter a valid relative filename (e.g., utils.js or src/helpers.ts).');
      return;
    }
    if (projectFiles.some((f) => f.path.toLowerCase() === clean.toLowerCase())) {
      setBuilderError(`File "${clean}" already exists.`);
      return;
    }
    setBuilderError(null);
    const created: CodeProjectFile = {
      path: clean,
      language: inferFileLanguage(clean),
      content: `// ${clean}\n`,
    };
    setProjectFiles((prev) => [...prev, created]);
    setActiveFilePath(clean);
    setNewFileName('');
    setShowNewFileInput(false);
  };

  const handleDeleteProjectFile = (targetPath: string) => {
    if (projectFiles.length <= 1) return;
    const next = projectFiles.filter((f) => f.path !== targetPath);
    setProjectFiles(next);
    if (activeFilePath === targetPath) {
      setActiveFilePath(next[0]?.path || null);
    }
  };

  const handleCopyFullCode = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedFullCode(true);
      window.setTimeout(() => setCopiedFullCode(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadActiveFile = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() || 'index.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleResetBuilder = () => {
    setBuildPlan(null);
    setProjectFiles([]);
    setActiveFilePath(null);
    setBuilderHistory([]);
    setBuilderMessages([]);
    setLatestSuggestions([]);
    setBuilderPrompt('');
    setIteratePrompt('');
    setBuilderError(null);
    setCopiedFullCode(false);
  };

  const handleDownloadZip = async () => {
    if (projectFiles.length === 0 || isZipping) return;
    setIsZipping(true);
    try {
      const zip = new JSZip();
      for (const file of projectFiles) {
        const clean = sanitizeProjectFilePath(file.path);
        if (!clean) continue;
        zip.file(clean, file.content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const safeSlug = (buildPlan?.title || 'vortex-project')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeSlug || 'vortex-project'}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch {
      setBuilderError('Could not package ZIP download right now.');
    } finally {
      setIsZipping(false);
    }
  };

  return (
    <div
      data-testid="vortex-code-hub"
      className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 py-5 pb-12"
    >
      {/* Top Section Header & Sub-Tabs */}
      <div className="vortex-glass-subtle flex flex-col gap-3 rounded-2xl border border-white/10 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/40 bg-[#2563EB]/20 text-sky-300 shadow-[0_0_18px_rgba(37,99,235,0.28)]">
            <Code2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate font-[var(--font-display)] text-lg font-semibold tracking-tight text-white">
              Vortex Code
            </h1>
            <p className="truncate text-xs text-neutral-400">
              Free global coding studio — {CODING_LANGUAGES.length} languages, live runner &amp; multi-file builder
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="tablist"
            aria-label="Vortex Code mode"
            className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#0F1016] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'courses'}
              data-testid="code-tab-courses"
              onClick={() => setActiveSubTab('courses')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                activeSubTab === 'courses'
                  ? 'border border-[#3B82F6]/70 bg-[#2563EB]/25 text-white shadow-[0_0_14px_rgba(37,99,235,0.3)]'
                  : 'border border-transparent text-neutral-400 hover:text-neutral-100'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Languages &amp; Courses</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSubTab === 'builder'}
              data-testid="code-tab-builder"
              onClick={() => setActiveSubTab('builder')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap ${
                activeSubTab === 'builder'
                  ? 'border border-[#3B82F6]/70 bg-[#2563EB]/25 text-white shadow-[0_0_14px_rgba(37,99,235,0.3)]'
                  : 'border border-transparent text-neutral-400 hover:text-neutral-100'
              }`}
            >
              <Hammer className="h-3.5 w-3.5" />
              <span>Code Builder</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="code-new-session-button"
            onClick={onStartNewCodeSession}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-[#161720] px-3 text-xs font-medium text-neutral-200 transition hover:border-sky-400/50 hover:text-white whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Session</span>
          </button>
        </div>
      </div>

      {/* SUB-TAB A: LANGUAGES & COURSES */}
      {activeSubTab === 'courses' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Column: Searchable Categorized World Language Directory */}
          <aside className="vortex-glass-subtle flex flex-col gap-3 rounded-2xl border border-white/10 p-4 lg:col-span-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-300">
                Languages ({CODING_LANGUAGES.length})
              </h2>
              {activeCategoryFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setActiveCategoryFilter('ALL')}
                  className="text-[11px] font-medium text-sky-300 hover:text-sky-200"
                >
                  Show All
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
              <input
                type="text"
                data-testid="code-language-search"
                value={langSearch}
                onChange={(e) => setLangSearch(e.target.value)}
                placeholder="Search any language..."
                className="w-full rounded-xl border border-white/10 bg-[#0D0E14] py-2 pl-8 pr-3 text-xs text-white placeholder:text-neutral-500 focus:border-sky-400/60 focus:outline-none"
              />
            </div>

            {/* Compact Category Filter Strip */}
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setActiveCategoryFilter('ALL')}
                className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition ${
                  activeCategoryFilter === 'ALL'
                    ? 'border-sky-400/60 bg-[#2563EB]/25 text-white'
                    : 'border-white/10 bg-transparent text-neutral-400 hover:text-white'
                }`}
              >
                All
              </button>
              {CODE_LANGUAGE_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategoryFilter(cat)}
                  className={`rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition ${
                    activeCategoryFilter === cat
                      ? 'border-sky-400/60 bg-[#2563EB]/25 text-white'
                      : 'border-white/10 bg-transparent text-neutral-400 hover:text-white'
                  }`}
                >
                  {SHORT_CATEGORY_LABEL[cat]}
                </button>
              ))}
            </div>

            <div className="vortex-scroll max-h-[300px] space-y-3 overflow-y-auto pr-1 lg:max-h-[470px]">
              {groupedLanguages.map((group) => (
                <div key={group.category} className="space-y-1">
                  <div className="sticky top-0 z-10 bg-[#101118]/95 py-1 text-[10px] font-semibold uppercase tracking-wider text-sky-300/80 backdrop-blur-sm">
                    {group.category}
                  </div>
                  {group.items.map((lang) => {
                    const isSelected = !customLanguage.trim() && lang.id === selectedLanguageId;
                    return (
                      <button
                        key={lang.id}
                        type="button"
                        data-testid={`code-lang-${lang.id}`}
                        onClick={() => handleSelectLanguage(lang.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition ${
                          isSelected
                            ? 'border-sky-400/65 bg-[#2563EB]/22 text-white shadow-[0_0_12px_rgba(37,99,235,0.2)]'
                            : 'border-transparent bg-transparent text-neutral-300 hover:border-white/10 hover:bg-white/[0.04] hover:text-white'
                        }`}
                      >
                        <span className="truncate text-xs font-medium">{lang.label}</span>
                        <span className="shrink-0 font-mono text-[10px] text-neutral-500">
                          .{lang.fileExt}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
              {groupedLanguages.length === 0 && (
                <p className="px-2 py-4 text-center text-xs text-neutral-500">
                  No preset match—enter any custom language below.
                </p>
              )}
            </div>

            <div className="border-t border-white/10 pt-3">
              <label
                htmlFor="custom-coding-lang"
                className="mb-1.5 block text-[11px] font-medium text-neutral-400"
              >
                Custom Language
              </label>
              <div className="flex gap-1.5">
                <input
                  id="custom-coding-lang"
                  data-testid="code-custom-language-input"
                  type="text"
                  value={customLanguage}
                  onChange={(e) => setCustomLanguage(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleUseCustomLanguage();
                  }}
                  placeholder="Any rare language (e.g., Mojo)"
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0D0E14] px-2.5 py-2 text-xs text-white placeholder:text-neutral-500 focus:border-sky-400/60 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleUseCustomLanguage}
                  disabled={!customLanguage.trim()}
                  className="shrink-0 rounded-xl border border-white/12 bg-[#1B1D28] px-2.5 text-xs font-semibold text-sky-200 transition hover:border-sky-400/60 disabled:opacity-40"
                >
                  Use
                </button>
              </div>
            </div>
          </aside>

          {/* Right Column: Structured Course + Free Online Live Compiler & Runner */}
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-9">
            {/* A-to-Z Structured Course Roadmap */}
            <section className="vortex-glass-subtle flex flex-col gap-4 rounded-2xl border border-white/10 p-4 sm:p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate font-[var(--font-display)] text-base font-semibold text-white">
                      {activeLanguageLabel} A-to-Z Roadmap
                    </h2>
                    {courseModules.length > 0 && (
                      <span
                        data-testid="code-progress-tracker"
                        className="shrink-0 rounded-md border border-sky-400/30 bg-[#2563EB]/16 px-2 py-0.5 text-[10.5px] font-semibold text-sky-200 tabular-nums"
                      >
                        Completed: {courseProgress.completedCount}{' '}
                        {courseProgress.completedCount === 1 ? 'Module' : 'Modules'} • Level:{' '}
                        {courseProgress.currentLevel}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-neutral-400">
                    Continuous step-by-step mastery — never stops at Module 7
                  </p>
                  {courseModules.length > 0 && (
                    <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/[0.08]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-400 transition-all duration-300"
                        style={{ width: `${Math.max(4, courseProgress.percent)}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    data-testid="code-generate-course-btn"
                    onClick={() => void handleGenerateCourse()}
                    disabled={isGeneratingCourse}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-xl border border-white/14 bg-[#141724] px-3.5 text-xs font-semibold text-sky-200 transition hover:border-sky-400/55 hover:bg-[#2563EB]/20 hover:text-white disabled:opacity-60 whitespace-nowrap"
                  >
                    {isGeneratingCourse ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Building Roadmap…</span>
                      </>
                    ) : (
                      <>
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{courseModules.length > 0 ? 'Refresh Roadmap' : 'Generate Roadmap'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {courseError && (
                <div className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2 text-xs text-rose-200">
                  {courseError}
                </div>
              )}

              {isGeneratingCourse && (
                <div className="flex items-center gap-3 rounded-xl border border-sky-400/20 bg-[#0F131F]/80 px-4 py-5 text-xs text-neutral-300">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400 shrink-0" />
                  <span>Crafting your step-by-step {activeLanguageLabel} A-to-Z roadmap…</span>
                </div>
              )}

              {!isGeneratingCourse && courseModules.length > 0 && (
                <>
                  {/* Visual Sequential A-to-Z Module Track */}
                  <div
                    ref={roadmapTrackRef}
                    data-testid="code-roadmap-track"
                    className="vortex-scroll flex gap-2 overflow-x-auto pb-1"
                  >
                    {courseModules.map((mod, idx) => {
                      const active = idx === activeModuleIndex;
                      const done = completedModuleIndices.includes(idx) && !active;
                      return (
                        <button
                          key={`${mod.title}-${mod.stepNumber ?? idx}`}
                          type="button"
                          data-testid={`code-course-stage-${idx}`}
                          onClick={() => {
                            setActiveModuleIndex(idx);
                            setDoubtQuestion('');
                            setDoubtError(null);
                          }}
                          className={`flex min-w-[146px] shrink-0 flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left transition ${
                            active
                              ? 'border-sky-400/75 bg-[#2563EB]/22 text-white shadow-[0_0_16px_rgba(37,99,235,0.26)]'
                              : done
                                ? 'border-emerald-400/35 bg-emerald-500/[0.08] text-emerald-100 hover:border-emerald-300/60'
                                : 'border-white/10 bg-[#111219] text-neutral-300 hover:border-white/25 hover:text-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                done
                                  ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200'
                                  : LEVEL_STYLES[mod.level] || LEVEL_STYLES.Beginner
                              }`}
                            >
                              {done && <CheckCircle2 className="h-2.5 w-2.5" />}
                              Module {mod.stepNumber ?? idx + 1}
                            </span>
                            <span className="text-[10px] text-neutral-400">{mod.level}</span>
                          </div>
                          <span className="line-clamp-1 text-xs font-medium">{mod.title}</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      data-testid="code-load-next-modules-btn"
                      onClick={() => void handleLoadNextModules(false)}
                      disabled={isLoadingNextModules}
                      className="flex min-w-[168px] shrink-0 flex-col items-start justify-center gap-1 rounded-xl border border-dashed border-sky-400/45 bg-sky-500/[0.06] px-3.5 py-2.5 text-left text-sky-200 transition hover:border-sky-300/75 hover:bg-sky-500/[0.12] hover:text-white disabled:opacity-60"
                    >
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                        {isLoadingNextModules ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Plus className="h-3.5 w-3.5" />
                        )}
                        {isLoadingNextModules ? 'Loading Next 5…' : 'Load Next 5 Modules →'}
                      </span>
                      <span className="line-clamp-1 text-[10px] text-sky-200/75">
                        {nextBatchStage.stageLabel}
                      </span>
                    </button>
                  </div>

                  {activeModule && (
                    <div
                      data-testid="code-active-lesson-card"
                      className="rounded-xl border border-white/10 bg-[#0D0E14]/90 p-4 sm:p-5 space-y-4"
                    >
                      <div className="flex flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md border border-sky-400/30 bg-[#2563EB]/15 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                            Module {activeModule.stepNumber ?? activeModuleIndex + 1}
                          </span>
                          <h3 className="text-base font-semibold text-white">{activeModule.title}</h3>
                        </div>
                        <p className="text-xs text-neutral-400">{activeModule.summary}</p>
                      </div>

                      {activeModule.keyConcepts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {activeModule.keyConcepts.map((concept) => (
                            <span
                              key={concept}
                              className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[11px] text-neutral-300"
                            >
                              {concept}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="prose prose-invert prose-sm max-w-none text-neutral-200">
                        <MarkdownRenderer content={activeModule.lessonMarkdown} />
                      </div>

                      {/* Inline Lesson Runnable Preview */}
                      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#090A0F]">
                        <div className="flex items-center justify-between border-b border-white/10 bg-[#12141C] px-3 py-1.5 text-[11px] text-neutral-400">
                          <span className="font-medium text-neutral-300">Quick Example</span>
                          <span className="font-mono text-[10px] text-sky-300/80">
                            {activeLanguageLabel}
                          </span>
                        </div>
                        <pre className="vortex-scroll max-h-[210px] overflow-auto p-3 font-mono text-xs leading-relaxed text-sky-100">
                          {activeModule.runnableCode}
                        </pre>
                      </div>

                      {/* Built-in Compact Ask a Doubt Bar Inside Every Lesson */}
                      <div
                        data-testid="code-lesson-doubt-section"
                        className="rounded-xl border border-white/10 bg-[#10121B]/90 p-3 space-y-2.5"
                      >
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleAskLessonDoubt();
                          }}
                          className="flex items-center gap-2"
                        >
                          <MessageSquare className="h-4 w-4 shrink-0 text-sky-300" />
                          <input
                            type="text"
                            data-testid="code-doubt-input"
                            value={doubtQuestion}
                            onChange={(e) => setDoubtQuestion(e.target.value)}
                            placeholder="Have a doubt in this module? Ask here..."
                            disabled={isAskingDoubt}
                            className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-neutral-500 focus:outline-none disabled:opacity-60"
                          />
                          <button
                            type="button"
                            data-testid="code-doubt-mic-btn"
                            onClick={() => toggleVoiceFor('doubt')}
                            title={
                              isVoiceListening && activeVoiceTarget === 'doubt'
                                ? 'Stop listening'
                                : 'Speak your doubt'
                            }
                            aria-label="Speak your doubt"
                            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
                              isVoiceListening && activeVoiceTarget === 'doubt'
                                ? 'border-rose-400/70 bg-rose-500/20 text-rose-200 animate-pulse'
                                : 'border-white/12 bg-[#161824] text-neutral-300 hover:border-sky-400/50 hover:text-white'
                            }`}
                          >
                            {isVoiceListening && activeVoiceTarget === 'doubt' ? (
                              <MicOff className="h-3.5 w-3.5" />
                            ) : (
                              <Mic className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="submit"
                            data-testid="code-doubt-submit-btn"
                            disabled={isAskingDoubt || !doubtQuestion.trim()}
                            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-sky-400/50 bg-[#2563EB] px-3 text-xs font-semibold text-white transition hover:bg-[#3B82F6] disabled:opacity-45"
                          >
                            {isAskingDoubt ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Send className="h-3.5 w-3.5" />
                            )}
                            <span>Ask</span>
                          </button>
                        </form>

                        {voiceError && activeVoiceTarget === 'doubt' && (
                          <p className="text-[11px] text-amber-300">{voiceError}</p>
                        )}
                        {doubtError && (
                          <p className="text-[11px] text-rose-300">{doubtError}</p>
                        )}

                        {activeModuleDoubts.length > 0 && (
                          <div
                            data-testid="code-doubt-answers"
                            className="vortex-scroll max-h-[240px] space-y-2.5 overflow-y-auto border-t border-white/10 pt-2.5 pr-1"
                          >
                            {activeModuleDoubts.map((item) => (
                              <div key={item.id} className="space-y-1.5 text-xs">
                                <p className="font-medium text-sky-200">You: {item.question}</p>
                                <div className="rounded-lg border border-sky-400/20 bg-sky-500/[0.06] px-3 py-2 text-neutral-100">
                                  <div className="prose prose-invert prose-xs max-w-none text-neutral-100">
                                    <MarkdownRenderer content={item.answer} />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-100">
                          <span className="font-semibold text-amber-300">Try It Yourself: </span>
                          {activeModule.challengePrompt}
                        </div>

                        {activeModule.commonPitfalls.length > 0 && (
                          <div
                            data-testid="code-common-pitfalls"
                            className="rounded-xl border border-rose-400/25 bg-rose-500/[0.06] px-3.5 py-2.5 text-xs text-rose-100"
                          >
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-300">
                              <AlertTriangle className="h-3 w-3" />
                              Watch Out:{' '}
                            </span>
                            <span className="text-rose-100/90">
                              {activeModule.commonPitfalls[0]}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Clear A-to-Z Sequential Module Navigation Footer */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3.5">
                        <button
                          type="button"
                          data-testid="code-prev-module-btn"
                          onClick={() => setActiveModuleIndex((i) => Math.max(0, i - 1))}
                          disabled={activeModuleIndex === 0}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/12 bg-[#141620] px-3.5 text-xs font-semibold text-neutral-200 transition hover:border-white/25 hover:text-white disabled:opacity-40 whitespace-nowrap"
                        >
                          <ArrowLeft className="h-3.5 w-3.5" />
                          <span>Previous Module</span>
                        </button>

                        <button
                          type="button"
                          data-testid="code-load-lesson-btn"
                          onClick={() => handleLoadModuleCode(activeModule, true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-600/20 px-4 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-600/35 hover:text-white whitespace-nowrap"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          <span>Test Code in Editor</span>
                        </button>

                        <button
                          type="button"
                          data-testid="code-next-module-btn"
                          onClick={handleAdvanceModule}
                          disabled={isLoadingNextModules}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-400/60 bg-[#2563EB] px-4 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.3)] transition hover:bg-[#3B82F6] disabled:opacity-60 whitespace-nowrap"
                        >
                          {isLoadingNextModules && activeModuleIndex === courseModules.length - 1 ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              <span>Loading Next Modules…</span>
                            </>
                          ) : (
                            <>
                              <span>Continue to Next Module</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>

            {/* Free Online Live Compiler & Runner */}
            <section
              id="vortex-live-runner"
              ref={runnerSectionRef}
              className="vortex-glass-subtle flex flex-col gap-3 rounded-2xl border border-white/10 p-4 sm:p-5 scroll-mt-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Terminal className="h-4 w-4 shrink-0 text-sky-300" />
                  <h2 className="truncate text-sm font-semibold text-white">
                    Live Runner — {activeLanguageLabel}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setRunnerCode(selectedLanguage.defaultCode);
                      setLastRunResult(null);
                      if (isWebMode) {
                        setWebPreviewCode(selectedLanguage.defaultCode);
                        setWebPreviewKey((k) => k + 1);
                      }
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#151720] px-2.5 text-xs font-medium text-neutral-300 transition hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    data-testid="code-run-button"
                    onClick={() => void handleRunCode()}
                    disabled={isRunningCode || !runnerCode.trim()}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-400/50 bg-emerald-600 px-3.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(16,185,129,0.28)] transition hover:bg-emerald-500 disabled:opacity-55 whitespace-nowrap"
                  >
                    {isRunningCode ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>Running…</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>Run Code</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
                <div className="flex min-w-0 flex-col gap-2.5 xl:col-span-7">
                  <CodeSyntaxEditor
                    value={runnerCode}
                    onChange={setRunnerCode}
                    language={customLanguage.trim() || selectedLanguage.id}
                    fileName={
                      customLanguage.trim() ? 'main.txt' : `main.${selectedLanguage.fileExt}`
                    }
                    heightClass="h-[320px]"
                    testId="code-runner-editor"
                  />
                  {!isWebMode && (
                    <div className="flex flex-col gap-1">
                      <label
                        htmlFor="runner-stdin"
                        className="text-[11px] font-medium text-neutral-400"
                      >
                        Optional stdin input
                      </label>
                      <textarea
                        id="runner-stdin"
                        rows={2}
                        value={runnerStdin}
                        onChange={(e) => setRunnerStdin(e.target.value)}
                        placeholder="Pass input lines to your program..."
                        className="vortex-scroll resize-none rounded-xl border border-white/10 bg-[#0A0B10] px-3 py-2 font-mono text-xs text-neutral-100 placeholder:text-neutral-600 focus:border-sky-400/60 focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0A0B10] xl:col-span-5">
                  <div className="flex items-center justify-between border-b border-white/10 bg-[#12131A] px-3 py-1.5">
                    <span className="truncate text-[11px] font-medium text-neutral-300">
                      {isWebMode
                        ? isReactMode
                          ? 'Live React Sandboxed Preview'
                          : 'Live Sandboxed Preview'
                        : 'Output Console'}
                    </span>
                    {lastRunResult && (
                      <span
                        className={`shrink-0 text-[10px] font-medium tabular-nums ${
                          lastRunResult.exitCode === 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        exit {lastRunResult.exitCode} · {lastRunResult.durationMs}ms
                      </span>
                    )}
                  </div>

                  {isWebMode ? (
                    <iframe
                      key={webPreviewKey}
                      data-testid="code-runner-iframe"
                      title="Vortex Live Web Sandbox"
                      sandbox="allow-scripts allow-downloads"
                      srcDoc={activeWebSrcDoc}
                      className="h-[320px] w-full flex-1 bg-white"
                    />
                  ) : (
                    <div
                      data-testid="code-runner-output"
                      className="vortex-scroll flex h-[320px] flex-1 flex-col overflow-auto p-3 font-mono text-xs leading-relaxed"
                    >
                      {!lastRunResult ? (
                        <p className="text-neutral-500">
                          Click <strong className="text-neutral-300">Run Code</strong> to execute{' '}
                          {activeLanguageLabel} and inspect stdout/stderr here.
                        </p>
                      ) : (
                        <>
                          <div className="mb-2 text-[10px] uppercase tracking-wider text-neutral-500">
                            {lastRunResult.engineLabel}
                          </div>
                          {lastRunResult.stdout && (
                            <pre className="whitespace-pre-wrap break-words text-emerald-200">
                              {lastRunResult.stdout}
                            </pre>
                          )}
                          {lastRunResult.stderr && (
                            <pre className="mt-2 whitespace-pre-wrap break-words text-rose-300">
                              {lastRunResult.stderr}
                            </pre>
                          )}
                          {!lastRunResult.stdout && !lastRunResult.stderr && (
                            <p className="text-neutral-400">(Program finished with no output.)</p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* SUB-TAB B: PURE CODE BUILDER (NO LIVE PREVIEW IFRAME) */
        <div className="flex flex-col gap-5">
          {!hasBuiltProject ? (
            /* Clean Welcome Interface with Voice Microphone */
            <section
              data-testid="code-builder-entry"
              className="mx-auto flex min-h-[460px] w-full max-w-3xl flex-col items-center justify-center gap-6 px-2 py-12 text-center"
            >
              <div className="space-y-3">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/40 bg-[#2563EB]/20 text-sky-300 shadow-[0_0_26px_rgba(37,99,235,0.3)]">
                  <Code2 className="h-6 w-6" />
                </div>
                <h2 className="font-[var(--font-display)] text-2xl font-semibold leading-snug tracking-tight text-white sm:text-3xl">
                  Describe what you want to build, and let Vortex Code Builder craft clean,
                  production-ready code for you.
                </h2>
              </div>

              <div className="vortex-glass w-full rounded-2xl border border-white/12 p-3.5 text-left shadow-[0_18px_50px_rgba(0,0,0,0.55)] focus-within:border-sky-400/55 transition-colors">
                <textarea
                  data-testid="code-builder-prompt-input"
                  rows={5}
                  value={builderPrompt}
                  onChange={(e) => setBuilderPrompt(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                      e.preventDefault();
                      void runAutonomousBuild();
                    }
                  }}
                  placeholder="Describe your app, website, game, or script in detail..."
                  className="vortex-scroll w-full resize-none bg-transparent px-1.5 py-1 text-sm leading-relaxed text-white placeholder:text-neutral-500 focus:outline-none sm:text-[15px]"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                  {/* Left: Voice Microphone Control (Auto-detects spoken language) */}
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="code-builder-mic-btn"
                      onClick={() => toggleVoiceFor('entry')}
                      aria-label={
                        isVoiceListening && activeVoiceTarget === 'entry'
                          ? 'Stop voice input'
                          : 'Speak what you want to build'
                      }
                      aria-pressed={isVoiceListening && activeVoiceTarget === 'entry'}
                      title={
                        isVoiceListening && activeVoiceTarget === 'entry'
                          ? 'Listening… click to stop'
                          : 'Voice input (auto-detects your language)'
                      }
                      className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all whitespace-nowrap ${
                        isVoiceListening && activeVoiceTarget === 'entry'
                          ? 'animate-pulse border-rose-400/70 bg-rose-500/25 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.45)]'
                          : 'border-white/12 bg-[#161822] text-neutral-200 hover:border-sky-400/55 hover:bg-[#2563EB]/16 hover:text-white'
                      }`}
                    >
                      {isVoiceListening && activeVoiceTarget === 'entry' ? (
                        <>
                          <MicOff className="h-4 w-4 text-rose-200" />
                          <span>Listening…</span>
                        </>
                      ) : (
                        <>
                          <Mic className="h-4 w-4 text-sky-300" />
                          <span className="hidden sm:inline">Voice</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Right: Enhance Prompt + Generate Code */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      data-testid="code-enhance-prompt-btn"
                      onClick={() => void handleEnhancePrompt()}
                      disabled={builderPhase !== 'idle' || !builderPrompt.trim()}
                      className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-[#2563EB]/16 px-4 text-xs font-semibold text-sky-200 transition hover:border-sky-300/70 hover:bg-[#2563EB]/28 hover:text-white disabled:opacity-45 whitespace-nowrap"
                    >
                      {builderPhase === 'enhancing' ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          <span>Enhancing…</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>Enhance Prompt</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="code-builder-submit-btn"
                      onClick={() => void runAutonomousBuild()}
                      disabled={builderPhase !== 'idle' || !builderPrompt.trim()}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-sky-400/60 bg-[#2563EB] px-5 text-sm font-semibold text-white shadow-[0_0_20px_rgba(37,99,235,0.36)] transition hover:bg-[#3B82F6] disabled:opacity-50 whitespace-nowrap"
                    >
                      {builderPhase === 'planning' || builderPhase === 'building' ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>{builderPhase === 'planning' ? 'Planning…' : 'Generating…'}</span>
                        </>
                      ) : (
                        <span>Generate Code</span>
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {(builderError || voiceError) && (
                <div className="w-full rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2 text-xs text-rose-200">
                  {builderError || voiceError}
                </div>
              )}
            </section>
          ) : (
            /* Simplified Single-Screen Code Builder — Friendly Line + Full Code Immediately + Suggestion Chips */
            <div className="mx-auto flex w-full max-w-5xl flex-col gap-3">
              {/* Top Slim Bar: Title + New Code (NO Chat | Files Toggle) */}
              <div
                data-testid="code-build-plan-card"
                className="vortex-glass-subtle flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 px-4 py-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Code2 className="h-4 w-4 shrink-0 text-sky-300" />
                  <h2 className="truncate font-[var(--font-display)] text-sm font-semibold text-white">
                    {buildPlan?.title || 'Code Builder'}
                  </h2>
                  {activeFile && (
                    <span className="hidden shrink-0 rounded-md border border-emerald-400/30 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-emerald-200 sm:inline-flex">
                      {projectFiles.length > 1
                        ? `${projectFiles.length} files`
                        : activeFile.path}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {projectFiles.length > 1 && (
                    <button
                      type="button"
                      data-testid="code-download-zip-btn"
                      onClick={() => void handleDownloadZip()}
                      disabled={isZipping}
                      className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-emerald-600/15 px-3 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-600/30 hover:text-white disabled:opacity-50 whitespace-nowrap"
                    >
                      {isZipping ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" />
                      )}
                      <span>Download ZIP</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleResetBuilder}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/12 bg-[#161A26] px-2.5 text-xs font-medium text-neutral-300 transition hover:text-white whitespace-nowrap"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>New Code</span>
                  </button>
                </div>
              </div>

              {(builderError || voiceError) && (
                <div className="rounded-xl border border-rose-400/35 bg-rose-950/40 px-3.5 py-2 text-xs text-rose-200">
                  {builderError || voiceError}
                </div>
              )}

              {/* Friendly 1–2 Line Coding Partner Message at the Top */}
              <div
                data-testid="code-builder-partner-message"
                className="flex items-start gap-2.5 rounded-2xl border border-sky-400/20 bg-[#101522]/90 px-4 py-3 text-xs leading-relaxed text-neutral-200 sm:text-[13px]"
              >
                {builderPhase === 'iterating' || builderPhase === 'building' ? (
                  <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-sky-400" />
                ) : (
                  <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                )}
                <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">
                  {builderPhase === 'iterating'
                    ? 'Updating your code while keeping everything else working…'
                    : builderMessages
                        .filter((m) => m.role === 'assistant')
                        .slice(-1)[0]?.text ||
                      'Here is your complete self-contained code—copy it with one click or customize it below!'}
                </p>
              </div>

              {/* ONE Large, Readable, Syntax-Highlighted Code Box Immediately On Screen */}
              <section
                data-testid="code-builder-files-panel"
                className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-white/12 bg-[#0A0B10] shadow-[0_18px_50px_rgba(0,0,0,0.5)]"
              >
                {projectFiles.length === 0 ? (
                  <div className="flex min-h-[380px] flex-col items-center justify-center gap-3 p-8 text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
                    <p className="text-sm font-medium text-neutral-200">
                      Crafting your complete single-file code…
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Optional minimal file pills ONLY when user explicitly asked for multiple files */}
                    {projectFiles.length > 1 && (
                      <div
                        data-testid="code-file-tree"
                        className="flex items-center gap-1.5 border-b border-white/10 bg-[#0D0E14] px-3 py-2"
                      >
                        <div className="vortex-scroll flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
                          {projectFiles.map((file) => {
                            const active = file.path === activeFile?.path;
                            return (
                              <div
                                key={file.path}
                                className={`group inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 transition ${
                                  active
                                    ? 'border-sky-400/65 bg-[#2563EB]/24 text-white'
                                    : 'border-white/10 bg-[#12141E] text-neutral-400 hover:text-white'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setActiveFilePath(file.path)}
                                  className="inline-flex items-center gap-1.5 font-mono text-[11.5px]"
                                >
                                  <FileCode2 className="h-3 w-3 text-sky-400/80" />
                                  <span>{file.path}</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteProjectFile(file.path)}
                                  aria-label={`Delete ${file.path}`}
                                  className="ml-0.5 text-neutral-500 opacity-0 transition hover:text-rose-300 group-hover:opacity-100"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowNewFileInput((v) => !v)}
                          aria-label="Add file"
                          title="Add new file"
                          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#151822] text-neutral-300 transition hover:border-sky-400/50 hover:text-white"
                        >
                          <FilePlus2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}

                    {showNewFileInput && projectFiles.length > 1 && (
                      <div className="flex gap-1.5 border-b border-white/10 bg-[#0D0E14] p-2">
                        <input
                          type="text"
                          value={newFileName}
                          onChange={(e) => setNewFileName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleAddProjectFile();
                            if (e.key === 'Escape') setShowNewFileInput(false);
                          }}
                          placeholder="New filename (e.g., utils.js)"
                          className="min-w-0 flex-1 rounded-lg border border-white/15 bg-[#090A0F] px-2.5 py-1 font-mono text-xs text-white focus:border-sky-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddProjectFile}
                          className="rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white"
                        >
                          Add
                        </button>
                      </div>
                    )}

                    {/* Prominent One-Click Copy Full Code + Download File Action Bar */}
                    {activeFile && (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#12141E] px-4 py-2.5">
                          <div className="flex min-w-0 items-center gap-2">
                            <FileCode2 className="h-4 w-4 shrink-0 text-sky-400" />
                            <span className="truncate font-mono text-xs font-semibold text-white">
                              {activeFile.path}
                            </span>
                            <span className="shrink-0 text-[11px] text-neutral-400 tabular-nums">
                              • {Math.max(1, activeFile.content.split('\n').length)} lines
                            </span>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              data-testid="code-copy-full-btn"
                              onClick={() => void handleCopyFullCode()}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sky-400/60 bg-[#2563EB] px-4 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.3)] transition hover:bg-[#3B82F6] whitespace-nowrap"
                            >
                              {copiedFullCode ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-200" />
                                  <span>Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Full Code</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              data-testid="code-download-file-btn"
                              onClick={handleDownloadActiveFile}
                              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-600/20 px-4 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-600/35 hover:text-white whitespace-nowrap"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Download File</span>
                            </button>
                          </div>
                        </div>

                        <div className="p-0">
                          <CodeSyntaxEditor
                            value={activeFile.content}
                            onChange={handleUpdateActiveFileContent}
                            language={activeFile.language}
                            fileName={activeFile.path}
                            heightClass="h-[500px] sm:h-[560px]"
                            testId="code-builder-editor"
                            hideHeader={true}
                          />
                        </div>
                      </>
                    )}
                  </>
                )}
              </section>

              {/* 2–3 Quick Follow-Up Suggestion Chips */}
              {latestSuggestions.length > 0 && builderPhase === 'idle' && (
                <div
                  data-testid="code-smart-suggestions"
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-sky-300/80">
                    <Sparkles className="h-3 w-3" />
                    <span>Quick tweaks:</span>
                  </span>
                  {latestSuggestions.slice(0, 3).map((suggestion, sIdx) => (
                    <button
                      key={`${suggestion}-${sIdx}`}
                      type="button"
                      data-testid={`code-suggestion-chip-${sIdx}`}
                      onClick={() => void handleIterateBuild(suggestion)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/25 bg-[#111728] px-3 py-1.5 text-left text-xs text-sky-100 transition hover:border-sky-400/60 hover:bg-[#2563EB]/22 hover:text-white"
                    >
                      <span>{suggestion}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-sky-300" />
                    </button>
                  ))}
                </div>
              )}

              {/* Compact Follow-Up Composer with Auto-Detect Voice Mic */}
              <form
                className="vortex-glass-subtle flex items-center gap-2 rounded-2xl border border-white/12 p-2.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleIterateBuild();
                }}
              >
                <button
                  type="button"
                  data-testid="code-iterate-mic-btn"
                  onClick={() => toggleVoiceFor('followup')}
                  aria-label={
                    isVoiceListening && activeVoiceTarget === 'followup'
                      ? 'Stop voice input'
                      : 'Speak follow-up instruction'
                  }
                  aria-pressed={isVoiceListening && activeVoiceTarget === 'followup'}
                  title="Voice input (auto-detects your language)"
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-all ${
                    isVoiceListening && activeVoiceTarget === 'followup'
                      ? 'animate-pulse border-rose-400/70 bg-rose-500/25 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.45)]'
                      : 'border-white/12 bg-[#161822] text-sky-300 hover:border-sky-400/55 hover:text-white'
                  }`}
                >
                  {isVoiceListening && activeVoiceTarget === 'followup' ? (
                    <MicOff className="h-4 w-4" />
                  ) : (
                    <Mic className="h-4 w-4" />
                  )}
                </button>

                <input
                  type="text"
                  data-testid="code-iterate-input"
                  value={iteratePrompt}
                  onChange={(e) => setIteratePrompt(e.target.value)}
                  placeholder="Ask to tweak, add a feature, or change colors..."
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-[#0B0D14] px-3.5 py-2.5 text-xs text-white placeholder:text-neutral-500 focus:border-sky-400/65 focus:outline-none sm:text-[13px]"
                />

                <button
                  type="submit"
                  data-testid="code-iterate-submit-btn"
                  disabled={
                    builderPhase !== 'idle' || !iteratePrompt.trim() || projectFiles.length === 0
                  }
                  aria-label="Update code"
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-sky-400/55 bg-[#2563EB] px-4 text-xs font-semibold text-white transition hover:bg-[#3B82F6] disabled:opacity-45"
                >
                  {builderPhase === 'iterating' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Update</span>
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
