import {
  Suspense,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AudioLines,
  FileCode2,
  Loader2,
  Menu,
  Mic,
  MicOff,
  Plus,
  Send,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AttachmentItem,
  ChatMessage,
  ChatSession,
  GroundingSource,
  GroundingVerificationMode,
  MediaAspectRatio,
  ProceduralVideoSpec,
  ResponseLengthMode,
} from './types/chat';
import {
  cleanExactVideoPrompt,
  createNewSession,
  DEFAULT_MEDIA_NEGATIVE_PROMPT,
  deleteSessionById,
  detectAnimatePhotoIntent,
  detectImageEditIntent,
  detectImageIntent,
  detectRealTimeQuery,
  detectSpacePreferenceReply,
  detectVideoIntent,
  filterRelevantSources,
  formatFileSize,
  generateImageSeed,
  isTextCodeFile,
  mergeGroundingSources,
  parseSseBuffer,
  renameSessionById,
  resolveMediaAspectRatio,
  setSessionSpacePreference,
  upsertMessageInSessions,
} from './utils/chatUtils';
import { buildFallbackProceduralVideoSpec } from './utils/proceduralVideo';
import type { CinemaSceneSpec } from './utils/cinemaCanvas';
import {
  MAX_CONTEXT_MESSAGES,
  MAX_SILENT_RETRIES_PER_MODEL,
  computeExponentialBackoffMs,
  fetchWithAutoRetry,
  toFriendlyClientErrorMessage,
  trimChatContext,
} from './utils/resilience';
import { Sidebar } from './components/Sidebar';
import { STARTER_CARDS, WelcomeScreen, type StarterCard } from './components/WelcomeScreen';
import { MessageBubble } from './components/MessageBubble';
import { SpacePermissionPrompt } from './components/SpacePermissionPrompt';
import { ModuleErrorBoundary } from './components/ModuleErrorBoundary';
import { AdsterraSlimStrip } from './components/AdsterraSlimStrip';
import { AuthScreen } from './components/AuthScreen';
import {
  clearStoredSession,
  loadStoredSession,
  type VortexAuthSession,
} from './utils/auth';
import {
  AD_ACTIVE_MODE_INTERVAL_MS,
  AD_REFRESH_COOLDOWN_MS,
  AD_REFRESH_WORD_THRESHOLD,
  computeAdRefreshCycle,
  computeMsUntilAdsResume,
  computeNextActiveModeDelayMs,
  countConversationWords,
  countWords,
  evaluateSlimStripRefresh,
  isAdsTemporarilyPaused,
  shouldRunActiveModeAdTimer,
} from './utils/adSlots';
import { useIndianTts } from './hooks/useIndianTts';
import { useVoiceInput } from './hooks/useVoiceInput';
import type { StudySessionSnapshot, WorkspaceView } from './types/study';
import type { CodeSessionSnapshot } from './types/code';
import type { AppBuilderSessionSnapshot } from './types/appBuilder';
import { upsertStudySessionInList } from './utils/studySession';
import { isAdRefreshAllowed, upsertCodeSessionInList } from './utils/codeLab';
import { upsertAppSessionInList } from './utils/appGenerator';
import { lazyWithRetry } from './utils/lazyWithRetry';
import {
  classifyUiSoundKind,
  loadUiSoundsMuted,
  playUiSound,
  saveUiSoundsMuted,
  setUiSoundsMutedRuntime,
  unlockUiAudioContext,
} from './utils/uiSounds';

const GalaxyBackground = lazyWithRetry(() =>
  import('./components/GalaxyBackground').then((m) => ({ default: m.GalaxyBackground })),
);
const StudyHub = lazyWithRetry(() =>
  import('./components/StudyHub').then((m) => ({ default: m.StudyHub })),
);
const VortexCodeHub = lazyWithRetry(() =>
  import('./components/VortexCodeHub').then((m) => ({ default: m.VortexCodeHub })),
);
const AppGeneratorHub = lazyWithRetry(() =>
  import('./components/AppGeneratorHub').then((m) => ({ default: m.AppGeneratorHub })),
);
const VortexLiveModal = lazyWithRetry(() =>
  import('./components/VortexLiveModal').then((m) => ({ default: m.VortexLiveModal })),
);

const SESSIONS_STORAGE_KEY = 'vortex_sessions_v1';
const ACTIVE_SESSION_KEY = 'vortex_active_session_v1';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function loadStoredSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadActiveSessionId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_SESSION_KEY);
  } catch {
    return null;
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

interface ChatMessageListProps {
  sessionId: string;
  messages: ChatMessage[];
  streamingMessageId: string | null;
  speakingMessageId: string | null;
  isSpaceActive: boolean;
  isGenerating: boolean;
  showFirstReplySpacePrompt: boolean;
  firstAssistantMessageId: string | null;
  messagesEndRef: RefObject<HTMLDivElement | null>;
  onToggleSpeak: (message: ChatMessage) => void;
  onRegenerate: (assistantMessageId: string) => void;
  onChangeResponseLength: (assistantMsg: ChatMessage, targetLength: ResponseLengthMode) => void;
  onSpaceChoice: (sessionId: string, choice: 'keep' | 'clean') => void;
}

const ChatMessageList = memo(function ChatMessageList({
  sessionId,
  messages,
  streamingMessageId,
  speakingMessageId,
  isSpaceActive,
  isGenerating,
  showFirstReplySpacePrompt,
  firstAssistantMessageId,
  messagesEndRef,
  onToggleSpeak,
  onRegenerate,
  onChangeResponseLength,
  onSpaceChoice,
}: ChatMessageListProps) {
  return (
    <div className="mx-auto max-w-4xl space-y-6 py-6 sm:py-8">
      {messages.map((msg) => (
        <div key={msg.id} className="space-y-4">
          <ModuleErrorBoundary name="Message Card" compact resetKeys={[msg.id, msg.content.length]}>
            <MessageBubble
              message={msg}
              isStreaming={streamingMessageId === msg.id}
              isSpeaking={speakingMessageId === msg.id}
              is3DSpaceActive={isSpaceActive}
              isAnyGenerating={isGenerating}
              onToggleSpeak={onToggleSpeak}
              onRegenerate={onRegenerate}
              onChangeResponseLength={onChangeResponseLength}
            />
          </ModuleErrorBoundary>
          {showFirstReplySpacePrompt && firstAssistantMessageId === msg.id && (
            <SpacePermissionPrompt
              onKeep3DSpace={() => onSpaceChoice(sessionId, 'keep')}
              onCleanDarkMode={() => onSpaceChoice(sessionId, 'clean')}
            />
          )}
        </div>
      ))}
      <div ref={messagesEndRef} />
    </div>
  );
});

export default function App() {
  const [authSession, setAuthSession] = useState<VortexAuthSession | null>(loadStoredSession);
  const [sessions, setSessions] = useState<ChatSession[]>(loadStoredSessions);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const stored = loadActiveSessionId();
    const list = loadStoredSessions();
    if (stored && list.some((s) => s.id === stored)) {
      return stored;
    }
    return null;
  });

  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true,
  );
  const [webSearchEnabled, setWebSearchEnabled] = useState<boolean>(true);
  const [imageStudioEnabled, setImageStudioEnabled] = useState<boolean>(false);
  const [videoStudioEnabled, setVideoStudioEnabled] = useState<boolean>(false);
  const [welcomeSpaceEnabled, setWelcomeSpaceEnabled] = useState<boolean>(true);
  const [workspaceView, setWorkspaceView] = useState<WorkspaceView>('chat');
  const [activeStudySessionId, setActiveStudySessionId] = useState<string | null>(null);
  const [activeStudySnapshot, setActiveStudySnapshot] = useState<StudySessionSnapshot | null>(
    null,
  );
  const [studyInstanceKey, setStudyInstanceKey] = useState<number>(0);
  const [activeCodeSessionId, setActiveCodeSessionId] = useState<string | null>(null);
  const [activeCodeSnapshot, setActiveCodeSnapshot] = useState<CodeSessionSnapshot | null>(null);
  const [codeInstanceKey, setCodeInstanceKey] = useState<number>(0);
  const [activeAppSessionId, setActiveAppSessionId] = useState<string | null>(null);
  const [activeAppSnapshot, setActiveAppSnapshot] = useState<AppBuilderSessionSnapshot | null>(
    null,
  );
  const [appInstanceKey, setAppInstanceKey] = useState<number>(0);

  const [inputValue, setInputValue] = useState<string>('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [streamingMessageId, setStreamingMessageId] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [toolsMenuOpen, setToolsMenuOpen] = useState<boolean>(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState<boolean>(false);
  const [liveModalOpen, setLiveModalOpen] = useState<boolean>(false);
  const [uiSoundsMuted, setUiSoundsMuted] = useState<boolean>(loadUiSoundsMuted);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const composerAreaRef = useRef<HTMLDivElement | null>(null);
  const suppressNextFocusSuggestionsRef = useRef<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const {
    speakingId: speakingMessageId,
    speak: speakIndianTts,
    stopSpeaking: handleStopSpeaking,
  } = useIndianTts();

  const {
    isListening,
    voiceError,
    clearVoiceError,
    startListening,
    stopListening,
  } = useVoiceInput(
    useCallback((transcript: string) => {
      setInputValue(transcript);
    }, []),
  );

  const [adRefreshSeq, setAdRefreshSeq] = useState(0);
  const [adsTemporarilyPaused, setAdsTemporarilyPaused] = useState<boolean>(() =>
    isAdsTemporarilyPaused(),
  );
  const [studyWordCount, setStudyWordCount] = useState(0);
  const [pageVisible, setPageVisible] = useState<boolean>(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );
  const initializedAdRef = useRef(false);
  const trackedAdSessionIdRef = useRef<string | null>(null);
  const sessionAdCycleRef = useRef<number>(0);
  const studyAdCycleRef = useRef<number>(0);
  const lastAdRefreshAtRef = useRef<number>(Date.now());
  const pendingAdRefreshTimerRef = useRef<number | null>(null);

  // Automatically restore the exact original ad strip as soon as the 5-hour window ends.
  useEffect(() => {
    if (!adsTemporarilyPaused) return;
    const syncPauseState = () => {
      if (!isAdsTemporarilyPaused(Date.now())) {
        lastAdRefreshAtRef.current = Date.now();
        setAdsTemporarilyPaused(false);
      }
    };
    const remainingMs = computeMsUntilAdsResume(Date.now());
    const timerId = window.setTimeout(syncPauseState, remainingMs);
    const onWake = () => {
      if (!document.hidden) syncPauseState();
    };
    document.addEventListener('visibilitychange', onWake);
    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener('visibilitychange', onWake);
    };
  }, [adsTemporarilyPaused]);

  // Keep tactile UI audio mute state synced with runtime and localStorage
  useEffect(() => {
    setUiSoundsMutedRuntime(uiSoundsMuted);
    saveUiSoundsMuted(uiSoundsMuted);
  }, [uiSoundsMuted]);

  // Global ultra-responsive Web Audio API tactile sound synthesizer (unlocks on first gesture)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onFirstKey = () => {
      unlockUiAudioContext();
    };
    const onPointerDown = (e: PointerEvent) => {
      unlockUiAudioContext();
      const target = e.target as Element | null;
      const control = target?.closest(
        'button, [role="tab"], [role="menuitem"], [role="menuitemcheckbox"]',
      ) as HTMLElement | null;
      if (!control) return;
      if (control.hasAttribute('disabled') || control.getAttribute('aria-disabled') === 'true') {
        return;
      }
      if (control.getAttribute('data-testid') === 'ui-sound-toggle') {
        return;
      }
      const kind = classifyUiSoundKind({
        dataSound: control.getAttribute('data-sound'),
        testId: control.getAttribute('data-testid'),
        ariaLabel: control.getAttribute('aria-label'),
        textContent: control.textContent,
      });
      playUiSound(kind);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onFirstKey, { passive: true, once: true });
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onFirstKey);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      setPageVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Keep mobile drawer closed automatically when viewport shrinks below md breakpoint
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 768px)');
    const handleViewportChange = (e: MediaQueryListEvent) => {
      setSidebarOpen(e.matches);
    };
    mq.addEventListener('change', handleViewportChange);
    return () => mq.removeEventListener('change', handleViewportChange);
  }, []);

  // Close Tools (+) popup & empty-input suggestions on outside click or Escape key
  useEffect(() => {
    if (!toolsMenuOpen && !suggestionsOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsMenuOpen(false);
      }
      if (
        suggestionsOpen &&
        composerAreaRef.current &&
        !composerAreaRef.current.contains(e.target as Node) &&
        !inputValue.trim()
      ) {
        setSuggestionsOpen(false);
      }
    };
    const handleEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setToolsMenuOpen(false);
        if (!inputValue.trim()) {
          setSuggestionsOpen(false);
        }
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [inputValue, suggestionsOpen, toolsMenuOpen]);

  // Persist sessions to localStorage (debounced during active streaming so UI stays 60fps smooth)
  useEffect(() => {
    const saveSessions = () => {
      try {
        const serializable = sessions.map((session) => ({
          ...session,
          messages: session.messages.map((msg) => ({
            ...msg,
            attachments: msg.attachments?.map((att) => ({
              ...att,
              previewUrl:
                att.previewUrl && att.previewUrl.startsWith('data:')
                  ? att.previewUrl
                  : undefined,
            })),
          })),
        }));
        localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(serializable));
      } catch {
        try {
          const compact = sessions.map((session, sIdx) => ({
            ...session,
            messages: session.messages.map((msg, mIdx, list) => ({
              ...msg,
              generatedImageUrl:
                msg.generatedImageUrl?.startsWith('data:image/') &&
                (sIdx > 0 || mIdx < list.length - 2)
                  ? undefined
                  : msg.generatedImageUrl,
              originalImageUrl:
                msg.originalImageUrl?.startsWith('data:image/') &&
                (sIdx > 0 || mIdx < list.length - 2)
                  ? undefined
                  : msg.originalImageUrl,
              attachments: msg.attachments?.map((att) => ({
                ...att,
                base64Data: undefined,
                previewUrl: undefined,
              })),
            })),
          }));
          localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(compact));
        } catch {
          // Ignore storage quota errors gracefully
        }
      }
    };

    const delayMs = isGenerating ? 450 : 180;
    const timer = window.setTimeout(saveSessions, delayMs);
    return () => window.clearTimeout(timer);
  }, [isGenerating, sessions]);

  useEffect(() => {
    try {
      if (activeSessionId) {
        localStorage.setItem(ACTIVE_SESSION_KEY, activeSessionId);
      } else {
        localStorage.removeItem(ACTIVE_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [activeSessionId]);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );
  const isWelcomeActive = !activeSession || activeSession.messages.length === 0;
  const isSpaceActive = isWelcomeActive
    ? welcomeSpaceEnabled
    : (activeSession.spacePreference ?? 'undecided') !== 'clean';

  const firstAssistantMessage = useMemo(
    () => activeSession?.messages.find((m) => m.role === 'assistant') ?? null,
    [activeSession],
  );

  const showFirstReplySpacePrompt = Boolean(
    activeSession &&
      (!activeSession.kind || activeSession.kind === 'chat') &&
      (activeSession.spacePreference ?? 'undecided') === 'undecided' &&
      !isGenerating &&
      firstAssistantMessage &&
      !firstAssistantMessage.isError &&
      ((firstAssistantMessage.content ?? '').trim().length > 0 ||
        Boolean(firstAssistantMessage.generatedImageUrl) ||
        Boolean(firstAssistantMessage.proceduralVideo) ||
        Boolean(firstAssistantMessage.cinemaScene)) &&
      activeSession.messages.filter((m) => m.role === 'user').length === 1,
  );

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeSession?.messages.length, streamingMessageId]);

  // Universal Trigger Part 1 (Text Chat / Study Hub): silently refresh the single
  // globally docked 320x50 strip every 50 cumulative typed/generated words with a
  // 25-second minimum cooldown.
  useEffect(() => {
    if (adsTemporarilyPaused) return;
    if (pendingAdRefreshTimerRef.current !== null) {
      window.clearTimeout(pendingAdRefreshTimerRef.current);
      pendingAdRefreshTimerRef.current = null;
    }

    const currentSessionId = activeSession?.id ?? null;
    const chatWords =
      countConversationWords(activeSession?.messages ?? []) + countWords(inputValue);

    if (!initializedAdRef.current) {
      initializedAdRef.current = true;
      trackedAdSessionIdRef.current = currentSessionId;
      sessionAdCycleRef.current = computeAdRefreshCycle(chatWords, AD_REFRESH_WORD_THRESHOLD);
      studyAdCycleRef.current = computeAdRefreshCycle(studyWordCount, AD_REFRESH_WORD_THRESHOLD);
      lastAdRefreshAtRef.current = Date.now();
      return;
    }

    if (currentSessionId !== trackedAdSessionIdRef.current) {
      trackedAdSessionIdRef.current = currentSessionId;
      sessionAdCycleRef.current = computeAdRefreshCycle(chatWords, AD_REFRESH_WORD_THRESHOLD);
    }

    const isStudyMode = workspaceView === 'study';
    const activeWords = isStudyMode ? studyWordCount : chatWords;
    const cycleRef = isStudyMode ? studyAdCycleRef : sessionAdCycleRef;

    if (!isStudyMode && streamingMessageId !== null) return;

    const evaluation = evaluateSlimStripRefresh({
      totalWords: activeWords,
      lastCycle: cycleRef.current,
      lastRefreshAtMs: lastAdRefreshAtRef.current,
      nowMs: Date.now(),
      wordThreshold: AD_REFRESH_WORD_THRESHOLD,
      cooldownMs: AD_REFRESH_COOLDOWN_MS,
    });

    if (evaluation.shouldRefresh) {
      cycleRef.current = evaluation.targetCycle;
      lastAdRefreshAtRef.current = Date.now();
      setAdRefreshSeq((seq) => seq + 1);
      return;
    }

    if (evaluation.remainingCooldownMs > 0) {
      const pendingTargetCycle = evaluation.targetCycle;
      pendingAdRefreshTimerRef.current = window.setTimeout(() => {
        pendingAdRefreshTimerRef.current = null;
        const retry = evaluateSlimStripRefresh({
          totalWords: activeWords,
          lastCycle: cycleRef.current,
          lastRefreshAtMs: lastAdRefreshAtRef.current,
          nowMs: Date.now(),
          wordThreshold: AD_REFRESH_WORD_THRESHOLD,
          cooldownMs: AD_REFRESH_COOLDOWN_MS,
        });
        if (
          retry.shouldRefresh ||
          (pendingTargetCycle > cycleRef.current &&
            Date.now() - lastAdRefreshAtRef.current >= AD_REFRESH_COOLDOWN_MS)
        ) {
          cycleRef.current = Math.max(retry.targetCycle, pendingTargetCycle);
          lastAdRefreshAtRef.current = Date.now();
          setAdRefreshSeq((seq) => seq + 1);
        }
      }, evaluation.remainingCooldownMs);
    }

    return () => {
      if (pendingAdRefreshTimerRef.current !== null) {
        window.clearTimeout(pendingAdRefreshTimerRef.current);
        pendingAdRefreshTimerRef.current = null;
      }
    };
  }, [
    activeSession?.id,
    activeSession?.messages,
    adsTemporarilyPaused,
    inputValue,
    streamingMessageId,
    studyWordCount,
    workspaceView,
  ]);

  // Universal Trigger Part 2 (Live Conversation / 3D Space / Study Hub):
  // silently refresh the single globally docked 320x50 strip every 30 seconds
  // while the user is actively using that mode (pauses when tab is hidden).
  const activeModeTimerEnabled =
    !adsTemporarilyPaused &&
    shouldRunActiveModeAdTimer({
      liveModalOpen,
      isSpaceActive,
      workspaceView,
      pageVisible,
    });

  useEffect(() => {
    if (!activeModeTimerEnabled) return;
    let timerId: number | null = null;
    let cancelled = false;

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = computeNextActiveModeDelayMs(
        lastAdRefreshAtRef.current,
        Date.now(),
        AD_ACTIVE_MODE_INTERVAL_MS,
      );
      timerId = window.setTimeout(() => {
        if (cancelled) return;
        lastAdRefreshAtRef.current = Date.now();
        setAdRefreshSeq((seq) => seq + 1);
        scheduleNext();
      }, Math.max(1000, delay));
    };

    scheduleNext();
    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [activeModeTimerEnabled]);

  // Auto-resize textarea smoothly up to max-h-32 (128px) without ugly scrollbars
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextHeight = Math.min(el.scrollHeight, 128);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > 128 ? 'auto' : 'hidden';
  }, [inputValue]);

  const handleToggleSpeak = useCallback(
    (message: ChatMessage) => {
      speakIndianTts(message.id, message.content);
    },
    [speakIndianTts],
  );

  const handleNewChat = useCallback(() => {
    abortControllerRef.current?.abort();
    handleStopSpeaking();
    setIsGenerating(false);
    setStreamingMessageId(null);
    setActiveSessionId(null);
    setWorkspaceView('chat');
    setWelcomeSpaceEnabled(true);
    setAttachments([]);
    setFileError(null);
    setSuggestionsOpen(false);
    clearVoiceError();
    suppressNextFocusSuggestionsRef.current = true;
    textareaRef.current?.focus();
  }, [clearVoiceError, handleStopSpeaking]);

  const handleSpaceChoice = useCallback(
    (sessionId: string, preference: 'keep' | 'clean') => {
      setSessions((prev) => setSessionSpacePreference(prev, sessionId, preference));
    },
    [],
  );

  const handleToggleHeaderSpace = useCallback(() => {
    if (isWelcomeActive) {
      setWelcomeSpaceEnabled((prev) => !prev);
      return;
    }
    if (!activeSession) return;
    const nextPref: 'keep' | 'clean' = isSpaceActive ? 'clean' : 'keep';
    setSessions((prev) => setSessionSpacePreference(prev, activeSession.id, nextPref));
  }, [activeSession, isSpaceActive, isWelcomeActive]);

  const handleDeleteSession = useCallback(
    (id: string) => {
      setSessions((prev) => deleteSessionById(prev, id));
      if (activeSessionId === id) {
        setActiveSessionId(null);
      }
      if (activeStudySessionId === id) {
        setActiveStudySessionId(null);
        setActiveStudySnapshot(null);
        setStudyInstanceKey((k) => k + 1);
      }
      if (activeCodeSessionId === id) {
        setActiveCodeSessionId(null);
        setActiveCodeSnapshot(null);
        setCodeInstanceKey((k) => k + 1);
      }
    },
    [activeCodeSessionId, activeSessionId, activeStudySessionId],
  );

  const handleRenameSession = useCallback((id: string, title: string) => {
    setSessions((prev) => renameSessionById(prev, id, title));
  }, []);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    setFileError(null);
    const nextItems: AttachmentItem[] = [];

    for (const file of files) {

      const isImage = file.type.startsWith('image/');
      const isText = isTextCodeFile(file.name, file.type);

      try {
        if (isImage) {
          const base64Data = await readFileAsBase64(file);
          const mimeType = file.type || 'image/png';
          nextItems.push({
            id: makeId(),
            name: file.name,
            mimeType,
            size: file.size,
            base64Data,
            previewUrl: `data:${mimeType};base64,${base64Data}`,
            kind: 'image',
          });
        } else if (isText) {
          const textContent = await file.text();
          nextItems.push({
            id: makeId(),
            name: file.name,
            mimeType: file.type || 'text/plain',
            size: file.size,
            textContent,
            kind: 'file',
          });
        } else {
          const base64Data = await readFileAsBase64(file);
          nextItems.push({
            id: makeId(),
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            base64Data,
            kind: 'file',
          });
        }
      } catch {
        setFileError(`Failed to read "${file.name}".`);
      }
    }

    if (nextItems.length > 0) {
      setAttachments((prev) => [...prev, ...nextItems]);
    }
  };

  const executePrompt = useCallback(
    async ({
      targetSessionId,
      historyMessages,
      forceImageMode = false,
      forceVideoMode = false,
      responseLength = 'medium',
      existingAssistantId,
      rewriteTarget,
      preservedGrounding,
    }: {
      targetSessionId: string;
      historyMessages: ChatMessage[];
      forceImageMode?: boolean;
      forceVideoMode?: boolean;
      responseLength?: ResponseLengthMode;
      existingAssistantId?: string;
      rewriteTarget?: {
        originalQuestion: string;
        previousAnswer: string;
      };
      preservedGrounding?: {
        isLiveSearch?: boolean;
        sources?: GroundingSource[];
        groundingMode?: GroundingVerificationMode;
      };
    }) => {
      const assistantId = existingAssistantId || makeId();
      const latestUserMessage = [...historyMessages]
        .reverse()
        .find((m) => m.role === 'user');
      const userPromptText = latestUserMessage?.content ?? '';
      const attachedImage = latestUserMessage?.attachments?.find(
        (a) => a.kind === 'image' && Boolean(a.base64Data),
      );
      const hasImageAttachment = Boolean(attachedImage);
      const isRewrite = Boolean(rewriteTarget?.previousAnswer?.trim());
      const isAnimatePhotoTask =
        !isRewrite && detectAnimatePhotoIntent(userPromptText, hasImageAttachment);
      const isImageEditTask =
        !isRewrite &&
        !isAnimatePhotoTask &&
        detectImageEditIntent(userPromptText, hasImageAttachment, forceImageMode);
      const isVideoTask =
        !isRewrite &&
        (isAnimatePhotoTask ||
          (!isImageEditTask &&
            !forceImageMode &&
            !hasImageAttachment &&
            detectVideoIntent(userPromptText, forceVideoMode)));
      const isImageTask =
        !isRewrite &&
        !isVideoTask &&
        (isImageEditTask || detectImageIntent(userPromptText, forceImageMode));
      const isRealTimeTask =
        !isRewrite && !isImageTask && !isVideoTask && detectRealTimeQuery(userPromptText);

      const rewriteStatusText =
        responseLength === 'short'
          ? '⚡ Condensing into 2–3 ultra-crisp points...'
          : responseLength === 'brief'
            ? '📖 Expanding into a step-by-step detailed guide...'
            : '⚖️ Rewriting into a balanced explanation...';

      const placeholderAssistant: ChatMessage = {
        id: assistantId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        mode: isVideoTask ? 'video' : isImageTask ? 'image' : 'chat',
        responseLength,
        isLiveSearch: isRewrite ? preservedGrounding?.isLiveSearch : isRealTimeTask,
        sources: isRewrite ? preservedGrounding?.sources : undefined,
        groundingMode: isRewrite ? preservedGrounding?.groundingMode : undefined,
        liveStatusText: isRewrite
          ? rewriteStatusText
          : isRealTimeTask
            ? '🌐 Searching live web for latest verified info...'
            : undefined,
      };

      setSessions((prev) =>
        upsertMessageInSessions(prev, targetSessionId, placeholderAssistant),
      );
      setIsGenerating(true);
      setStreamingMessageId(assistantId);

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        if (isVideoTask) {
          const cleanTopic =
            cleanExactVideoPrompt(userPromptText) ||
            userPromptText.trim() ||
            'Cinematic glowing cosmic horizon with smooth motion';

          let enhancedVideoPrompt = cleanTopic;
          let videoAspectRatio: '16:9' | '9:16' =
            resolveMediaAspectRatio(userPromptText || cleanTopic, '16:9') === '9:16'
              ? '9:16'
              : '16:9';
          const videoNegativePrompt = DEFAULT_MEDIA_NEGATIVE_PROMPT;
          const refPhotoDataUrl = attachedImage?.base64Data
            ? attachedImage.base64Data.startsWith('data:image/')
              ? attachedImage.base64Data
              : `data:${attachedImage.mimeType || 'image/png'};base64,${attachedImage.base64Data}`
            : attachedImage?.previewUrl || '';

          setSessions((prev) =>
            upsertMessageInSessions(prev, targetSessionId, {
              ...placeholderAssistant,
              mode: 'video',
              enhancedPrompt: enhancedVideoPrompt,
              aspectRatio: videoAspectRatio,
              negativePrompt: videoNegativePrompt,
              videoProgressText: 'Vortex Cinema Engine is rendering your animation...',
            }),
          );

          try {
            const payload: Record<string, unknown> = {
              prompt: userPromptText || cleanTopic,
              aspectRatio: videoAspectRatio,
            };
            if (refPhotoDataUrl) {
              payload.input_image_0 = refPhotoDataUrl;
            }

            const res = await fetch('/api/chat-video', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload),
              signal: controller.signal,
            });

            if (res.ok) {
              const json = (await res.json()) as {
                kind?: 'cinema_canvas' | 'mp4' | 'photo_animation' | 'procedural';
                cinemaScene?: CinemaSceneSpec;
                videoUrl?: string;
                animatedPhotoUrl?: string;
                animatedPhotoMotion?: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'orbit';
                proceduralVideo?: ProceduralVideoSpec;
                enhancedPrompt?: string;
                aspectRatio?: '16:9' | '9:16';
                engineLabel?: string;
              };

              if (json.enhancedPrompt?.trim()) enhancedVideoPrompt = json.enhancedPrompt.trim();
              if (json.aspectRatio === '9:16' || json.aspectRatio === '16:9') {
                videoAspectRatio = json.aspectRatio;
              }

              if (json.kind === 'cinema_canvas' && json.cinemaScene?.code) {
                const scene = json.cinemaScene;
                const fallbackSpec = json.proceduralVideo;
                setSessions((prev) =>
                  upsertMessageInSessions(prev, targetSessionId, {
                    ...placeholderAssistant,
                    mode: 'video',
                    cinemaScene: {
                      ...scene,
                      aspectRatio: scene.aspectRatio || videoAspectRatio,
                    },
                    proceduralVideo: fallbackSpec
                      ? {
                          ...fallbackSpec,
                          aspectRatio: fallbackSpec.aspectRatio || videoAspectRatio,
                          negativePrompt: fallbackSpec.negativePrompt || videoNegativePrompt,
                        }
                      : undefined,
                    enhancedPrompt: enhancedVideoPrompt,
                    aspectRatio: scene.aspectRatio || videoAspectRatio,
                    imageSeed: scene.seed,
                    videoEngineLabel: json.engineLabel || 'Vortex Cinema Engine',
                    videoProgressText: undefined,
                    content: '',
                  }),
                );
                return;
              }

              if (json.kind === 'mp4' && json.videoUrl) {
                setSessions((prev) =>
                  upsertMessageInSessions(prev, targetSessionId, {
                    ...placeholderAssistant,
                    mode: 'video',
                    generatedVideoUrl: json.videoUrl,
                    enhancedPrompt: enhancedVideoPrompt,
                    aspectRatio: videoAspectRatio,
                    videoEngineLabel: json.engineLabel || 'Vortex Cinema Engine',
                    videoProgressText: undefined,
                    content: '',
                  }),
                );
                return;
              }

              if (json.kind === 'photo_animation' && json.animatedPhotoUrl) {
                setSessions((prev) =>
                  upsertMessageInSessions(prev, targetSessionId, {
                    ...placeholderAssistant,
                    mode: 'video',
                    animatedPhotoUrl: json.animatedPhotoUrl,
                    animatedPhotoMotion: json.animatedPhotoMotion || 'zoom_in',
                    enhancedPrompt: enhancedVideoPrompt,
                    aspectRatio: videoAspectRatio,
                    videoEngineLabel: json.engineLabel || 'Vortex Cinema Engine',
                    videoProgressText: undefined,
                    content: '',
                  }),
                );
                return;
              }

              const spec = json.proceduralVideo;
              if (spec) {
                setSessions((prev) =>
                  upsertMessageInSessions(prev, targetSessionId, {
                    ...placeholderAssistant,
                    mode: 'video',
                    proceduralVideo: {
                      ...spec,
                      aspectRatio: spec.aspectRatio || videoAspectRatio,
                      negativePrompt: spec.negativePrompt || videoNegativePrompt,
                    },
                    enhancedPrompt: enhancedVideoPrompt,
                    aspectRatio: spec.aspectRatio || videoAspectRatio,
                    imageSeed: spec.seed,
                    videoEngineLabel: json.engineLabel || 'Vortex Cinema Engine',
                    videoProgressText: undefined,
                    content: '',
                  }),
                );
                return;
              }
            }
          } catch (err) {
            if ((err as Error)?.name === 'AbortError') {
              throw err;
            }
          }

          // Graceful local fallback keeps animations playable even on transient disconnects
          if (refPhotoDataUrl) {
            setSessions((prev) =>
              upsertMessageInSessions(prev, targetSessionId, {
                ...placeholderAssistant,
                mode: 'video',
                animatedPhotoUrl: refPhotoDataUrl,
                animatedPhotoMotion: 'zoom_in',
                enhancedPrompt: enhancedVideoPrompt,
                aspectRatio: videoAspectRatio,
                videoEngineLabel: 'Vortex Cinema Engine',
                videoProgressText: undefined,
                content: '',
              }),
            );
            return;
          }

          const fallbackSpec: ProceduralVideoSpec = buildFallbackProceduralVideoSpec(
            cleanTopic,
            Date.now(),
            videoAspectRatio,
          );
          setSessions((prev) =>
            upsertMessageInSessions(prev, targetSessionId, {
              ...placeholderAssistant,
              mode: 'video',
              enhancedPrompt: enhancedVideoPrompt,
              aspectRatio: fallbackSpec.aspectRatio || videoAspectRatio,
              negativePrompt: fallbackSpec.negativePrompt || videoNegativePrompt,
              proceduralVideo: fallbackSpec,
              imageSeed: fallbackSpec.seed,
              videoEngineLabel: 'Vortex Cinema Engine',
              videoProgressText: undefined,
              content: '',
            }),
          );
          return;
        }

        if (isImageTask) {
          const rawImagePrompt =
            userPromptText.trim() ||
            (isImageEditTask
              ? 'Enhance lighting and sharpen photographic detail'
              : 'Futuristic cosmic artwork');
          const imageAspectRatio: MediaAspectRatio = resolveMediaAspectRatio(
            rawImagePrompt,
            '1:1',
          );
          const imageNegativePrompt = DEFAULT_MEDIA_NEGATIVE_PROMPT;
          const imageSeed = generateImageSeed();
          const imageAttachments = (latestUserMessage?.attachments ?? []).filter(
            (a) => a.kind === 'image' && Boolean(a.base64Data || a.previewUrl),
          );
          const toDataUrl = (att: AttachmentItem): string => {
            if (att.base64Data) {
              return att.base64Data.startsWith('data:image/')
                ? att.base64Data
                : `data:${att.mimeType || 'image/png'};base64,${att.base64Data}`;
            }
            return att.previewUrl || '';
          };
          const refDataUrls = imageAttachments.map(toDataUrl).filter(Boolean).slice(0, 2);
          const isPicToPic = refDataUrls.length > 0;

          setSessions((prev) =>
            upsertMessageInSessions(prev, targetSessionId, {
              ...placeholderAssistant,
              mode: 'image',
              enhancedPrompt: rawImagePrompt,
              aspectRatio: imageAspectRatio,
              negativePrompt: imageNegativePrompt,
              imageProgressText: isPicToPic
                ? 'Editing photo with Vortex Vision Engine…'
                : 'Creating HD image with Vortex Vision Engine…',
            }),
          );

          try {
            const chatImageBody: Record<string, unknown> = {
              prompt: rawImagePrompt,
              mode: isPicToPic ? 'edit' : 'generate',
              aspectRatio: imageAspectRatio,
              enhancePrompt: true,
            };
            if (refDataUrls[0]) chatImageBody.input_image_0 = refDataUrls[0];
            if (refDataUrls[1]) chatImageBody.input_image_1 = refDataUrls[1];

            const imgRes = await fetch('/api/chat-image', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(chatImageBody),
              signal: controller.signal,
            });
            const imgJson = (await imgRes.json().catch(() => ({}))) as {
              imageUrl?: string;
              enhancedPrompt?: string;
              error?: string;
            };

            if (imgRes.ok && imgJson.imageUrl) {
              setSessions((prev) =>
                upsertMessageInSessions(prev, targetSessionId, {
                  ...placeholderAssistant,
                  mode: 'image',
                  enhancedPrompt: imgJson.enhancedPrompt || rawImagePrompt,
                  negativePrompt: imageNegativePrompt,
                  aspectRatio: imageAspectRatio,
                  imageSeed,
                  imageEngine: 'flux',
                  imageProgressText: undefined,
                  generatedImageUrl: imgJson.imageUrl,
                  originalImageUrl: isPicToPic ? refDataUrls[0] : undefined,
                  content: '',
                }),
              );
              return;
            }

            setSessions((prev) =>
              upsertMessageInSessions(prev, targetSessionId, {
                ...placeholderAssistant,
                mode: 'image',
                isError: true,
                imageProgressText: undefined,
                content:
                  imgJson.error ||
                  'Vortex Vision Engine is temporarily busy. Please try again in a moment.',
              }),
            );
            return;
          } catch (err) {
            if ((err as Error)?.name === 'AbortError') {
              throw err;
            }
            setSessions((prev) =>
              upsertMessageInSessions(prev, targetSessionId, {
                ...placeholderAssistant,
                mode: 'image',
                isError: true,
                imageProgressText: undefined,
                content:
                  'Could not reach Vortex Vision Engine right now. Please retry in a moment.',
              }),
            );
            return;
          }
        }

        const payloadMessages = trimChatContext(historyMessages, MAX_CONTEXT_MESSAGES).map((m) => ({
          role: m.role,
          content: m.content,
          attachments: m.attachments,
        }));

        const clientTimeZone =
          typeof Intl !== 'undefined'
            ? Intl.DateTimeFormat().resolvedOptions().timeZone
            : undefined;

        const maxChatTries = 1 + MAX_SILENT_RETRIES_PER_MODEL;
        for (let chatTry = 0; chatTry < maxChatTries; chatTry++) {
          if (controller.signal.aborted) {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            throw abortErr;
          }

          if (chatTry > 0) {
            const waitMs = computeExponentialBackoffMs(chatTry, 650, 3500);
            await new Promise<void>((resolve, reject) => {
              const t = window.setTimeout(() => {
                controller.signal.removeEventListener('abort', onAbort);
                resolve();
              }, waitMs);
              const onAbort = () => {
                window.clearTimeout(t);
                const abortErr = new Error('Aborted');
                abortErr.name = 'AbortError';
                reject(abortErr);
              };
              controller.signal.addEventListener('abort', onAbort, { once: true });
            });
          }

          let accumulatedText = '';
          let accumulatedSources = placeholderAssistant.sources ?? [];
          let liveStatusText = placeholderAssistant.liveStatusText;
          let groundingMode = placeholderAssistant.groundingMode;
          let rafId: number | null = null;

          const flushMessageUpdate = () => {
            if (rafId !== null) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
            setSessions((prev) =>
              upsertMessageInSessions(prev, targetSessionId, {
                ...placeholderAssistant,
                content: accumulatedText,
                liveStatusText,
                groundingMode,
                sources: accumulatedSources.length > 0 ? accumulatedSources : undefined,
              }),
            );
          };

          const scheduleDeltaFlush = () => {
            if (rafId !== null) return;
            rafId = requestAnimationFrame(() => {
              rafId = null;
              setSessions((prev) =>
                upsertMessageInSessions(prev, targetSessionId, {
                  ...placeholderAssistant,
                  content: accumulatedText,
                  liveStatusText,
                  groundingMode,
                  sources: accumulatedSources.length > 0 ? accumulatedSources : undefined,
                }),
              );
            });
          };

          try {
            const res = await fetchWithAutoRetry(
              '/api/chat',
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  messages: payloadMessages,
                  webSearchEnabled,
                  forceLiveSearch: isRealTimeTask,
                  clientDateTime: new Date().toLocaleString(),
                  clientTimeZone,
                  responseLength,
                  rewriteTarget,
                }),
                signal: controller.signal,
              },
              { maxRetries: 1, baseDelayMs: 500, timeoutMs: 45000 },
            );

            if (!res.ok) {
              const errJson = (await res.json().catch(() => ({}))) as { error?: string };
              const httpErr = new Error(errJson.error || `Request failed with status ${res.status}.`);
              (httpErr as { status?: number }).status = res.status;
              throw httpErr;
            }

            if (!res.body) {
              throw new Error('Streaming response body was empty.');
            }

            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let sseRemainder = '';

            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              const chunkStr = decoder.decode(value, { stream: true });
              const parsed = parseSseBuffer(chunkStr, sseRemainder);
              sseRemainder = parsed.remainder;

              for (const ev of parsed.events) {
                if (ev.type === 'status' && ev.text) {
                  liveStatusText = ev.text;
                  flushMessageUpdate();
                } else if (ev.type === 'delta' && ev.text) {
                  accumulatedText += ev.text;
                  scheduleDeltaFlush();
                } else if (ev.type === 'sources' && ev.sources) {
                  const merged = mergeGroundingSources(accumulatedSources, ev.sources);
                  accumulatedSources = filterRelevantSources(userPromptText, merged, true, 3);
                  flushMessageUpdate();
                } else if (ev.type === 'verification' && ev.groundingMode) {
                  groundingMode = ev.groundingMode;
                  flushMessageUpdate();
                } else if (ev.type === 'error') {
                  throw new Error(ev.error || 'Vortex response stream interrupted.');
                }
              }
            }

            flushMessageUpdate();
            break;
          } catch (streamErr) {
            if (rafId !== null) {
              cancelAnimationFrame(rafId);
              rafId = null;
            }
            if ((streamErr as Error)?.name === 'AbortError' || controller.signal.aborted) {
              throw streamErr;
            }
            // Retry silently if no partial output was shown yet and retries remain
            const isLastAttempt = chatTry >= maxChatTries - 1;
            const status = (streamErr as { status?: number })?.status;
            const isAuthClientErr = typeof status === 'number' && status >= 400 && status < 500 && status !== 408 && status !== 429;
            if (isLastAttempt || isAuthClientErr || accumulatedText.trim().length > 0) {
              if (accumulatedText.trim().length > 0) {
                flushMessageUpdate();
                break;
              }
              throw streamErr;
            }
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') {
          return;
        }
        const rawMessage =
          err instanceof Error ? err.message : 'Unable to reach Vortex AI server.';
        const message = toFriendlyClientErrorMessage(rawMessage);
        setSessions((prev) =>
          upsertMessageInSessions(prev, targetSessionId, {
            ...placeholderAssistant,
            content: message,
            isError: true,
          }),
        );
      } finally {
        setIsGenerating(false);
        setStreamingMessageId(null);
        abortControllerRef.current = null;
      }
    },
    [webSearchEnabled],
  );

  const handleSend = useCallback(
    async (overridePrompt?: string) => {
      if (isGenerating) return;
      const text = (overridePrompt ?? inputValue).trim();
      const activeAttachments = overridePrompt ? [] : attachments;

      if (!text && activeAttachments.length === 0) return;

      if (isListening) {
        stopListening();
      }
      clearVoiceError();
      setFileError(null);
      setSuggestionsOpen(false);

      const finalPrompt =
        text || 'Please analyze the attached file(s) and explain clearly.';

      // Handle explicit text replies ("yes"/"haan"/"keep it" or "no"/"nahi"/"off") to the first-message prompt
      if (
        !overridePrompt &&
        activeSession &&
        showFirstReplySpacePrompt &&
        activeAttachments.length === 0
      ) {
        const spaceReply = detectSpacePreferenceReply(finalPrompt);
        if (spaceReply) {
          const userMsg: ChatMessage = {
            id: makeId(),
            role: 'user',
            content: finalPrompt,
            createdAt: Date.now(),
          };
          const confirmMsg: ChatMessage = {
            id: makeId(),
            role: 'assistant',
            content:
              spaceReply === 'keep'
                ? '✨ Got it! Keeping the **3D Solar System** active behind frosted-glass chat cards. Ask anything else anytime!'
                : '📖 Switched to **Clean Dark Mode** for calm, distraction-free reading. You can re-enable **3D Space** anytime from the top header toggle.',
            createdAt: Date.now() + 1,
            mode: 'chat',
          };
          setSessions((prev) => {
            const withUser = upsertMessageInSessions(prev, activeSession.id, userMsg);
            const withConfirm = upsertMessageInSessions(withUser, activeSession.id, confirmMsg);
            return setSessionSpacePreference(withConfirm, activeSession.id, spaceReply);
          });
          setInputValue('');
          return;
        }
      }

      let sessionId = activeSessionId;
      let baseMessages: ChatMessage[] = activeSession?.messages ?? [];

      if (!sessionId) {
        sessionId = makeId();
        const created = createNewSession(
          sessionId,
          'New Vortex Chat',
          Date.now(),
          welcomeSpaceEnabled ? 'undecided' : 'clean',
        );
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(sessionId);
        baseMessages = [];
      }

      const userMessage: ChatMessage = {
        id: makeId(),
        role: 'user',
        content: finalPrompt,
        createdAt: Date.now(),
        attachments: activeAttachments.length > 0 ? activeAttachments : undefined,
      };

      const nextHistory = [...baseMessages, userMessage];
      setSessions((prev) => {
        const updated = upsertMessageInSessions(prev, sessionId!, userMessage);
        if (baseMessages.length > 0 && activeSession?.spacePreference === 'undecided') {
          return setSessionSpacePreference(updated, sessionId!, 'keep');
        }
        return updated;
      });

      if (!overridePrompt) {
        setInputValue('');
        setAttachments([]);
      }

      const lastUserText = finalPrompt;
      const hasAttachedImg = activeAttachments.some(
        (a) => a.kind === 'image' && Boolean(a.base64Data),
      );
      const studioImageOn = !overridePrompt && imageStudioEnabled;
      const studioVideoOn = !overridePrompt && videoStudioEnabled;
      const autoAnimatePhoto = detectAnimatePhotoIntent(lastUserText, hasAttachedImg);
      const autoImageEdit =
        !autoAnimatePhoto && detectImageEditIntent(lastUserText, hasAttachedImg, studioImageOn);
      const autoVideo =
        autoAnimatePhoto ||
        (!autoImageEdit &&
          !studioImageOn &&
          !hasAttachedImg &&
          detectVideoIntent(lastUserText, studioVideoOn));
      const autoImage =
        !autoVideo &&
        (autoImageEdit || detectImageIntent(lastUserText, studioImageOn));

      await executePrompt({
        targetSessionId: sessionId,
        historyMessages: nextHistory,
        forceImageMode: autoImage,
        forceVideoMode: autoVideo,
      });
    },
    [
      activeSession,
      activeSessionId,
      attachments,
      clearVoiceError,
      executePrompt,
      imageStudioEnabled,
      inputValue,
      isGenerating,
      isListening,
      showFirstReplySpacePrompt,
      stopListening,
      videoStudioEnabled,
      welcomeSpaceEnabled,
    ],
  );

  const handleRegenerate = useCallback(
    async (assistantMessageId: string) => {
      if (isGenerating || !activeSession) return;
      const idx = activeSession.messages.findIndex((m) => m.id === assistantMessageId);
      if (idx <= 0) return;

      const targetAssistantMsg = activeSession.messages[idx];

      // Find nearest preceding user message
      let userIdx = idx - 1;
      while (userIdx >= 0 && activeSession.messages[userIdx].role !== 'user') {
        userIdx--;
      }
      if (userIdx < 0) return;

      const trimmedHistory = activeSession.messages.slice(0, userIdx + 1);

      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSession.id ? { ...s, messages: trimmedHistory } : s,
        ),
      );

      await executePrompt({
        targetSessionId: activeSession.id,
        historyMessages: trimmedHistory,
        forceImageMode: targetAssistantMsg?.mode === 'image',
        forceVideoMode: targetAssistantMsg?.mode === 'video',
        responseLength: targetAssistantMsg?.responseLength ?? 'medium',
      });
    },
    [activeSession, executePrompt, isGenerating],
  );

  const handleChangeResponseLength = useCallback(
    async (assistantMsg: ChatMessage, targetLength: ResponseLengthMode) => {
      if (isGenerating || !activeSession || !assistantMsg.content.trim()) return;
      const idx = activeSession.messages.findIndex((m) => m.id === assistantMsg.id);
      if (idx <= 0) return;

      let userIdx = idx - 1;
      while (userIdx >= 0 && activeSession.messages[userIdx].role !== 'user') {
        userIdx--;
      }
      if (userIdx < 0) return;

      const precedingUserMsg = activeSession.messages[userIdx];
      const historyUpToQuestion = activeSession.messages.slice(0, userIdx + 1);

      if (speakingMessageId === assistantMsg.id) {
        handleStopSpeaking();
      }

      await executePrompt({
        targetSessionId: activeSession.id,
        historyMessages: historyUpToQuestion,
        responseLength: targetLength,
        existingAssistantId: assistantMsg.id,
        rewriteTarget: {
          originalQuestion: precedingUserMsg.content,
          previousAnswer: assistantMsg.content,
        },
        preservedGrounding: {
          isLiveSearch: assistantMsg.isLiveSearch,
          sources: assistantMsg.sources,
          groundingMode: assistantMsg.groundingMode,
        },
      });
    },
    [activeSession, executePrompt, handleStopSpeaking, isGenerating, speakingMessageId],
  );

  const handleSelectStarter = useCallback(
    (card: StarterCard) => {
      void handleSend(card.prompt);
    },
    [handleSend],
  );

  const handleStopGeneration = () => {
    abortControllerRef.current?.abort();
    setIsGenerating(false);
    setStreamingMessageId(null);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handleCloseMobileSidebar = useCallback(() => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  }, []);

  const handleToggleCollapseSidebar = useCallback(() => {
    setSidebarOpen(false);
  }, []);

  const handleSelectWorkspace = useCallback(
    (nextView: WorkspaceView) => {
      if (nextView === 'study' || nextView === 'code' || nextView === 'apps') {
        handleStopSpeaking();
      }
      setWorkspaceView(nextView);
    },
    [handleStopSpeaking],
  );

  const handleTriggerCodeAdRefresh = useCallback(() => {
    if (adsTemporarilyPaused) return;
    const now = Date.now();
    if (!isAdRefreshAllowed(lastAdRefreshAtRef.current, now, AD_REFRESH_COOLDOWN_MS)) {
      return;
    }
    lastAdRefreshAtRef.current = now;
    setAdRefreshSeq((seq) => seq + 1);
  }, [adsTemporarilyPaused]);

  const handleStudySnapshotChange = useCallback(
    (studySessionId: string, snapshot: StudySessionSnapshot) => {
      setSessions((prev) =>
        upsertStudySessionInList(prev, { sessionId: studySessionId, snapshot }),
      );
      setActiveStudySessionId(studySessionId);
      setActiveSessionId(studySessionId);
    },
    [],
  );

  const handleCodeSnapshotChange = useCallback(
    (codeSessionId: string, snapshot: CodeSessionSnapshot) => {
      setSessions((prev) =>
        upsertCodeSessionInList(prev, { sessionId: codeSessionId, snapshot }),
      );
      setActiveCodeSessionId(codeSessionId);
      setActiveSessionId(codeSessionId);
    },
    [],
  );

  const handleAppSnapshotChange = useCallback(
    (appSessionId: string, snapshot: AppBuilderSessionSnapshot) => {
      setSessions((prev) =>
        upsertAppSessionInList(prev, { sessionId: appSessionId, snapshot }),
      );
      setActiveAppSessionId(appSessionId);
      setActiveSessionId(appSessionId);
    },
    [],
  );

  const handleStartNewStudySession = useCallback(() => {
    handleStopSpeaking();
    setActiveStudySessionId(null);
    setActiveStudySnapshot(null);
    setActiveSessionId(null);
    setStudyInstanceKey((k) => k + 1);
    setWorkspaceView('study');
  }, [handleStopSpeaking]);

  const handleStartNewCodeSession = useCallback(() => {
    handleStopSpeaking();
    setActiveCodeSessionId(null);
    setActiveCodeSnapshot(null);
    setActiveSessionId(null);
    setCodeInstanceKey((k) => k + 1);
    setWorkspaceView('code');
  }, [handleStopSpeaking]);

  const handleStartNewAppSession = useCallback(() => {
    handleStopSpeaking();
    setActiveAppSessionId(null);
    setActiveAppSnapshot(null);
    setActiveSessionId(null);
    setAppInstanceKey((k) => k + 1);
    setWorkspaceView('apps');
  }, [handleStopSpeaking]);

  const handleSelectSession = useCallback(
    (id: string) => {
      handleStopSpeaking();
      const target = sessions.find((s) => s.id === id);
      setActiveSessionId(id);
      if (target?.kind === 'study' && target.studySnapshot) {
        setActiveStudySessionId(id);
        setActiveStudySnapshot(target.studySnapshot);
        setStudyInstanceKey((k) => k + 1);
        setWorkspaceView('study');
      } else if (target?.kind === 'code' && target.codeSnapshot) {
        setActiveCodeSessionId(id);
        setActiveCodeSnapshot(target.codeSnapshot);
        setCodeInstanceKey((k) => k + 1);
        setWorkspaceView('code');
      } else if (target?.kind === 'app' && target.appSnapshot) {
        setActiveAppSessionId(id);
        setActiveAppSnapshot(target.appSnapshot);
        setAppInstanceKey((k) => k + 1);
        setWorkspaceView('apps');
      } else {
        setWorkspaceView('chat');
      }
    },
    [handleStopSpeaking, sessions],
  );

  const handleCloseLiveModal = useCallback(() => {
    setLiveModalOpen(false);
  }, []);

  const handleAuthenticated = useCallback((session: VortexAuthSession) => {
    const cleanEmail = session.email.trim().toLowerCase();
    if (!cleanEmail || cleanEmail === 'guest@vortex.local' || cleanEmail === 'guest@vortex.ai') {
      return;
    }
    setAuthSession({
      ...session,
      email: cleanEmail,
    });
  }, []);

  const handleLogout = useCallback(() => {
    handleStopSpeaking();
    setLiveModalOpen(false);
    clearStoredSession();
    setAuthSession(null);
  }, [handleStopSpeaking]);

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#070709] text-neutral-100">
      {/* Global Top Dock: auto-managed by adSlots pause window */}
      {!adsTemporarilyPaused && (
        <ModuleErrorBoundary
          name="Top Banner"
          silent
          fallback={
            <div className="h-[50px] min-h-[50px] w-full shrink-0 border-b border-[#1e293b] bg-[#0B0B10]" />
          }
        >
          <AdsterraSlimStrip refreshCycle={adRefreshSeq} />
        </ModuleErrorBoundary>
      )}

      {/* Main Application Body below the global slim top dock */}
      <div className="relative flex min-h-0 flex-1 w-full overflow-hidden">
      {/* Clean static obsidian (#09090C) surface for Clean Dark Mode */}
      <div
        data-testid="chat-obsidian-backdrop"
        aria-hidden="true"
        className="vortex-chat-ambient pointer-events-none absolute inset-0 z-0"
      />

      {/* 3D Solar System Canvas (lazy-loaded & paused in Clean Dark Mode or Live call) */}
      <ModuleErrorBoundary name="3D Space" silent>
        <Suspense fallback={null}>
          <GalaxyBackground
            isActive={(!authSession || isSpaceActive) && !liveModalOpen && workspaceView !== 'apps'}
          />
        </Suspense>
      </ModuleErrorBoundary>

      {!authSession ? (
        <ModuleErrorBoundary name="Login">
          <AuthScreen onAuthenticated={handleAuthenticated} />
        </ModuleErrorBoundary>
      ) : (
        <>
      {/* Collapsible ChatGPT-Style Sidebar */}
      <ModuleErrorBoundary name="Sidebar" silent>
        <Sidebar
          sessions={sessions}
          activeSessionId={activeSessionId}
          activeWorkspace={workspaceView}
          isOpen={sidebarOpen}
          userSession={authSession}
          onLogout={handleLogout}
          onCloseMobile={handleCloseMobileSidebar}
          onToggleCollapse={handleToggleCollapseSidebar}
          onSelectWorkspace={handleSelectWorkspace}
          onNewChat={handleNewChat}
          onSelectSession={handleSelectSession}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
        />
      </ModuleErrorBoundary>

      {/* Main Chat Workspace */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="vortex-glass-subtle relative z-30 flex items-center justify-between gap-2 border-b border-white/10 px-3 py-3 sm:gap-4 sm:px-6">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className={`inline-flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-[#16161C] text-neutral-200 transition-all hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/20 hover:text-sky-200 hover:shadow-[0_0_16px_rgba(59,130,246,0.3)] focus-visible:outline-2 focus-visible:outline-sky-400 ${
                sidebarOpen ? 'md:hidden' : ''
              }`}
            >
              <Menu className="h-5 w-5" />
            </button>
            <span
              className={`truncate font-[var(--font-display)] text-base sm:text-lg font-semibold tracking-tight text-[#CFD4DE] whitespace-nowrap ${
                sidebarOpen ? 'md:hidden' : ''
              }`}
            >
              Vortex
            </span>
            {workspaceView === 'study' ? (
              <span className="hidden md:block truncate text-sm font-medium text-neutral-200 max-w-[320px]">
                {activeSession?.kind === 'study' ? activeSession.title : 'Study Hub'}
              </span>
            ) : workspaceView === 'code' ? (
              <span className="hidden md:block truncate text-sm font-medium text-neutral-200 max-w-[320px]">
                {activeSession?.kind === 'code' ? activeSession.title : 'Vortex Code'}
              </span>
            ) : workspaceView === 'apps' ? (
              <span className="hidden md:block truncate text-sm font-medium text-neutral-200 max-w-[320px]">
                {activeSession?.kind === 'app' ? activeSession.title : 'App Generator'}
              </span>
            ) : activeSession ? (
              <span className="hidden md:block truncate text-sm font-medium text-neutral-300 max-w-[320px]">
                {activeSession.title}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick UI Sound Mute / Unmute Toggle */}
            <button
              type="button"
              data-testid="ui-sound-toggle"
              aria-pressed={!uiSoundsMuted}
              aria-label={uiSoundsMuted ? 'Unmute UI tap sounds' : 'Mute UI tap sounds'}
              title={uiSoundsMuted ? 'Unmute tap sounds' : 'Mute tap sounds'}
              onClick={() => {
                setUiSoundsMuted((prev) => {
                  const next = !prev;
                  if (!next) {
                    setUiSoundsMutedRuntime(false);
                    playUiSound('tap', { ignoreMute: true });
                  }
                  return next;
                });
              }}
              className={`inline-flex h-9 w-9 items-center justify-center rounded-full border transition-all shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                uiSoundsMuted
                  ? 'border-white/12 bg-[#16161C] text-neutral-400 hover:border-white/25 hover:text-neutral-200'
                  : 'border-[#3B82F6]/45 bg-[#2563EB]/16 text-sky-200 hover:border-sky-400/70 hover:bg-[#2563EB]/28 hover:text-white'
              }`}
            >
              {uiSoundsMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>

            {/* Quick-Toggle Pill for 3D Solar System vs Clean Dark Mode */}
            <button
              type="button"
              data-testid="header-space-toggle"
              aria-pressed={isSpaceActive}
              onClick={handleToggleHeaderSpace}
              className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 sm:px-3 text-xs font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                isSpaceActive
                  ? 'border-[#3B82F6]/65 bg-[#2563EB]/22 text-sky-100 shadow-[0_0_16px_rgba(37,99,235,0.3)] hover:bg-[#2563EB]/32 hover:border-sky-400/80 hover:shadow-[0_0_22px_rgba(59,130,246,0.45)]'
                  : 'border-white/14 bg-[#16161C] text-neutral-300 hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/16 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]'
              }`}
            >
              <span>🌌 3D Space: {isSpaceActive ? 'ON' : 'OFF'}</span>
            </button>
          </div>
        </header>

        {/* Scrollable Chat Viewport, Welcome Screen, or Lazy Study Hub */}
        <main className="vortex-scroll flex-1 overflow-y-auto px-3 sm:px-6">
          {workspaceView === 'study' ? (
            <ModuleErrorBoundary name="Study Hub" resetKeys={[workspaceView]}>
              <Suspense
                fallback={
                  <div className="mx-auto flex min-h-[320px] max-w-4xl flex-col items-center justify-center gap-3 py-12 text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
                    <p className="text-sm font-medium text-neutral-300">
                      Opening Vortex Study Hub…
                    </p>
                  </div>
                }
              >
                <StudyHub
                  key={studyInstanceKey}
                  sessionId={activeStudySessionId}
                  initialSnapshot={activeStudySnapshot}
                  onSessionSnapshotChange={handleStudySnapshotChange}
                  onStartNewStudySession={handleStartNewStudySession}
                  onTotalWordsChange={setStudyWordCount}
                />
              </Suspense>
            </ModuleErrorBoundary>
          ) : workspaceView === 'code' ? (
            <ModuleErrorBoundary name="Vortex Code" resetKeys={[workspaceView]}>
              <Suspense
                fallback={
                  <div className="mx-auto flex min-h-[320px] max-w-4xl flex-col items-center justify-center gap-3 py-12 text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
                    <p className="text-sm font-medium text-neutral-300">
                      Opening Vortex Code…
                    </p>
                  </div>
                }
              >
                <VortexCodeHub
                  key={codeInstanceKey}
                  sessionId={activeCodeSessionId}
                  initialSnapshot={activeCodeSnapshot}
                  onSessionSnapshotChange={handleCodeSnapshotChange}
                  onStartNewCodeSession={handleStartNewCodeSession}
                  onTriggerAdRefresh={handleTriggerCodeAdRefresh}
                />
              </Suspense>
            </ModuleErrorBoundary>
          ) : workspaceView === 'apps' ? (
            <ModuleErrorBoundary name="App Generator" resetKeys={[workspaceView]}>
              <Suspense
                fallback={
                  <div className="mx-auto flex min-h-[320px] max-w-4xl flex-col items-center justify-center gap-3 py-12 text-center">
                    <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
                    <p className="text-sm font-medium text-neutral-300">
                      Opening App Studio…
                    </p>
                  </div>
                }
              >
                <AppGeneratorHub
                  key={appInstanceKey}
                  sessionId={activeAppSessionId}
                  initialSnapshot={activeAppSnapshot}
                  onSessionSnapshotChange={handleAppSnapshotChange}
                  onStartNewAppSession={handleStartNewAppSession}
                  onTriggerAdRefresh={handleTriggerCodeAdRefresh}
                />
              </Suspense>
            </ModuleErrorBoundary>
          ) : !activeSession || activeSession.messages.length === 0 ? (
            <div className="flex min-h-full items-center justify-center">
              <WelcomeScreen />
            </div>
          ) : (
            <ModuleErrorBoundary name="Vortex Chat" resetKeys={[activeSession.id]}>
              <ChatMessageList
                sessionId={activeSession.id}
                messages={activeSession.messages}
                streamingMessageId={streamingMessageId}
                speakingMessageId={speakingMessageId}
                isSpaceActive={isSpaceActive}
                isGenerating={isGenerating}
                showFirstReplySpacePrompt={showFirstReplySpacePrompt}
                firstAssistantMessageId={firstAssistantMessage?.id ?? null}
                messagesEndRef={messagesEndRef}
                onToggleSpeak={handleToggleSpeak}
                onRegenerate={handleRegenerate}
                onChangeResponseLength={handleChangeResponseLength}
                onSpaceChoice={handleSpaceChoice}
              />
            </ModuleErrorBoundary>
          )}
        </main>

        {/* Composer Input Bar (Clean Single-Row ChatGPT Style) */}
        {workspaceView === 'chat' && (
        <footer className="px-2.5 pb-4 pt-2 sm:px-6 sm:pb-6">
          <div ref={composerAreaRef} className="mx-auto max-w-4xl">
            <AnimatePresence>
              {isWelcomeActive && suggestionsOpen && (
                <motion.div
                  key="prompt-suggestions-tray"
                  data-testid="prompt-suggestions-tray"
                  initial={{ opacity: 0, y: 12, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.985 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="mb-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                >
                  {STARTER_CARDS.map((card, idx) => {
                    const words = card.label.split(' ');
                    const lastChunk = words.length > 2 ? words.slice(-2).join(' ') : card.label;
                    const prefix = words.length > 2 ? `${words.slice(0, -2).join(' ')} ` : '';
                    return (
                      <motion.button
                        key={card.id}
                        type="button"
                        data-testid={`suggestion-card-${card.id}`}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.03 * idx, duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        onClick={() => handleSelectStarter(card)}
                        className="vortex-glass-subtle group relative flex min-h-[54px] items-center rounded-2xl border border-white/10 bg-[#141419]/92 px-3.5 py-2.5 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#3B82F6]/55 hover:bg-[#191922] hover:shadow-[0_0_20px_rgba(37,99,235,0.2)] focus-visible:outline-2 focus-visible:outline-sky-400"
                      >
                        <span className="text-xs sm:text-sm font-medium leading-snug text-neutral-200 transition-colors group-hover:text-white">
                          {prefix}
                          <span className="whitespace-nowrap">{lastChunk}</span>
                        </span>
                      </motion.button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>

            {(fileError || voiceError) && (
              <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-rose-400/35 bg-rose-950/50 px-3.5 py-2 text-xs text-rose-200 backdrop-blur-md">
                <span>{fileError || voiceError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setFileError(null);
                    clearVoiceError();
                  }}
                  aria-label="Dismiss notice"
                  className="rounded-md p-1 text-rose-200 hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="vortex-glass relative rounded-2xl border border-white/12 px-2 py-2 sm:px-3 sm:py-2.5 transition-all shadow-[0_12px_40px_rgba(0,0,0,0.58)] focus-within:border-white/25">
              {/* Attachment Previews */}
              {attachments.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-2 px-1">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="relative flex items-center gap-2 rounded-xl border border-white/12 bg-[#1A1A22] p-1.5 pr-7 text-xs text-neutral-200"
                    >
                      {att.kind === 'image' && att.previewUrl ? (
                        <img
                          src={att.previewUrl}
                          alt={att.name}
                          referrerPolicy="no-referrer"
                          className="h-10 w-10 rounded-lg object-cover"
                        />
                      ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#2563EB]/20 text-sky-300">
                          <FileCode2 className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0 max-w-[140px]">
                        <p className="truncate font-medium text-white">{att.name}</p>
                        <p className="text-[11px] text-neutral-400 tabular-nums">
                          {formatFileSize(att.size)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                        }
                        aria-label={`Remove attachment ${att.name}`}
                        className="absolute top-1 right-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-slate-300 hover:bg-rose-500/80 hover:text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/*,.txt,.md,.markdown,.ts,.tsx,.js,.jsx,.py,.java,.c,.cpp,.go,.rs,.json,.csv,.html,.css,.sql,.pdf"
                onChange={handleFileChange}
                aria-label="Upload image or file"
                className="hidden"
              />

              {/* Single Uncluttered Horizontal Row */}
              <div className="flex flex-nowrap items-center gap-1 sm:gap-2">
                {/* Left: + Tools Menu Popup Trigger */}
                <div ref={toolsMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    data-testid="tools-menu-button"
                    aria-label="Open tools menu"
                    aria-expanded={toolsMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setToolsMenuOpen((prev) => !prev)}
                    className={`inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      toolsMenuOpen
                        ? 'border-sky-400/80 bg-[#2563EB]/30 text-white shadow-[0_0_22px_rgba(56,189,248,0.45)]'
                        : 'border-[#3B82F6]/45 bg-[#2563EB]/14 text-sky-300 hover:border-sky-400/75 hover:bg-[#2563EB]/26 hover:text-white hover:shadow-[0_0_18px_rgba(59,130,246,0.38)] active:scale-95 active:shadow-[0_0_22px_rgba(56,189,248,0.48)]'
                    }`}
                  >
                    <Plus
                      className={`h-4.5 w-4.5 sm:h-5 sm:w-5 transition-transform duration-200 ${
                        toolsMenuOpen ? 'rotate-45 text-white' : ''
                      }`}
                    />
                  </button>

                  {toolsMenuOpen && (
                    <div
                      role="menu"
                      data-testid="tools-menu-popup"
                      aria-label="Vortex composer tools"
                      className="absolute bottom-full left-0 z-40 mb-3 w-64 overflow-hidden rounded-2xl border border-white/12 bg-[#111116]/95 p-1.5 backdrop-blur-xl shadow-[0_16px_44px_rgba(0,0,0,0.78)]"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setToolsMenuOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs sm:text-sm font-medium text-neutral-100 transition-all hover:bg-[#2563EB]/18 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
                      >
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden="true">📎</span>
                          <span>Upload File / Image</span>
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={imageStudioEnabled}
                        data-testid="image-studio-toggle"
                        onClick={() => {
                          setImageStudioEnabled((prev) => {
                            const next = !prev;
                            if (next) setVideoStudioEnabled(false);
                            return next;
                          });
                          setToolsMenuOpen(false);
                        }}
                        className={`mt-0.5 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs sm:text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-sky-400 ${
                          imageStudioEnabled
                            ? 'bg-[#2563EB]/25 text-white'
                            : 'text-neutral-100 hover:bg-[#2563EB]/18'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden="true">🎨</span>
                          <span>Image Studio</span>
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            imageStudioEnabled ? 'text-sky-300' : 'text-neutral-400'
                          }`}
                        >
                          {imageStudioEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={videoStudioEnabled}
                        data-testid="video-studio-toggle"
                        onClick={() => {
                          setVideoStudioEnabled((prev) => {
                            const next = !prev;
                            if (next) setImageStudioEnabled(false);
                            return next;
                          });
                          setToolsMenuOpen(false);
                        }}
                        className={`mt-0.5 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs sm:text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-sky-400 ${
                          videoStudioEnabled
                            ? 'bg-[#2563EB]/25 text-white'
                            : 'text-neutral-100 hover:bg-[#2563EB]/18'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden="true">🎬</span>
                          <span>Video Studio</span>
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            videoStudioEnabled ? 'text-sky-300' : 'text-neutral-400'
                          }`}
                        >
                          {videoStudioEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={webSearchEnabled}
                        data-testid="live-search-toggle"
                        onClick={() => {
                          setWebSearchEnabled((prev) => !prev);
                          setToolsMenuOpen(false);
                        }}
                        className={`mt-0.5 flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs sm:text-sm font-medium transition-all focus-visible:outline-2 focus-visible:outline-sky-400 ${
                          webSearchEnabled
                            ? 'bg-[#2563EB]/25 text-white'
                            : 'text-neutral-100 hover:bg-[#2563EB]/18'
                        }`}
                      >
                        <span className="flex items-center gap-2.5">
                          <span aria-hidden="true">🌐</span>
                          <span>Live Search</span>
                        </span>
                        <span
                          className={`text-[11px] font-semibold ${
                            webSearchEnabled ? 'text-sky-300' : 'text-neutral-400'
                          }`}
                        >
                          {webSearchEnabled ? 'ON' : 'OFF'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Tiny active pill tag ONLY when Image Studio or Video Studio is ON */}
                {imageStudioEnabled && (
                  <button
                    type="button"
                    data-testid="image-studio-active-pill"
                    onClick={() => setImageStudioEnabled(false)}
                    aria-label="Turn off Image Studio"
                    className="inline-flex h-7 sm:h-8 shrink-0 items-center gap-1 rounded-full border border-[#3B82F6]/65 bg-[#2563EB]/25 px-2 sm:px-2.5 text-[11px] font-semibold text-white shadow-[0_0_12px_rgba(37,99,235,0.28)] transition-all hover:bg-[#2563EB]/35 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span>🎨</span>
                    <span className="hidden sm:inline">Image Studio</span>
                    <span className="sm:hidden">Img</span>
                    <X className="h-3 w-3 opacity-80" />
                  </button>
                )}

                {videoStudioEnabled && (
                  <button
                    type="button"
                    data-testid="video-studio-active-pill"
                    onClick={() => setVideoStudioEnabled(false)}
                    aria-label="Turn off Video Studio"
                    className="inline-flex h-7 sm:h-8 shrink-0 items-center gap-1 rounded-full border border-[#3B82F6]/65 bg-[#2563EB]/25 px-2 sm:px-2.5 text-[11px] font-semibold text-white shadow-[0_0_12px_rgba(37,99,235,0.28)] transition-all hover:bg-[#2563EB]/35 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span>🎬</span>
                    <span className="hidden sm:inline">Video Studio</span>
                    <span className="sm:hidden">Vid</span>
                    <X className="h-3 w-3 opacity-80" />
                  </button>
                )}

                {/* Center: Clean Text Input */}
                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={inputValue}
                  onFocus={() => {
                    if (suppressNextFocusSuggestionsRef.current) {
                      suppressNextFocusSuggestionsRef.current = false;
                      return;
                    }
                    setSuggestionsOpen(true);
                  }}
                  onClick={() => {
                    suppressNextFocusSuggestionsRef.current = false;
                    setSuggestionsOpen(true);
                  }}
                  onChange={(e) => setInputValue(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    videoStudioEnabled
                      ? 'Describe a video...'
                      : imageStudioEnabled
                        ? 'Describe an image...'
                        : 'Ask Vortex anything...'
                  }
                  aria-label="Prompt input"
                  className={`scrollbar-none max-h-32 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-2 text-[14px] sm:text-[15px] leading-snug text-white transition-[height] duration-100 ease-out placeholder:text-neutral-400 placeholder:truncate focus:outline-none ${
                    inputValue ? '' : 'overflow-hidden whitespace-nowrap'
                  }`}
                />

                {/* Right: Compact Mic + Send/Stop */}
                <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                  <button
                    type="button"
                    data-testid="mic-button"
                    onClick={() => (isListening ? stopListening() : startListening())}
                    aria-label={isListening ? 'Stop voice dictation' : 'Start voice dictation'}
                    aria-pressed={isListening}
                    className={`inline-flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl border transition-all focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      isListening
                        ? 'border-rose-400/55 bg-rose-500/25 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.4)]'
                        : 'border-[#3B82F6]/45 bg-[#2563EB]/14 text-sky-300 hover:border-sky-400/75 hover:bg-[#2563EB]/26 hover:text-white hover:shadow-[0_0_18px_rgba(59,130,246,0.38)] active:scale-95 active:shadow-[0_0_22px_rgba(56,189,248,0.48)]'
                    }`}
                  >
                    {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  <button
                    type="button"
                    data-testid="vortex-live-button"
                    onClick={() => {
                      handleStopSpeaking();
                      if (isListening) stopListening();
                      setToolsMenuOpen(false);
                      setLiveModalOpen(true);
                    }}
                    aria-label="Vortex Live conversation"
                    title="Vortex Live conversation"
                    className="inline-flex h-9 w-9 sm:h-10 sm:w-auto sm:px-3 items-center justify-center gap-1.5 rounded-xl border border-[#3B82F6]/55 bg-[#2563EB]/20 text-sky-300 shadow-[0_0_16px_rgba(37,99,235,0.32)] transition-all hover:border-sky-400/85 hover:bg-[#2563EB]/32 hover:text-white hover:shadow-[0_0_24px_rgba(56,189,248,0.52)] active:scale-95 active:shadow-[0_0_28px_rgba(56,189,248,0.62)] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <AudioLines className="h-4 w-4 text-sky-300 drop-shadow-[0_0_8px_rgba(56,189,248,0.75)]" />
                    <span className="hidden sm:inline text-xs font-semibold">Live</span>
                  </button>

                  {isGenerating ? (
                    <button
                      type="button"
                      onClick={handleStopGeneration}
                      aria-label="Stop generating"
                      className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-xl border border-rose-400/45 bg-rose-500/20 px-3 sm:px-3.5 text-xs font-semibold text-rose-100 transition-colors hover:bg-rose-500/30 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-rose-400"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Stop</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleSend()}
                      disabled={!inputValue.trim() && attachments.length === 0}
                      aria-label="Send message"
                      className="inline-flex h-9 sm:h-10 items-center gap-1.5 rounded-xl border border-sky-400/55 bg-[#2563EB] px-3 sm:px-4 text-xs font-semibold text-white shadow-[0_0_18px_rgba(37,99,235,0.34)] transition-all hover:bg-[#3B82F6] hover:border-sky-300/80 hover:shadow-[0_0_26px_rgba(56,189,248,0.5)] active:scale-[0.98] active:shadow-[0_0_30px_rgba(56,189,248,0.6)] disabled:cursor-not-allowed disabled:opacity-55 disabled:shadow-none whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-300"
                    >
                      <Send className="h-3.5 w-3.5" />
                      <span>Send</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </footer>
        )}
      </div>

      {liveModalOpen && (
        <div className="contents">
          <ModuleErrorBoundary name="Live Voice & Camera" onReset={handleCloseLiveModal}>
            <Suspense
              fallback={
                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-[#060609] text-neutral-200">
                  <Loader2 className="h-7 w-7 animate-spin text-sky-400" />
                  <p className="text-sm font-medium">Starting Vortex Live…</p>
                </div>
              }
            >
              <VortexLiveModal isOpen={liveModalOpen} onClose={handleCloseLiveModal} />
            </Suspense>
          </ModuleErrorBoundary>
        </div>
      )}
        </>
      )}
      </div>
    </div>
  );
}
