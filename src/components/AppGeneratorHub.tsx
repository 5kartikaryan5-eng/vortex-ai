import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  History,
  Loader2,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  Pencil,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Tablet,
  Terminal,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AppBuilderMessage,
  AppBuilderSessionSnapshot,
  AppViewportMode,
  StudioConsoleEntry,
  StudioFileMap,
  StudioProjectCategory,
  StudioProjectRecord,
  StudioViewMode,
  StudioVersionSnapshot,
} from '../types/appBuilder';
import {
  STUDIO_PROJECTS_STORAGE_KEY,
  buildFallbackAppHtml,
  buildWhatsAppShareUrl,
  bundleStudioFilesToHtml,
  classifyStudioCategory,
  createStudioId,
  createStudioProjectRecord,
  createStudioVersionSnapshot,
  duplicateStudioProjectRecord,
  formatRelativeTime,
  injectIframeErrorReporter,
  loadStudioProjectsFromStorage,
  normalizeStudioCategory,
  normalizeStudioFiles,
  resolvePublicVortexOrigin,
  saveStudioProjectsToStorage,
  sortStudioFileNames,
  splitHtmlIntoStudioFiles,
} from '../utils/appGenerator';
import { playUiSound } from '../utils/uiSounds';
import { StudioCodeEditor } from './StudioCodeEditor';
import {
  STUDIO_STARTER_TEMPLATES,
  StudioProjectsGallery,
  type StudioStarterIdea,
} from './StudioProjectsGallery';

const PUBLISHED_CACHE_STORAGE_KEY = 'vx_published_apps_cache_v1';

const BUILD_STEPS = [
  '1. Architecting UI Layout & Component State…',
  '2. Writing Modular HTML, CSS & Interactive Engine…',
  '3. Bundling Sandbox & Verifying Zero Errors…',
] as const;

const ITERATE_STEPS = [
  '1. Reading Existing Project Files…',
  '2. Applying Surgical File Updates…',
  '3. Bundling Sandbox & Verifying Zero Errors…',
] as const;

const AUTOFIX_STEPS = [
  '1. Inspecting Console Error Stack…',
  '2. Repairing Root Cause in Files…',
  '3. Bundling Sandbox & Verifying Zero Errors…',
] as const;

interface BrowserSpeechRecognitionAlternative {
  transcript?: string;
}
interface BrowserSpeechRecognitionResult {
  0?: BrowserSpeechRecognitionAlternative;
  isFinal?: boolean;
}
interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}
interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

interface AppGeneratorHubProps {
  sessionId?: string | null;
  initialSnapshot?: AppBuilderSessionSnapshot | null;
  onSessionSnapshotChange: (sessionId: string, snapshot: AppBuilderSessionSnapshot) => void;
  onStartNewAppSession: () => void;
  onTriggerAdRefresh?: () => void;
}

function toDownloadBaseName(title: string): string {
  return (
    (title || 'vortex-app')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'vortex-app'
  );
}

function savePublishedToLocalCache(record: {
  id: string;
  title: string;
  html: string;
  createdAt: number;
}): void {
  try {
    const raw = window.localStorage.getItem(PUBLISHED_CACHE_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, typeof record>) : {};
    const next = { ...(parsed || {}), [record.id]: record };
    window.localStorage.setItem(PUBLISHED_CACHE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export const AppGeneratorHub: React.FC<AppGeneratorHubProps> = ({
  sessionId,
  initialSnapshot,
  onSessionSnapshotChange,
  onStartNewAppSession,
  onTriggerAdRefresh,
}) => {
  // Load unlimited projects from localStorage (`vortex_studio_projects`)
  const [projects, setProjects] = useState<StudioProjectRecord[]>(() => {
    const stored = loadStudioProjectsFromStorage();
    if (
      initialSnapshot &&
      (Object.keys(initialSnapshot.files || {}).length > 0 || initialSnapshot.html?.trim())
    ) {
      const targetId = initialSnapshot.activeProjectId || sessionId || createStudioId('proj');
      const exists = stored.some((p) => p.id === targetId);
      if (!exists) {
        const migratedFiles =
          initialSnapshot.files && Object.keys(initialSnapshot.files).length > 0
            ? normalizeStudioFiles(initialSnapshot.files)
            : splitHtmlIntoStudioFiles(initialSnapshot.html, initialSnapshot.title || 'App Studio Project');
        const migrated = createStudioProjectRecord({
          title: initialSnapshot.title || 'App Studio Project',
          summary: 'Imported workspace project',
          files: migratedFiles,
        });
        migrated.id = targetId;
        migrated.messages = initialSnapshot.messages || [];
        migrated.suggestions = initialSnapshot.suggestions || [];
        migrated.viewportMode = initialSnapshot.viewportMode || 'desktop';
        migrated.viewMode = initialSnapshot.activePaneMode || 'preview';
        migrated.publishedId = initialSnapshot.lastPublishedId || null;
        migrated.publishedUrl = initialSnapshot.lastPublishedUrl || null;
        const merged = [migrated, ...stored];
        saveStudioProjectsToStorage(merged);
        return merged;
      }
    }
    return stored;
  });

  // Always land on "My Projects" gallery home view when opening Apps
  const [screen, setScreen] = useState<'gallery' | 'studio'>('gallery');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);

  // Composer & build states
  const [promptInput, setPromptInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEnhancing, setIsEnhancing] = useState(false);
  const [isFixing, setIsFixing] = useState(false);
  const [buildAction, setBuildAction] = useState<'generate' | 'iterate' | 'autofix'>('generate');
  const [buildStepIndex, setBuildStepIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Title inline editing
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');

  // Preview, console, dropdowns & modals
  const [bundledPreviewHtml, setBundledPreviewHtml] = useState('');
  const [previewRefreshKey, setPreviewRefreshKey] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleEntries, setConsoleEntries] = useState<StudioConsoleEntry[]>([]);
  const [latestRuntimeError, setLatestRuntimeError] = useState<{
    message: string;
    line: number;
  } | null>(null);
  const [versionMenuOpen, setVersionMenuOpen] = useState(false);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);

  // Publish modal
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [publishSavedLocallyOnly, setPublishSavedLocallyOnly] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const previewShellRef = useRef<HTMLDivElement | null>(null);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const promptInputRef = useRef<HTMLTextAreaElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const versionMenuRef = useRef<HTMLDivElement | null>(null);
  const downloadMenuRef = useRef<HTMLDivElement | null>(null);
  const previewChannelRef = useRef<string>(`vortex-studio-${createStudioId('ch')}`);
  const editDebounceRef = useRef<number | null>(null);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || null,
    [projects, activeProjectId],
  );

  // Persist unlimited projects list to localStorage under `vortex_studio_projects`
  useEffect(() => {
    saveStudioProjectsToStorage(projects);
  }, [projects]);

  // Also sync active project summary cleanly with parent sidebar session store
  useEffect(() => {
    if (!activeProject) return;
    const html = bundleStudioFilesToHtml(activeProject.files, activeProject.title);
    if (!html && activeProject.messages.length === 0) return;
    onSessionSnapshotChange(sessionId || activeProject.id, {
      title: activeProject.title,
      html,
      files: activeProject.files,
      activeProjectId: activeProject.id,
      messages: activeProject.messages,
      suggestions: activeProject.suggestions,
      viewportMode: activeProject.viewportMode,
      activePaneMode: activeProject.viewMode,
      lastPublishedId: activeProject.publishedId || null,
      lastPublishedUrl: activeProject.publishedUrl || null,
    });
  }, [activeProject, onSessionSnapshotChange, sessionId]);

  // Keep bundled preview HTML fresh when switching active project
  useEffect(() => {
    if (!activeProject) {
      setBundledPreviewHtml('');
      return;
    }
    const nextHtml = bundleStudioFilesToHtml(activeProject.files, activeProject.title);
    setBundledPreviewHtml(nextHtml);
  }, [activeProject?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll builder chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [activeProject?.messages.length, isGenerating, isFixing, latestRuntimeError]);

  // Cycle step-by-step build status while busy
  const isBusy = isGenerating || isFixing;
  useEffect(() => {
    if (!isBusy) {
      setBuildStepIndex(0);
      return;
    }
    setBuildStepIndex(0);
    const t1 = window.setTimeout(() => setBuildStepIndex(1), 1600);
    const t2 = window.setTimeout(() => setBuildStepIndex(2), 4500);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isBusy, buildAction]);

  // Close dropdowns on outside click
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (versionMenuRef.current && !versionMenuRef.current.contains(e.target as Node)) {
        setVersionMenuOpen(false);
      }
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target as Node)) {
        setDownloadMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  // Listen to live console & runtime error messages from preview iframe
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        channel?: string;
        level?: string;
        message?: string;
        line?: number;
      } | null;
      if (!payload || payload.channel !== previewChannelRef.current) return;

      if (payload.type === 'vortex-app-console' && typeof payload.message === 'string') {
        const level: StudioConsoleEntry['level'] =
          payload.level === 'error' || payload.level === 'warn' || payload.level === 'info'
            ? payload.level
            : 'log';
        setConsoleEntries((prev) => [
          ...prev.slice(-99),
          {
            id: createStudioId('log'),
            level,
            message: payload.message!.slice(0, 500),
            line: Number(payload.line || 0) || undefined,
            timestamp: Date.now(),
          },
        ]);
        if (level === 'error') {
          setLatestRuntimeError({
            message: payload.message.slice(0, 500),
            line: Number(payload.line || 0),
          });
        }
      } else if (
        (payload.type === 'VORTEX_RUNTIME_ERROR' || payload.type === 'vortex-app-runtime-error') &&
        typeof payload.message === 'string' &&
        payload.message.trim()
      ) {
        setLatestRuntimeError({
          message: payload.message.trim().slice(0, 500),
          line: Number(payload.line || 0),
        });
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  // Fullscreen sync
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  // Cleanup active timers / mic / requests
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (editDebounceRef.current) window.clearTimeout(editDebounceRef.current);
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  // Show temporary notice toast
  const flashNotice = useCallback((text: string) => {
    setStatusNotice(text);
    window.setTimeout(() => {
      setStatusNotice((cur) => (cur === text ? null : cur));
    }, 2400);
  }, []);

  const updateProjectById = useCallback(
    (projectId: string, updater: (prev: StudioProjectRecord) => StudioProjectRecord) => {
      setProjects((prev) =>
        prev
          .map((p) => (p.id === projectId ? updater(p) : p))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
      );
    },
    [],
  );

  // Stop voice dictation
  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // Ignore
    }
    recognitionRef.current = null;
    setIsListening(false);
  }, []);

  // Voice mic (100% auto-detect spoken language — zero manual language pickers)
  const handleToggleVoice = useCallback(() => {
    if (isListening) {
      stopListening();
      return;
    }
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => BrowserSpeechRecognition })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => BrowserSpeechRecognition })
        .webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMessage('Voice typing is not supported in this browser.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = '';
      const baseText = promptInput.trim();
      rec.onresult = (ev) => {
        let transcript = '';
        for (let i = 0; i < ev.results.length; i++) {
          const piece = ev.results[i]?.[0]?.transcript;
          if (piece) transcript += piece;
        }
        setPromptInput(baseText ? `${baseText} ${transcript.trim()}` : transcript.trim());
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => {
        recognitionRef.current = null;
        setIsListening(false);
      };
      recognitionRef.current = rec;
      setErrorMessage(null);
      setIsListening(true);
      rec.start();
    } catch {
      setIsListening(false);
      setErrorMessage('Could not start microphone access.');
    }
  }, [isListening, promptInput, stopListening]);

  // Gallery actions
  const handleCreateBlankProject = useCallback(() => {
    const fresh = createStudioProjectRecord({
      title: 'Untitled App',
      summary: 'Describe your idea to generate a modular interactive app.',
    });
    setProjects((prev) => [fresh, ...prev]);
    setActiveProjectId(fresh.id);
    setTitleDraft(fresh.title);
    setEditingTitle(false);
    setPromptInput('');
    setConsoleEntries([]);
    setLatestRuntimeError(null);
    setErrorMessage(null);
    setBundledPreviewHtml('');
    setScreen('studio');
    window.setTimeout(() => promptInputRef.current?.focus(), 60);
  }, []);

  const handleCreateFromStarter = useCallback((starter: StudioStarterIdea) => {
    const fresh = createStudioProjectRecord({
      title: starter.label,
      summary: starter.summary,
      category: starter.category,
    });
    setProjects((prev) => [fresh, ...prev]);
    setActiveProjectId(fresh.id);
    setTitleDraft(fresh.title);
    setEditingTitle(false);
    setPromptInput(starter.prompt);
    setConsoleEntries([]);
    setLatestRuntimeError(null);
    setErrorMessage(null);
    setBundledPreviewHtml('');
    setScreen('studio');
    window.setTimeout(() => promptInputRef.current?.focus(), 60);
  }, []);

  const handleOpenProject = useCallback(
    (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      setActiveProjectId(target.id);
      setTitleDraft(target.title);
      setEditingTitle(false);
      setConsoleEntries([]);
      setLatestRuntimeError(null);
      setErrorMessage(null);
      setBundledPreviewHtml(bundleStudioFilesToHtml(target.files, target.title));
      setPreviewRefreshKey((k) => k + 1);
      setScreen('studio');
    },
    [projects],
  );

  const handleDuplicateProject = useCallback(
    (projectId: string) => {
      const source = projects.find((p) => p.id === projectId);
      if (!source) return;
      const copy = duplicateStudioProjectRecord(source);
      setProjects((prev) => [copy, ...prev]);
      flashNotice(`Duplicated "${source.title}"`);
    },
    [flashNotice, projects],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
        setScreen('gallery');
      }
      flashNotice('Project deleted');
    },
    [activeProjectId, flashNotice],
  );

  const handleBackToGallery = useCallback(() => {
    abortRef.current?.abort();
    stopListening();
    setEditingTitle(false);
    setVersionMenuOpen(false);
    setDownloadMenuOpen(false);
    setScreen('gallery');
  }, [stopListening]);

  // Inline editable project title commit
  const handleCommitTitle = useCallback(() => {
    setEditingTitle(false);
    if (!activeProject) return;
    const clean = titleDraft.trim().slice(0, 68);
    if (!clean || clean === activeProject.title) {
      setTitleDraft(activeProject.title);
      return;
    }
    updateProjectById(activeProject.id, (p) => ({
      ...p,
      title: clean,
      updatedAt: Date.now(),
    }));
  }, [activeProject, titleDraft, updateProjectById]);

  // Push active project files into preview iframe
  const runPreviewFromFiles = useCallback((files: StudioFileMap, title: string, forceReload = true) => {
    const html = bundleStudioFilesToHtml(files, title);
    setBundledPreviewHtml(html);
    setConsoleEntries([]);
    setLatestRuntimeError(null);
    if (forceReload) setPreviewRefreshKey((k) => k + 1);
  }, []);

  // File editor mutations
  const handleChangeFileContent = useCallback(
    (fileName: string, content: string) => {
      if (!activeProject) return;
      const nextFiles: StudioFileMap = { ...activeProject.files, [fileName]: content };
      updateProjectById(activeProject.id, (p) => ({
        ...p,
        files: nextFiles,
        updatedAt: Date.now(),
      }));
      // Live refresh with gentle debounce when in Split view
      if (activeProject.viewMode === 'split') {
        if (editDebounceRef.current) window.clearTimeout(editDebounceRef.current);
        editDebounceRef.current = window.setTimeout(() => {
          setBundledPreviewHtml(bundleStudioFilesToHtml(nextFiles, activeProject.title));
          setPreviewRefreshKey((k) => k + 1);
        }, 420);
      }
    },
    [activeProject, updateProjectById],
  );

  const handleSelectFile = useCallback(
    (fileName: string) => {
      if (!activeProject) return;
      updateProjectById(activeProject.id, (p) => ({ ...p, activeFile: fileName }));
    },
    [activeProject, updateProjectById],
  );

  const handleAddFile = useCallback(
    (fileName: string) => {
      if (!activeProject) return;
      const starterContent = fileName.endsWith('.css')
        ? `/* ${fileName} */\n`
        : fileName.endsWith('.js')
          ? `// ${fileName}\n`
          : fileName.endsWith('.json')
            ? `{\n  "items": []\n}\n`
            : `<!-- ${fileName} -->\n`;
      updateProjectById(activeProject.id, (p) => ({
        ...p,
        files: { ...p.files, [fileName]: starterContent },
        activeFile: fileName,
        updatedAt: Date.now(),
      }));
    },
    [activeProject, updateProjectById],
  );

  const handleDeleteFile = useCallback(
    (fileName: string) => {
      if (!activeProject || fileName.toLowerCase() === 'index.html') return;
      const nextFiles = { ...activeProject.files };
      delete nextFiles[fileName];
      const nextNames = sortStudioFileNames(Object.keys(nextFiles));
      updateProjectById(activeProject.id, (p) => ({
        ...p,
        files: nextFiles,
        activeFile: p.activeFile === fileName ? nextNames[0] || 'index.html' : p.activeFile,
        updatedAt: Date.now(),
      }));
      runPreviewFromFiles(nextFiles, activeProject.title);
    },
    [activeProject, runPreviewFromFiles, updateProjectById],
  );

  // Switch between Preview | Code | Split (auto-rebuilds preview when entering Preview/Split!)
  const handleChangeViewMode = useCallback(
    (mode: StudioViewMode) => {
      if (!activeProject) return;
      if (activeProject.viewMode === 'code' && (mode === 'preview' || mode === 'split')) {
        const bundled = bundleStudioFilesToHtml(activeProject.files, activeProject.title);
        if (bundled !== bundledPreviewHtml) {
          setBundledPreviewHtml(bundled);
          setPreviewRefreshKey((k) => k + 1);
          setConsoleEntries([]);
          setLatestRuntimeError(null);
        }
      }
      updateProjectById(activeProject.id, (p) => ({ ...p, viewMode: mode }));
    },
    [activeProject, bundledPreviewHtml, updateProjectById],
  );

  const handleChangeViewportMode = useCallback(
    (mode: AppViewportMode) => {
      if (!activeProject) return;
      updateProjectById(activeProject.id, (p) => ({ ...p, viewportMode: mode }));
    },
    [activeProject, updateProjectById],
  );

  // Restore earlier version snapshot (1-click Undo / Restore)
  const handleRestoreVersion = useCallback(
    (version: StudioVersionSnapshot) => {
      if (!activeProject) return;
      const restoredFiles = normalizeStudioFiles(version.files);
      const nextVersions = createStudioVersionSnapshot(
        activeProject.versions,
        restoredFiles,
        `Restored v${version.versionNumber}`,
        `Restored from ${version.label}`,
      );
      const restoreMsg: AppBuilderMessage = {
        id: createStudioId('msg'),
        role: 'assistant',
        text: `Restored v${version.versionNumber} (${version.label}) and saved it as v${nextVersions[0].versionNumber}.`,
        timestamp: Date.now(),
      };
      updateProjectById(activeProject.id, (p) => ({
        ...p,
        files: restoredFiles,
        versions: nextVersions,
        activeFile: restoredFiles[p.activeFile] !== undefined ? p.activeFile : 'index.html',
        messages: [...p.messages, restoreMsg],
        updatedAt: Date.now(),
      }));
      runPreviewFromFiles(restoredFiles, activeProject.title);
      setVersionMenuOpen(false);
      flashNotice(`Restored v${version.versionNumber}`);
    },
    [activeProject, flashNotice, runPreviewFromFiles, updateProjectById],
  );

  // Cancel in-flight generation
  const handleCancelBuild = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsGenerating(false);
    setIsFixing(false);
  }, []);

  // Enhance Prompt
  const handleEnhancePrompt = useCallback(async () => {
    const clean = promptInput.trim();
    if (!clean || isEnhancing || isBusy) return;
    setIsEnhancing(true);
    setErrorMessage(null);
    try {
      const res = await fetch('/api/enhance-app-prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: clean }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        enhancedPrompt?: string;
        error?: string;
      };
      if (!res.ok || !data.enhancedPrompt?.trim()) {
        throw new Error(data.error || 'Could not enhance prompt right now.');
      }
      setPromptInput(data.enhancedPrompt.trim());
      playUiSound('success');
      promptInputRef.current?.focus();
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not enhance prompt right now.',
      );
    } finally {
      setIsEnhancing(false);
    }
  }, [isBusy, isEnhancing, promptInput]);

  // Generate or Iteratively Update Multi-File App via POST /api/generate-app
  const handleSubmitPrompt = useCallback(
    async (overridePrompt?: string) => {
      if (!activeProject) return;
      const cleanPrompt = (overridePrompt ?? promptInput).trim();
      if (!cleanPrompt || isBusy) return;

      stopListening();
      setErrorMessage(null);
      setLatestRuntimeError(null);
      setConsoleEntries([]);

      const hasFiles = Object.keys(activeProject.files).length > 0;
      const mode: 'generate' | 'iterate' = hasFiles ? 'iterate' : 'generate';
      setBuildAction(mode);
      setIsGenerating(true);
      if (!overridePrompt) setPromptInput('');

      const userMessage: AppBuilderMessage = {
        id: createStudioId('msg'),
        role: 'user',
        text: cleanPrompt,
        timestamp: Date.now(),
      };
      const priorMessages = [...activeProject.messages, userMessage];

      updateProjectById(activeProject.id, (p) => ({
        ...p,
        messages: priorMessages,
        updatedAt: Date.now(),
      }));

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch('/api/generate-app', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode,
            prompt: cleanPrompt,
            title: activeProject.title,
            files: mode === 'iterate' ? activeProject.files : undefined,
            history: priorMessages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          }),
          signal: controller.signal,
        });

        const data = (await res.json().catch(() => ({}))) as {
          title?: string;
          summary?: string;
          category?: StudioProjectCategory;
          assistantReply?: string;
          highlights?: string[];
          files?: StudioFileMap;
          html?: string;
          suggestions?: string[];
          error?: string;
        };

        if (!res.ok || (!data.files && !data.html)) {
          throw new Error(data.error || 'Could not build your app right now. Please retry.');
        }

        const nextTitle =
          mode === 'generate' || activeProject.title === 'Untitled App'
            ? (data.title || activeProject.title || cleanPrompt.slice(0, 48)).trim()
            : activeProject.title;
        const nextFiles =
          data.files && Object.keys(data.files).length > 0
            ? normalizeStudioFiles(data.files)
            : splitHtmlIntoStudioFiles(data.html || '', nextTitle);
        const nextBundledHtml = bundleStudioFilesToHtml(nextFiles, nextTitle);
        const nextSummary =
          data.summary?.trim() ||
          data.assistantReply?.trim() ||
          activeProject.summary;
        const nextSuggestions =
          Array.isArray(data.suggestions) && data.suggestions.length > 0
            ? data.suggestions.slice(0, 3)
            : ['Add dark/light theme toggle', 'Add export button', 'Polish animations'];
        const assistantMessage: AppBuilderMessage = {
          id: createStudioId('msg'),
          role: 'assistant',
          text:
            data.assistantReply ||
            (mode === 'iterate'
              ? `Updated "${nextTitle}"! Check the live preview.`
              : `Built "${nextTitle}"! Explore Preview, Code, or Split view.`),
          highlights: Array.isArray(data.highlights) ? data.highlights.slice(0, 3) : [],
          timestamp: Date.now(),
        };
        const fileNames = sortStudioFileNames(Object.keys(nextFiles));
        const nextVersions = createStudioVersionSnapshot(
          activeProject.versions,
          nextFiles,
          mode === 'generate' ? 'Initial build' : cleanPrompt.slice(0, 36),
          nextSummary,
        );

        const nextCategory = normalizeStudioCategory(
          data.category,
          `${nextTitle} ${nextSummary} ${cleanPrompt}`,
        );
        updateProjectById(activeProject.id, (p) => ({
          ...p,
          title: nextTitle,
          summary: nextSummary,
          category: nextCategory,
          files: nextFiles,
          activeFile:
            nextFiles[p.activeFile] !== undefined ? p.activeFile : fileNames[0] || 'index.html',
          versions: nextVersions,
          messages: [...p.messages, assistantMessage],
          suggestions: nextSuggestions,
          updatedAt: Date.now(),
        }));
        setTitleDraft(nextTitle);
        setBundledPreviewHtml(nextBundledHtml);
        setPreviewRefreshKey((k) => k + 1);
        playUiSound('success');
        onTriggerAdRefresh?.();
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
        // Seamless offline fallback for brand-new projects
        if (mode === 'generate') {
          const fallback = buildFallbackAppHtml(cleanPrompt);
          const nextVersions = createStudioVersionSnapshot(
            activeProject.versions,
            fallback.files,
            'Initial build',
            fallback.summary,
          );
          updateProjectById(activeProject.id, (p) => ({
            ...p,
            title: fallback.title,
            summary: fallback.summary,
            category: fallback.category || classifyStudioCategory(cleanPrompt, fallback.files),
            files: fallback.files,
            activeFile: 'index.html',
            versions: nextVersions,
            messages: [
              ...p.messages,
              {
                id: createStudioId('msg'),
                role: 'assistant',
                text: fallback.assistantReply,
                highlights: fallback.highlights,
                timestamp: Date.now(),
              },
            ],
            suggestions: fallback.suggestions,
            updatedAt: Date.now(),
          }));
          setTitleDraft(fallback.title);
          setBundledPreviewHtml(fallback.html);
          setPreviewRefreshKey((k) => k + 1);
        } else {
          setErrorMessage(
            err instanceof Error ? err.message : 'Something went wrong updating your app.',
          );
        }
      } finally {
        setIsGenerating(false);
      }
    },
    [activeProject, isBusy, onTriggerAdRefresh, promptInput, stopListening, updateProjectById],
  );

  // One-click "✨ Fix Error" auto-healing action
  const handleAutoFixRuntimeError = useCallback(async () => {
    if (!activeProject || !latestRuntimeError || isBusy) return;
    setErrorMessage(null);
    setBuildAction('autofix');
    setIsFixing(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/generate-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'autofix',
          title: activeProject.title,
          files: activeProject.files,
          errorMessage: latestRuntimeError.message,
          line: latestRuntimeError.line,
        }),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as {
        assistantReply?: string;
        highlights?: string[];
        files?: StudioFileMap;
        html?: string;
        suggestions?: string[];
        error?: string;
      };
      if (!res.ok || (!data.files && !data.html)) {
        throw new Error(data.error || 'Could not automatically repair that error.');
      }

      const fixedFiles =
        data.files && Object.keys(data.files).length > 0
          ? normalizeStudioFiles(data.files)
          : splitHtmlIntoStudioFiles(data.html || '', activeProject.title);
      const nextVersions = createStudioVersionSnapshot(
        activeProject.versions,
        fixedFiles,
        'Auto-fixed runtime error',
        latestRuntimeError.message.slice(0, 80),
      );
      const fixMsg: AppBuilderMessage = {
        id: createStudioId('msg'),
        role: 'assistant',
        text: data.assistantReply || 'I spotted and repaired that runtime error automatically!',
        highlights: Array.isArray(data.highlights) ? data.highlights.slice(0, 2) : [],
        timestamp: Date.now(),
      };
      updateProjectById(activeProject.id, (p) => ({
        ...p,
        files: fixedFiles,
        versions: nextVersions,
        messages: [...p.messages, fixMsg],
        suggestions:
          Array.isArray(data.suggestions) && data.suggestions.length > 0
            ? data.suggestions.slice(0, 3)
            : p.suggestions,
        updatedAt: Date.now(),
      }));
      runPreviewFromFiles(fixedFiles, activeProject.title);
      playUiSound('success');
      flashNotice(`Fixed & saved as v${nextVersions[0].versionNumber}`);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Auto-fix could not complete. Please retry.',
      );
    } finally {
      setIsFixing(false);
    }
  }, [activeProject, flashNotice, isBusy, latestRuntimeError, runPreviewFromFiles, updateProjectById]);

  // Download standalone .html
  const handleDownloadHtml = useCallback(() => {
    if (!activeProject) return;
    const html = bundleStudioFilesToHtml(activeProject.files, activeProject.title);
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${toDownloadBaseName(activeProject.title)}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDownloadMenuOpen(false);
    flashNotice('Downloaded standalone HTML');
  }, [activeProject, flashNotice]);

  // Download multi-file project ZIP via JSZip
  const handleDownloadZip = useCallback(async () => {
    if (!activeProject) return;
    const files = normalizeStudioFiles(activeProject.files);
    if (Object.keys(files).length === 0) return;
    try {
      const zip = new JSZip();
      for (const [name, content] of Object.entries(files)) {
        zip.file(name, content);
      }
      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${toDownloadBaseName(activeProject.title)}.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadMenuOpen(false);
      flashNotice('Downloaded project ZIP');
    } catch {
      setErrorMessage('Could not create ZIP archive.');
    }
  }, [activeProject, flashNotice]);

  // Fullscreen preview toggle
  const handleToggleFullscreen = useCallback(async () => {
    const el = previewShellRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await el.requestFullscreen();
      }
    } catch {
      // Fullscreen restricted inside iframe sandbox
    }
  }, []);

  // Publish live app (POST /api/publish-app + resilient local fallback)
  const handlePublishApp = useCallback(async () => {
    if (!activeProject) return;
    const html = bundleStudioFilesToHtml(activeProject.files, activeProject.title);
    if (!html || isPublishing) return;

    setPublishModalOpen(true);
    setIsPublishing(true);
    setPublishError(null);
    setPublishSavedLocallyOnly(false);
    setCopiedLink(false);

    try {
      const res = await fetch('/api/publish-app', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: activeProject.publishedId || undefined,
          title: activeProject.title || 'Interactive App',
          html,
          origin: window.location.origin,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        path?: string;
        url?: string;
        persistedToDisk?: boolean;
        createdAt?: number;
        error?: string;
      };
      if (!res.ok || !data.id || !data.path) {
        throw new Error(data.error || 'Could not publish right now.');
      }
      const cleanOrigin = resolvePublicVortexOrigin(window.location.origin);
      const shareUrl =
        data.url && !/(?:run\.app|ai\.studio|ais-dev|ais-pre|localhost|127\.0\.0\.1)/i.test(data.url)
          ? data.url
          : `${cleanOrigin}${data.path}`;
      savePublishedToLocalCache({
        id: data.id,
        title: activeProject.title,
        html,
        createdAt: data.createdAt || Date.now(),
      });
      setPublishSavedLocallyOnly(data.persistedToDisk === false);
      updateProjectById(activeProject.id, (p) => ({
        ...p,
        publishedId: data.id!,
        publishedUrl: shareUrl,
        updatedAt: Date.now(),
      }));
      playUiSound('success');
      onTriggerAdRefresh?.();
    } catch (err) {
      const fallbackId = activeProject.publishedId || createStudioId('local');
      savePublishedToLocalCache({
        id: fallbackId,
        title: activeProject.title,
        html,
        createdAt: Date.now(),
      });
      const dataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(html)}`;
      setPublishSavedLocallyOnly(true);
      setPublishError(
        err instanceof Error ? `${err.message} Offline preview link ready below.` : null,
      );
      updateProjectById(activeProject.id, (p) => ({
        ...p,
        publishedId: fallbackId,
        publishedUrl: dataUrl,
      }));
    } finally {
      setIsPublishing(false);
    }
  }, [activeProject, isPublishing, updateProjectById]);

  const handleCopyPublishedUrl = useCallback(async () => {
    if (!activeProject?.publishedUrl) return;
    try {
      await navigator.clipboard.writeText(activeProject.publishedUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // Ignore
    }
  }, [activeProject?.publishedUrl]);

  // Inject console & runtime error bridge strictly into live preview srcDoc
  const previewSrcDoc = useMemo(() => {
    if (!bundledPreviewHtml) return '';
    return injectIframeErrorReporter(bundledPreviewHtml, previewChannelRef.current);
  }, [bundledPreviewHtml]);

  const activeSteps =
    buildAction === 'autofix'
      ? AUTOFIX_STEPS
      : buildAction === 'iterate'
        ? ITERATE_STEPS
        : BUILD_STEPS;

  const consoleErrorCount = useMemo(
    () => consoleEntries.filter((e) => e.level === 'error').length,
    [consoleEntries],
  );

  // Sync legacy "+ New Chat" from sidebar cleanly
  useEffect(() => {
    void STUDIO_PROJECTS_STORAGE_KEY;
    void onStartNewAppSession;
  }, [onStartNewAppSession]);

  // Always render "My Projects" Gallery dashboard when on gallery screen or no active project
  if (screen === 'gallery' || !activeProject) {
    return (
      <StudioProjectsGallery
        projects={projects}
        onCreateBlankProject={handleCreateBlankProject}
        onCreateFromStarter={handleCreateFromStarter}
        onOpenProject={handleOpenProject}
        onDuplicateProject={handleDuplicateProject}
        onDeleteProject={handleDeleteProject}
      />
    );
  }

  const hasApp = Object.keys(activeProject.files).length > 0 && Boolean(bundledPreviewHtml.trim());
  const latestVersionNum = activeProject.versions[0]?.versionNumber || 0;
  const viewMode = activeProject.viewMode || 'preview';
  const viewportMode = activeProject.viewportMode || 'desktop';
  const whatsAppHref = activeProject.publishedUrl
    ? buildWhatsAppShareUrl(activeProject.publishedUrl, activeProject.title)
    : '#';

  return (
    <div
      data-testid="app-generator-hub"
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#060912]"
    >
      {/* Top Studio Header Bar */}
      <header className="relative z-30 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0A0E19]/95 px-3 py-2 backdrop-blur-md">
        {/* Left: ← My Projects + Inline Editable Title + Version History */}
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            data-testid="studio-back-projects-btn"
            onClick={handleBackToGallery}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-[#121829] px-2.5 text-xs font-medium text-neutral-200 transition hover:border-sky-400/40 hover:bg-[#19233A] hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">My Projects</span>
          </button>

          {editingTitle ? (
            <input
              type="text"
              autoFocus
              data-testid="studio-title-input"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={handleCommitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCommitTitle();
                if (e.key === 'Escape') {
                  setTitleDraft(activeProject.title);
                  setEditingTitle(false);
                }
              }}
              className="h-8 w-44 rounded-lg border border-sky-400/60 bg-[#0E1424] px-2.5 text-xs font-semibold text-white focus:outline-none sm:w-56"
            />
          ) : (
            <button
              type="button"
              data-testid="studio-title-edit-btn"
              onClick={() => {
                setTitleDraft(activeProject.title);
                setEditingTitle(true);
              }}
              title="Click to rename project"
              className="group inline-flex h-8 max-w-[180px] items-center gap-1.5 rounded-lg px-2 text-left text-xs font-semibold text-white transition hover:bg-white/5 sm:max-w-[240px]"
            >
              <span className="truncate">{activeProject.title}</span>
              <Pencil className="h-3 w-3 shrink-0 text-neutral-500 transition group-hover:text-sky-400" />
            </button>
          )}

          {/* Version History Dropdown */}
          <div ref={versionMenuRef} className="relative">
            <button
              type="button"
              data-testid="studio-version-btn"
              disabled={activeProject.versions.length === 0}
              onClick={() => setVersionMenuOpen((v) => !v)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-[#121829] px-2.5 text-[11px] font-medium text-neutral-300 transition hover:border-sky-400/40 hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
            >
              <History className="h-3.5 w-3.5 text-sky-400" />
              <span className="tabular-nums">
                {latestVersionNum > 0 ? `v${latestVersionNum}` : 'History'}
              </span>
              <ChevronDown className="h-3 w-3 text-neutral-500" />
            </button>

            {versionMenuOpen && (
              <div
                data-testid="studio-version-menu"
                className="absolute left-0 top-10 z-50 w-72 overflow-hidden rounded-xl border border-white/12 bg-[#0D1322] shadow-2xl"
              >
                <div className="border-b border-white/10 px-3 py-2 text-[11px] font-semibold text-neutral-300">
                  Version History ({activeProject.versions.length})
                </div>
                <div className="vortex-scroll max-h-64 overflow-y-auto py-1">
                  {activeProject.versions.map((ver, idx) => (
                    <div
                      key={ver.id}
                      className="flex items-start justify-between gap-2 px-3 py-2 text-xs hover:bg-white/5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-sky-300">
                            v{ver.versionNumber}
                          </span>
                          <span className="truncate font-medium text-white">
                            {ver.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-neutral-500">
                          {formatRelativeTime(ver.createdAt)}
                        </p>
                      </div>
                      {idx === 0 ? (
                        <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          Current
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`studio-restore-v${ver.versionNumber}`}
                          onClick={() => handleRestoreVersion(ver)}
                          className="inline-flex shrink-0 items-center gap-1 rounded bg-sky-500/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-sky-500 hover:text-slate-950"
                        >
                          <RotateCcw className="h-2.5 w-2.5" />
                          Restore
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right: 3-Mode View Switcher + Viewport + Refresh + Download + Publish */}
        <div className="flex flex-wrap items-center gap-1.5">
          {/* Preview | Code | Split */}
          <div
            role="tablist"
            aria-label="Studio view mode"
            className="inline-flex h-8 items-center rounded-lg border border-white/10 bg-[#0F1525] p-0.5"
          >
            <button
              type="button"
              role="tab"
              data-testid="app-pane-preview"
              aria-selected={viewMode === 'preview'}
              onClick={() => handleChangeViewMode('preview')}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition ${
                viewMode === 'preview'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Preview</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="app-pane-code"
              aria-selected={viewMode === 'code'}
              onClick={() => handleChangeViewMode('code')}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition ${
                viewMode === 'code'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Code</span>
            </button>
            <button
              type="button"
              role="tab"
              data-testid="app-pane-split"
              aria-selected={viewMode === 'split'}
              onClick={() => handleChangeViewMode('split')}
              className={`inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[11px] font-semibold transition ${
                viewMode === 'split'
                  ? 'bg-sky-500/20 text-sky-200'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Split</span>
            </button>
          </div>

          {/* Desktop / Tablet / Mobile (390px) toggles */}
          <div className="hidden h-8 items-center rounded-lg border border-white/10 bg-[#0F1525] p-0.5 md:inline-flex">
            <button
              type="button"
              data-testid="preview-desktop-btn"
              aria-pressed={viewportMode === 'desktop'}
              onClick={() => handleChangeViewportMode('desktop')}
              title="Desktop preview"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition ${
                viewportMode === 'desktop'
                  ? 'bg-white/12 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="preview-tablet-btn"
              aria-pressed={viewportMode === 'tablet'}
              onClick={() => handleChangeViewportMode('tablet')}
              title="Tablet preview (768px)"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition ${
                viewportMode === 'tablet'
                  ? 'bg-white/12 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Tablet className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="preview-mobile-btn"
              aria-pressed={viewportMode === 'mobile'}
              onClick={() => handleChangeViewportMode('mobile')}
              title="Mobile preview (390px)"
              className={`inline-flex h-7 w-7 items-center justify-center rounded-md transition ${
                viewportMode === 'mobile'
                  ? 'bg-white/12 text-white'
                  : 'text-neutral-400 hover:text-white'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
            </button>
          </div>

          <button
            type="button"
            data-testid="preview-refresh-btn"
            disabled={!hasApp}
            onClick={() => runPreviewFromFiles(activeProject.files, activeProject.title)}
            title="Restart app preview"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#121829] text-neutral-300 transition hover:text-white disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            data-testid="preview-fullscreen-btn"
            onClick={() => void handleToggleFullscreen()}
            title="Fullscreen preview"
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#121829] text-neutral-300 transition hover:text-white sm:inline-flex"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          {/* Download Dropdown (.html / .zip) */}
          <div ref={downloadMenuRef} className="relative">
            <button
              type="button"
              data-testid="app-download-menu-btn"
              disabled={!hasApp}
              onClick={() => setDownloadMenuOpen((v) => !v)}
              title="Export app"
              className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 bg-[#121829] px-2.5 text-[11px] font-medium text-neutral-200 transition hover:border-sky-400/40 hover:text-white disabled:opacity-40"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Export</span>
            </button>
            {downloadMenuOpen && (
              <div className="absolute right-0 top-10 z-50 w-48 overflow-hidden rounded-xl border border-white/12 bg-[#0D1322] p-1 shadow-2xl">
                <button
                  type="button"
                  data-testid="app-download-html-btn"
                  onClick={handleDownloadHtml}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-neutral-200 hover:bg-white/8 hover:text-white"
                >
                  <Download className="h-3.5 w-3.5 text-sky-400" />
                  <span>Standalone .html</span>
                </button>
                <button
                  type="button"
                  data-testid="app-download-zip-btn"
                  onClick={() => void handleDownloadZip()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs text-neutral-200 hover:bg-white/8 hover:text-white"
                >
                  <Archive className="h-3.5 w-3.5 text-amber-300" />
                  <span>Project .zip</span>
                </button>
              </div>
            )}
          </div>

          <button
            type="button"
            data-testid="app-publish-btn"
            disabled={!hasApp || isPublishing}
            onClick={() => void handlePublishApp()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-sky-500 px-3 text-[11px] font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
          >
            {isPublishing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Globe className="h-3.5 w-3.5" />
            )}
            <span>Publish</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Left Builder Agent Panel */}
        <section
          aria-label="App Studio Builder Agent"
          className="flex max-h-[42%] w-full shrink-0 flex-col border-b border-white/10 bg-[#090D18] lg:max-h-none lg:w-[340px] lg:border-b-0 lg:border-r xl:w-[372px]"
        >
          {/* Chat Messages */}
          <div
            ref={chatScrollRef}
            className="vortex-scroll min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5"
          >
            {activeProject.messages.length === 0 && !isBusy ? (
              <div className="space-y-4 py-4">
                <div>
                  <h3 className="text-sm font-semibold text-white">
                    Describe what you want to build
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-neutral-400">
                    Vortex App Studio creates modular <span className="font-mono text-sky-300">index.html</span>, <span className="font-mono text-sky-300">styles.css</span>, and <span className="font-mono text-sky-300">app.js</span> files with live preview and instant error healing.
                  </p>
                </div>
                <div className="space-y-2">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                    Quick Starters
                  </p>
                  {STUDIO_STARTER_TEMPLATES.map((idea) => (
                    <button
                      key={idea.label}
                      type="button"
                      onClick={() => {
                        setPromptInput(idea.prompt);
                        promptInputRef.current?.focus();
                      }}
                      className="block w-full rounded-xl border border-white/10 bg-[#101627] px-3 py-2 text-left text-xs font-medium text-sky-100 transition hover:border-sky-400/45 hover:bg-[#162038]"
                    >
                      {idea.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              activeProject.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={
                    msg.role === 'user'
                      ? 'ml-6 rounded-2xl rounded-tr-md border border-sky-400/20 bg-sky-500/12 px-3.5 py-2.5 text-xs leading-relaxed text-sky-50'
                      : 'mr-2 rounded-2xl rounded-tl-md border border-white/10 bg-[#101627] px-3.5 py-2.5 text-xs leading-relaxed text-neutral-200'
                  }
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.highlights && msg.highlights.length > 0 && (
                    <ul className="mt-2 space-y-1 border-t border-white/8 pt-2 text-[11px] text-sky-200/90">
                      {msg.highlights.map((h, i) => (
                        <li key={i} className="flex items-start gap-1.5">
                          <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))
            )}

            {/* Step-by-step live build progress card */}
            {isBusy && (
              <div
                data-testid="app-build-progress-card"
                className="rounded-2xl border border-sky-400/35 bg-[#0E162B] p-3.5"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-sky-200">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
                    {buildAction === 'autofix' ? 'Repairing Runtime Error' : 'Building Your App'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCancelBuild}
                    className="rounded-md border border-white/10 px-2 py-0.5 text-[10px] font-medium text-neutral-300 hover:bg-white/10 hover:text-white"
                  >
                    Cancel Build
                  </button>
                </div>
                <ol className="space-y-1.5 text-[11px]">
                  {activeSteps.map((step, idx) => (
                    <li
                      key={step}
                      className={`flex items-center gap-2 ${
                        idx < buildStepIndex
                          ? 'text-emerald-300'
                          : idx === buildStepIndex
                            ? 'font-medium text-white'
                            : 'text-neutral-500'
                      }`}
                    >
                      {idx < buildStepIndex ? (
                        <Check className="h-3 w-3 shrink-0 text-emerald-400" />
                      ) : idx === buildStepIndex ? (
                        <Loader2 className="h-3 w-3 shrink-0 animate-spin text-sky-400" />
                      ) : (
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-neutral-600" />
                      )}
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Glowing "✨ Fix Error" Card in Builder Chat when Runtime Error detected */}
            {latestRuntimeError && !isBusy && (
              <div
                data-testid="app-runtime-error-card"
                className="rounded-2xl border border-amber-400/45 bg-amber-500/10 p-3 shadow-[0_0_24px_rgba(251,191,36,0.12)]"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-amber-200">
                      Runtime Error Detected
                    </p>
                    <p className="mt-1 line-clamp-3 font-mono text-[10.5px] leading-relaxed text-amber-100/85">
                      {latestRuntimeError.message}
                    </p>
                    <div className="mt-2.5 flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="app-autofix-btn"
                        onClick={() => void handleAutoFixRuntimeError()}
                        className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-amber-400 px-3 text-[11px] font-bold text-slate-950 shadow-[0_0_16px_rgba(251,191,36,0.45)] transition hover:bg-amber-300"
                      >
                        <Wand2 className="h-3 w-3" />
                        <span>✨ Fix Error</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConsoleOpen(true)}
                        className="text-[11px] font-medium text-amber-200/80 hover:text-amber-100"
                      >
                        Open Console
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
                {errorMessage}
              </div>
            )}
          </div>

          {/* 3 Smart Follow-Up Suggestions */}
          {hasApp && activeProject.suggestions.length > 0 && !isBusy && (
            <div
              data-testid="app-builder-suggestions"
              className="border-t border-white/8 px-3 pt-2.5"
            >
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">
                Quick Improve
              </p>
              <div className="vortex-scroll flex gap-1.5 overflow-x-auto pb-1">
                {activeProject.suggestions.slice(0, 3).map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => void handleSubmitPrompt(sug)}
                    className="shrink-0 rounded-lg border border-white/10 bg-[#111829] px-2.5 py-1.5 text-[11px] font-medium text-sky-200 transition hover:border-sky-400/45 hover:bg-[#192440] hover:text-white"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Prompt Composer */}
          <div className="border-t border-white/10 bg-[#0A0F1B] p-3">
            <div className="rounded-2xl border border-white/12 bg-[#101627] p-2 focus-within:border-sky-400/55">
              <textarea
                ref={promptInputRef}
                data-testid="app-builder-prompt-input"
                rows={2}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void handleSubmitPrompt();
                  }
                }}
                placeholder={
                  hasApp
                    ? 'Ask for changes (e.g. "Add sound effects & leaderboard")…'
                    : 'Describe the app or game you want to build…'
                }
                aria-label="App Builder prompt"
                className="vortex-scroll w-full resize-none bg-transparent px-1.5 py-1 text-xs leading-relaxed text-white placeholder:text-neutral-500 focus:outline-none"
              />
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="app-enhance-prompt-btn"
                  disabled={!promptInput.trim() || isEnhancing || isBusy}
                  onClick={() => void handleEnhancePrompt()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-sky-400/30 bg-sky-500/12 px-2.5 text-[11px] font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {isEnhancing ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Sparkles className="h-3 w-3" />
                  )}
                  <span>Enhance Prompt</span>
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="app-builder-mic-btn"
                    onClick={handleToggleVoice}
                    title="Auto-detect voice input"
                    aria-label="Start voice input"
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition ${
                      isListening
                        ? 'animate-pulse border-rose-400 bg-rose-500/20 text-rose-300'
                        : 'border-white/10 bg-[#161F35] text-neutral-300 hover:text-white'
                    }`}
                  >
                    {isListening ? (
                      <MicOff className="h-3.5 w-3.5" />
                    ) : (
                      <Mic className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    data-testid="app-builder-send-btn"
                    disabled={!promptInput.trim() || isBusy}
                    onClick={() => void handleSubmitPrompt()}
                    className="inline-flex h-7 items-center gap-1 rounded-lg bg-sky-500 px-3 text-[11px] font-semibold text-slate-950 transition hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Send className="h-3 w-3" />
                    <span>{hasApp ? 'Update' : 'Build'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Studio Workspace Pane (Preview | Code | Split + Live Console Drawer) */}
        <section
          ref={previewShellRef}
          aria-label="Live App Canvas"
          className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[#060912]"
        >
          <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-2.5 sm:p-3.5">
            {!hasApp ? (
              <div className="flex max-w-lg flex-col items-center justify-center gap-4 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-sky-400/25 bg-sky-500/10 text-sky-400">
                  <Sparkles className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-white">
                    Turn your idea into a live app in seconds
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-neutral-400 sm:text-sm">
                    Generates modular <span className="font-mono text-sky-300">index.html</span>, <span className="font-mono text-sky-300">styles.css</span>, and <span className="font-mono text-sky-300">app.js</span> files with live editing, version snapshots, console debugging, and one-click WhatsApp publishing.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {STUDIO_STARTER_TEMPLATES.map((idea) => (
                    <button
                      key={idea.label}
                      type="button"
                      onClick={() => {
                        setPromptInput(idea.prompt);
                        promptInputRef.current?.focus();
                      }}
                      className="rounded-xl border border-white/12 bg-[#111726] px-3.5 py-2 text-xs font-medium text-sky-100 transition hover:border-sky-400/50 hover:bg-[#19233A] hover:text-white"
                    >
                      {idea.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : viewMode === 'code' ? (
              <StudioCodeEditor
                files={activeProject.files}
                activeFile={activeProject.activeFile}
                onSelectFile={handleSelectFile}
                onChangeFileContent={handleChangeFileContent}
                onAddFile={handleAddFile}
                onDeleteFile={handleDeleteFile}
                onRunPreview={() => {
                  runPreviewFromFiles(activeProject.files, activeProject.title);
                  handleChangeViewMode('preview');
                }}
                onDownloadZip={() => void handleDownloadZip()}
              />
            ) : viewMode === 'split' ? (
              <div
                data-testid="studio-split-view"
                className="grid h-full min-h-0 w-full grid-cols-1 gap-3 xl:grid-cols-2"
              >
                <div className="min-h-0 overflow-hidden">
                  <StudioCodeEditor
                    compact
                    files={activeProject.files}
                    activeFile={activeProject.activeFile}
                    onSelectFile={handleSelectFile}
                    onChangeFileContent={handleChangeFileContent}
                    onAddFile={handleAddFile}
                    onDeleteFile={handleDeleteFile}
                    onRunPreview={() => runPreviewFromFiles(activeProject.files, activeProject.title)}
                    onDownloadZip={() => void handleDownloadZip()}
                  />
                </div>
                <div className="flex min-h-0 items-center justify-center overflow-hidden">
                  <div
                    className={`h-full transition-[max-width,border-radius] duration-150 ${
                      viewportMode === 'mobile'
                        ? 'w-full max-w-[390px] overflow-hidden rounded-[28px] border-[6px] border-[#1E2433] bg-black shadow-2xl'
                        : viewportMode === 'tablet'
                          ? 'w-full max-w-[768px] overflow-hidden rounded-2xl border-[5px] border-[#1E2433] bg-black shadow-2xl'
                          : 'w-full overflow-hidden rounded-xl border border-white/10 bg-white'
                    }`}
                  >
                    <iframe
                      key={previewRefreshKey}
                      data-testid="app-preview-iframe"
                      title={activeProject.title}
                      srcDoc={previewSrcDoc}
                      sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
                      className="h-full w-full border-0 bg-white"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <div
                className={`h-full transition-[max-width,border-radius] duration-150 ${
                  viewportMode === 'mobile'
                    ? 'w-full max-w-[390px] overflow-hidden rounded-[28px] border-[6px] border-[#1E2433] bg-black shadow-[0_24px_70px_rgba(0,0,0,0.75)]'
                    : viewportMode === 'tablet'
                      ? 'w-full max-w-[768px] overflow-hidden rounded-2xl border-[5px] border-[#1E2433] bg-black shadow-[0_24px_70px_rgba(0,0,0,0.7)]'
                      : 'w-full overflow-hidden rounded-xl border border-white/10 bg-white'
                }`}
              >
                <iframe
                  key={previewRefreshKey}
                  data-testid="app-preview-iframe"
                  title={activeProject.title}
                  srcDoc={previewSrcDoc}
                  sandbox="allow-scripts allow-forms allow-modals allow-popups allow-same-origin"
                  className="h-full w-full border-0 bg-white"
                />
              </div>
            )}

            {isBusy && hasApp && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/50 backdrop-blur-[2px]">
                <div className="inline-flex items-center gap-2.5 rounded-xl border border-sky-400/40 bg-[#0D1322]/95 px-4 py-2.5 text-xs font-medium text-sky-200 shadow-xl">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                  <span>{activeSteps[buildStepIndex] || 'Refreshing live preview…'}</span>
                </div>
              </div>
            )}

            {statusNotice && (
              <div className="pointer-events-none fixed bottom-16 right-5 z-50 rounded-xl border border-sky-400/35 bg-[#0D1322]/95 px-3.5 py-2 text-xs font-medium text-sky-200 shadow-xl">
                {statusNotice}
              </div>
            )}
          </div>

          {/* Collapsible Built-In Live Console Drawer */}
          <div className="shrink-0 border-t border-white/10 bg-[#0A0E19]">
            <div className="flex h-8 items-center justify-between px-3">
              <button
                type="button"
                data-testid="studio-console-toggle"
                onClick={() => setConsoleOpen((v) => !v)}
                className="inline-flex items-center gap-2 text-[11px] font-medium text-neutral-300 hover:text-white"
              >
                <Terminal className="h-3.5 w-3.5 text-sky-400" />
                <span>Console</span>
                <span className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] text-neutral-400 tabular-nums">
                  {consoleEntries.length}
                </span>
                {consoleErrorCount > 0 && (
                  <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300 tabular-nums">
                    {consoleErrorCount} {consoleErrorCount === 1 ? 'error' : 'errors'}
                  </span>
                )}
                {consoleOpen ? (
                  <ChevronDown className="h-3 w-3 text-neutral-500" />
                ) : (
                  <ChevronUp className="h-3 w-3 text-neutral-500" />
                )}
              </button>

              <div className="flex items-center gap-2">
                {latestRuntimeError && !isBusy && (
                  <button
                    type="button"
                    onClick={() => void handleAutoFixRuntimeError()}
                    className="inline-flex h-5 items-center gap-1 rounded bg-amber-400/20 px-2 text-[10px] font-semibold text-amber-300 hover:bg-amber-400 hover:text-slate-950"
                  >
                    <Wand2 className="h-2.5 w-2.5" />
                    <span>✨ Fix Error</span>
                  </button>
                )}
                {consoleOpen && consoleEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setConsoleEntries([]);
                      setLatestRuntimeError(null);
                    }}
                    className="inline-flex items-center gap-1 text-[10px] text-neutral-400 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                )}
              </div>
            </div>

            {consoleOpen && (
              <div
                data-testid="studio-console-drawer"
                className="vortex-scroll max-h-40 overflow-y-auto border-t border-white/8 bg-[#070A12] px-3 py-2 font-mono text-[11px]"
              >
                {consoleEntries.length === 0 ? (
                  <p className="py-2 text-neutral-500">
                    No console output yet. Logs and errors from your running app appear here.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {consoleEntries.map((entry) => (
                      <div
                        key={entry.id}
                        className={`flex items-start justify-between gap-2 rounded px-2 py-1 ${
                          entry.level === 'error'
                            ? 'bg-rose-500/10 text-rose-200'
                            : entry.level === 'warn'
                              ? 'bg-amber-500/10 text-amber-200'
                              : 'text-neutral-300'
                        }`}
                      >
                        <span className="break-all whitespace-pre-wrap">
                          [{entry.level.toUpperCase()}] {entry.message}
                        </span>
                        {entry.line ? (
                          <span className="shrink-0 text-[10px] text-neutral-500 tabular-nums">
                            L{entry.line}
                          </span>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Publish & WhatsApp Share Modal */}
      {publishModalOpen && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setPublishModalOpen(false)}
        >
          <div
            data-testid="app-publish-modal"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0E1424] p-5 shadow-2xl"
          >
            <div className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  {isPublishing ? 'Publishing Your App…' : 'Your App is Live!'}
                </h3>
                <p className="mt-0.5 text-xs text-neutral-400">
                  Share "{activeProject.title}" with anyone in one tap.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close publish modal"
                onClick={() => setPublishModalOpen(false)}
                className="rounded-lg p-1 text-neutral-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isPublishing ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-sky-400/25 bg-sky-500/10 p-4 text-xs text-sky-200">
                <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
                <span>Generating public link…</span>
              </div>
            ) : (
              <div className="space-y-3">
                {publishError && (
                  <p className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
                    {publishError}
                  </p>
                )}
                {publishSavedLocallyOnly && !publishError && (
                  <p className="rounded-lg border border-sky-400/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-200">
                    Saved in live workspace memory for instant sharing.
                  </p>
                )}
                <div className="flex items-center gap-2 rounded-xl border border-white/12 bg-[#090D18] p-2">
                  <input
                    type="text"
                    readOnly
                    value={activeProject.publishedUrl || ''}
                    className="min-w-0 flex-1 bg-transparent px-1 font-mono text-[11px] text-sky-200 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="publish-copy-link-btn"
                    onClick={() => void handleCopyPublishedUrl()}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-[#18223A] px-2.5 text-[11px] font-semibold text-white hover:bg-[#233152]"
                  >
                    {copiedLink ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    data-testid="publish-open-tab-link"
                    href={activeProject.publishedUrl || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#141D32] px-3 text-xs font-semibold text-white transition hover:bg-[#1E2A48]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Open in New Tab</span>
                  </a>
                  <a
                    data-testid="publish-whatsapp-link"
                    href={whatsAppHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 text-xs font-bold text-slate-950 transition hover:bg-[#20bd5a]"
                  >
                    <MessageCircle className="h-4 w-4" />
                    <span>Share on WhatsApp</span>
                  </a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
