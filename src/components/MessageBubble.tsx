import { Suspense, lazy, memo, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Loader2,
  RefreshCw,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type { ChatMessage, ResponseLengthMode } from '../types/chat';
import { formatCleanSourceTitle, formatFileSize } from '../utils/chatUtils';
import { bakeVortexWatermarkPng, OFFICIAL_VORTEX_LOGO_URL } from '../utils/imageWatermark';
import { MarkdownRenderer } from './MarkdownRenderer';
import { ModuleErrorBoundary } from './ModuleErrorBoundary';
import { VortexOrb } from './VortexOrb';

const VideoStudioPlayer = lazy(() =>
  import('./VideoStudioPlayer').then((m) => ({ default: m.VideoStudioPlayer })),
);
const AnimatedPhotoPlayer = lazy(() =>
  import('./AnimatedPhotoPlayer').then((m) => ({ default: m.AnimatedPhotoPlayer })),
);
const CinemaCanvasPlayer = lazy(() =>
  import('./CinemaCanvasPlayer').then((m) => ({ default: m.CinemaCanvasPlayer })),
);

interface MessageBubbleProps {
  message: ChatMessage;
  isStreaming: boolean;
  isSpeaking: boolean;
  is3DSpaceActive?: boolean;
  isAnyGenerating?: boolean;
  onToggleSpeak: (message: ChatMessage) => void;
  onRegenerate: (messageId: string) => void;
  onChangeResponseLength?: (message: ChatMessage, length: ResponseLengthMode) => void;
}

const RESPONSE_LENGTH_OPTIONS: Array<{
  id: ResponseLengthMode;
  label: string;
  title: string;
}> = [
  { id: 'short', label: '⚡ Short', title: 'Rewrite into 2–3 ultra-crisp bullet points' },
  { id: 'medium', label: '⚖️ Medium', title: 'Balanced standard explanation' },
  {
    id: 'brief',
    label: '📖 Brief',
    title: 'Expand into a comprehensive step-by-step detailed guide with examples',
  },
];

export const MessageBubble = memo(function MessageBubble({
  message,
  isStreaming,
  isSpeaking,
  is3DSpaceActive = false,
  isAnyGenerating = false,
  onToggleSpeak,
  onRegenerate,
  onChangeResponseLength,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [imgStatus, setImgStatus] = useState<'loading' | 'loaded' | 'error'>('loading');
  const [objectImgUrl, setObjectImgUrl] = useState<string | null>(null);
  const [cachedBlob, setCachedBlob] = useState<Blob | null>(null);
  const [promptExpanded, setPromptExpanded] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [comparePercent, setComparePercent] = useState(50);
  const cardRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const targetUrl = message.generatedImageUrl;
    if (!targetUrl) {
      setImgStatus('loading');
      setObjectImgUrl(null);
      setCachedBlob(null);
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;

    setImgStatus('loading');
    setCachedBlob(null);

    (async () => {
      try {
        if (targetUrl.startsWith('data:image/')) {
          const dataRes = await fetch(targetUrl, { signal: controller.signal });
          const blob = await dataRes.blob();
          createdUrl = URL.createObjectURL(blob);
          if (!controller.signal.aborted) {
            setCachedBlob(blob);
            setObjectImgUrl(createdUrl);
            setImgStatus('loaded');
          } else {
            URL.revokeObjectURL(createdUrl);
          }
          return;
        }

        if (!controller.signal.aborted) {
          setObjectImgUrl(targetUrl);
        }
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setImgStatus('error');
        }
      }
    })();

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [message.generatedImageUrl]);

  useEffect(() => {
    if (!objectImgUrl || imgStatus !== 'loading') return;
    if (objectImgUrl.startsWith('data:') || objectImgUrl.startsWith('blob:')) return;

    const timer = window.setTimeout(() => {
      setImgStatus('error');
    }, 25000);

    return () => window.clearTimeout(timer);
  }, [objectImgUrl, imgStatus]);

  useEffect(() => {
    if (promptExpanded) {
      window.setTimeout(() => {
        cardRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' });
      }, 80);
    }
  }, [promptExpanded]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content || message.enhancedPrompt || '');
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const triggerBlobDownload = (blob: Blob, forcePng = false) => {
    const objectUrl = URL.createObjectURL(blob);
    const ext = forcePng || blob.type.includes('png')
      ? 'png'
      : blob.type.includes('webp')
        ? 'webp'
        : 'jpg';
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = `vortex-ai-${message.imageSeed ?? message.id.slice(0, 8)}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  };

  const handleDownloadHd = async () => {
    const activeSrc = objectImgUrl || message.generatedImageUrl;
    if (!activeSrc || isDownloading) return;
    setIsDownloading(true);
    try {
      let rawBlob = cachedBlob;
      if (!rawBlob) {
        const isLocal = activeSrc.startsWith('data:image/') || activeSrc.startsWith('blob:');
        if (isLocal) {
          const localRes = await fetch(activeSrc);
          if (!localRes.ok) throw new Error('Download failed');
          rawBlob = await localRes.blob();
        } else {
          try {
            const directRes = await fetch(activeSrc);
            if (!directRes.ok) throw new Error('Direct fetch failed');
            rawBlob = await directRes.blob();
          } catch {
            const proxyRes = await fetch(`/api/download-image?url=${encodeURIComponent(activeSrc)}`);
            if (!proxyRes.ok) throw new Error('Proxy download failed');
            rawBlob = await proxyRes.blob();
          }
        }
      }

      try {
        const brandedPng = await bakeVortexWatermarkPng(rawBlob);
        triggerBlobDownload(brandedPng, true);
      } catch {
        triggerBlobDownload(rawBlob);
      }
    } catch {
      const isDataUri = activeSrc.startsWith('data:image/') || activeSrc.startsWith('blob:');
      const link = document.createElement('a');
      link.href = isDataUri
        ? activeSrc
        : `/api/download-image?url=${encodeURIComponent(activeSrc)}`;
      link.download = `vortex-ai-${message.imageSeed ?? message.id.slice(0, 8)}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsDownloading(false);
    }
  };

  if (message.role === 'user') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="flex justify-end"
      >
        <div
          className={`max-w-[88%] sm:max-w-[78%] rounded-2xl border border-white/12 px-4 py-3 shadow-[0_8px_28px_rgba(0,0,0,0.4)] ${
            is3DSpaceActive
              ? 'vortex-user-card-3d'
              : 'bg-[#191920]'
          }`}
        >
          {message.attachments && message.attachments.length > 0 && (
            <div className="mb-2.5 flex flex-wrap gap-2">
              {message.attachments.map((att) =>
                att.kind === 'image' && att.previewUrl ? (
                  <div
                    key={att.id}
                    className="overflow-hidden rounded-xl border border-white/15 bg-black/30"
                  >
                    <img
                      src={att.previewUrl}
                      alt={att.name}
                      referrerPolicy="no-referrer"
                      className="h-28 w-28 object-cover"
                    />
                  </div>
                ) : (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-lg border border-white/12 bg-black/35 px-2.5 py-1.5 text-xs text-neutral-200"
                  >
                    <FileCode2 className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                    <span className="max-w-[160px] truncate">{att.name}</span>
                    <span className="text-neutral-400 tabular-nums">
                      {formatFileSize(att.size)}
                    </span>
                  </div>
                ),
              )}
            </div>
          )}
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-white">
            {message.content}
          </p>
        </div>
      </motion.div>
    );
  }

  const isImagePainting =
    (isStreaming && message.mode === 'image' && !message.isError) ||
    (Boolean(message.generatedImageUrl) && imgStatus === 'loading');

  const isVideoRendering =
    isStreaming &&
    message.mode === 'video' &&
    !message.cinemaScene &&
    !message.proceduralVideo &&
    !message.generatedVideoUrl &&
    !message.animatedPhotoUrl &&
    !message.isError;

  return (
    <motion.div
      ref={cardRef}
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 28 }}
      className="flex items-start gap-3 sm:gap-4"
    >
      <div className="pt-1">
        <VortexOrb size="sm" isThinking={isStreaming || isImagePainting || isVideoRendering} />
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div
          className={`rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 shadow-[0_8px_32px_rgba(0,0,0,0.45)] ${
            message.isError
              ? message.content.includes('Network is momentarily busy') ||
                message.content.includes('momentarily busy')
                ? 'border-amber-300/35 bg-[#17171D]/95 backdrop-blur-md'
                : 'border-rose-400/40 bg-rose-950/40 backdrop-blur-md'
              : is3DSpaceActive
                ? 'vortex-chat-card-3d border-white/12'
                : 'bg-[#121217]/95 border-white/10'
          }`}
        >
          {message.isError ? (
            message.content.includes('Network is momentarily busy') ||
            message.content.includes('momentarily busy') ? (
              <div
                data-testid="busy-notice-card"
                className="flex items-start gap-2.5 text-sm text-amber-100"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <p className="leading-relaxed">{message.content}</p>
              </div>
            ) : (
              <div className="flex items-start gap-2.5 text-sm text-rose-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <div className="space-y-1">
                  <p className="font-semibold text-rose-100">Vortex encountered an issue</p>
                  <p className="text-rose-200/90 leading-relaxed">{message.content}</p>
                </div>
              </div>
            )
          ) : (
            <>
              {/* Standard Chat or Live Search Thinking Indicator + Shimmer Skeleton */}
              {isStreaming &&
              message.mode !== 'image' &&
              message.mode !== 'video' &&
              !message.content &&
              !message.generatedImageUrl ? (
                <div
                  data-testid={
                    message.isLiveSearch || message.liveStatusText
                      ? 'live-searching-indicator'
                      : 'thinking-indicator'
                  }
                  className="space-y-3"
                >
                  <div className="flex items-center gap-2.5 text-sm font-medium text-cyan-200">
                    <span>
                      {message.isLiveSearch || message.liveStatusText
                        ? message.liveStatusText || '🌐 Searching live web for latest verified info...'
                        : 'Vortex is thinking'}
                    </span>
                    <span className="inline-flex gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-300 [animation-delay:0ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-purple-400 [animation-delay:150ms]" />
                      <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-cyan-300 [animation-delay:300ms]" />
                    </span>
                  </div>
                  <div data-testid="chat-loading-skeleton" aria-hidden="true" className="space-y-2 pt-0.5">
                    <div className="h-2.5 w-5/6 rounded-full bg-white/8 overflow-hidden relative">
                      <div className="vortex-vision-shimmer absolute inset-0" />
                    </div>
                    <div className="h-2.5 w-2/3 rounded-full bg-white/6 overflow-hidden relative">
                      <div className="vortex-vision-shimmer absolute inset-0" />
                    </div>
                    <div className="h-2.5 w-4/6 rounded-full bg-white/5 overflow-hidden relative">
                      <div className="vortex-vision-shimmer absolute inset-0" />
                    </div>
                  </div>
                </div>
              ) : null}

              {/* Vortex Cinema Engine (Native MP4, Photo Animator & 60fps Scene Engine) */}
              {message.mode === 'video' && (() => {
                const videoRatio =
                  (message.cinemaScene?.aspectRatio ||
                    message.proceduralVideo?.aspectRatio ||
                    message.aspectRatio) === '9:16'
                    ? '9:16'
                    : '16:9';
                const videoAspectClass =
                  videoRatio === '9:16'
                    ? 'aspect-[9/16] max-w-[380px]'
                    : 'aspect-video max-w-[680px]';

                return (
                <div className="space-y-3">
                  {isVideoRendering && (
                    <div
                      data-testid="video-loading-skeleton"
                      className={`mx-auto flex w-full flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-[#111116] via-[#17171E] to-[#0E0E13] p-6 text-center relative shadow-[0_8px_28px_rgba(0,0,0,0.45)] ${videoAspectClass}`}
                    >
                      <div
                        aria-hidden="true"
                        className="vortex-vision-shimmer absolute inset-0 opacity-70"
                      />
                      <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-3.5">
                        <VortexOrb size="md" isThinking />
                        <p
                          data-testid="video-progress-text"
                          className="font-[var(--font-display)] text-sm font-semibold text-neutral-100"
                        >
                          {message.videoProgressText ||
                            'Vortex Cinema Engine is rendering your animation...'}
                        </p>
                        <p className="text-xs text-neutral-400">
                          Vortex Cinema Engine • {videoRatio} • Smooth 60fps Motion
                        </p>
                      </div>
                    </div>
                  )}

                  {message.generatedVideoUrl && (
                    <div
                      className={`mx-auto w-full space-y-2.5 ${
                        videoRatio === '9:16' ? 'max-w-[380px]' : 'max-w-[680px]'
                      }`}
                    >
                      <div className="group/vid relative overflow-hidden rounded-2xl border border-white/12 bg-[#09090D] shadow-[0_12px_36px_rgba(0,0,0,0.5)]">
                        <video
                          ref={videoElRef}
                          src={message.generatedVideoUrl}
                          controls
                          autoPlay
                          loop
                          muted={isVideoMuted}
                          playsInline
                          className="block h-auto w-full bg-black"
                        />
                        <div className="pointer-events-none absolute right-2.5 top-2.5 flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const next = !isVideoMuted;
                              setIsVideoMuted(next);
                              if (videoElRef.current) videoElRef.current.muted = next;
                            }}
                            aria-label={isVideoMuted ? 'Unmute video' : 'Mute video'}
                            className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-white/20 bg-black/60 px-2.5 text-[11px] font-semibold text-white backdrop-blur-md transition hover:border-sky-400/65 hover:bg-[#2563EB]/40"
                          >
                            {isVideoMuted ? (
                              <>
                                <VolumeX className="h-3.5 w-3.5" />
                                <span>Unmute</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3.5 w-3.5" />
                                <span>Sound On</span>
                              </>
                            )}
                          </button>
                          <a
                            href={message.generatedVideoUrl}
                            download={`vortex-cinema-${message.id.slice(0, 8)}.mp4`}
                            className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-sky-400/50 bg-[#2563EB]/40 px-3 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-[#2563EB]/65"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download HD MP4</span>
                          </a>
                        </div>
                      </div>
                    </div>
                  )}

                  {!message.generatedVideoUrl && message.animatedPhotoUrl && (
                    <div
                      className={`mx-auto w-full space-y-2.5 ${
                        videoRatio === '9:16' ? 'max-w-[380px]' : 'max-w-[680px]'
                      }`}
                    >
                      <ModuleErrorBoundary name="Photo Animator" compact resetKeys={[message.id]}>
                        <Suspense
                          fallback={
                            <div
                              className={`mx-auto flex w-full items-center justify-center rounded-2xl border border-white/12 bg-[#111116] text-xs text-neutral-300 ${videoAspectClass}`}
                            >
                              Loading Vortex Cinema Engine…
                            </div>
                          }
                        >
                          <AnimatedPhotoPlayer
                            imageUrl={message.animatedPhotoUrl}
                            motion={message.animatedPhotoMotion || 'zoom_in'}
                            aspectRatio={videoRatio}
                            title={message.enhancedPrompt || 'Vortex Animated Photo'}
                            onRegenerate={() => onRegenerate(message.id)}
                          />
                        </Suspense>
                      </ModuleErrorBoundary>
                    </div>
                  )}

                  {!message.generatedVideoUrl && !message.animatedPhotoUrl && message.cinemaScene && (
                    <div
                      className={`mx-auto w-full space-y-2.5 ${
                        videoRatio === '9:16' ? 'max-w-[380px]' : 'max-w-[680px]'
                      }`}
                    >
                      <ModuleErrorBoundary name="Vortex Cinema" compact resetKeys={[message.id]}>
                        <Suspense
                          fallback={
                            <div
                              className={`mx-auto flex w-full items-center justify-center rounded-2xl border border-white/12 bg-[#111116] text-xs text-neutral-300 ${videoAspectClass}`}
                            >
                              Loading Vortex Cinema Engine…
                            </div>
                          }
                        >
                          <CinemaCanvasPlayer
                            scene={message.cinemaScene}
                            fallbackSpec={message.proceduralVideo}
                            onRegenerateScene={() => onRegenerate(message.id)}
                          />
                        </Suspense>
                      </ModuleErrorBoundary>
                    </div>
                  )}

                  {!message.generatedVideoUrl &&
                    !message.animatedPhotoUrl &&
                    !message.cinemaScene &&
                    message.proceduralVideo && (
                    <div
                      className={`mx-auto w-full space-y-2.5 ${
                        videoRatio === '9:16' ? 'max-w-[380px]' : 'max-w-[680px]'
                      }`}
                    >
                      <ModuleErrorBoundary name="Vortex Cinema" compact resetKeys={[message.id]}>
                        <Suspense
                          fallback={
                            <div
                              className={`mx-auto flex w-full items-center justify-center rounded-2xl border border-white/12 bg-[#111116] text-xs text-neutral-300 ${videoAspectClass}`}
                            >
                              Loading Vortex Cinema Engine…
                            </div>
                          }
                        >
                          <VideoStudioPlayer
                            spec={message.proceduralVideo}
                            onRegenerateScene={() => onRegenerate(message.id)}
                          />
                        </Suspense>
                      </ModuleErrorBoundary>
                    </div>
                  )}

                  {(message.generatedVideoUrl ||
                    message.animatedPhotoUrl ||
                    message.cinemaScene ||
                    message.proceduralVideo) && (
                    <div
                      className={`mx-auto w-full ${
                        videoRatio === '9:16' ? 'max-w-[380px]' : 'max-w-[680px]'
                      }`}
                    >

                      {message.enhancedPrompt && (
                        <div className="rounded-2xl border border-white/10 bg-[#121217]/92 px-3.5 py-2.5 backdrop-blur-md">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              aria-expanded={promptExpanded}
                              data-testid="video-prompt-toggle"
                              onClick={() => setPromptExpanded((prev) => !prev)}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-white/14 bg-[#191921] px-3 py-1 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                            >
                              <span>✨ 4K Video Prompt</span>
                              {promptExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              data-testid="video-prompt-copy"
                              onClick={() => {
                                if (message.enhancedPrompt && typeof navigator !== 'undefined') {
                                  void navigator.clipboard?.writeText(message.enhancedPrompt);
                                  setCopied(true);
                                  window.setTimeout(() => setCopied(false), 1800);
                                }
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#3B82F6]/45 bg-[#2563EB]/18 px-3 py-1 text-xs font-semibold text-sky-100 transition-all hover:bg-[#2563EB]/32 hover:shadow-[0_0_14px_rgba(59,130,246,0.35)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                            >
                              {copied ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                                  <span>Copied Prompt</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy 4K Prompt</span>
                                </>
                              )}
                            </button>
                          </div>

                          {promptExpanded && (
                            <div
                              data-testid="video-enhanced-prompt-drawer"
                              className="mt-2.5 space-y-1.5 rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2.5 text-xs leading-relaxed text-neutral-300 select-text"
                            >
                              <p>{message.enhancedPrompt}</p>
                              {message.negativePrompt && (
                                <p className="text-[11px] text-neutral-400">
                                  <span className="font-semibold text-sky-300">Negative Filter:</span>{' '}
                                  {message.negativePrompt}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
                );
              })()}

              {/* Vortex Vision Studio Frame (Aspect-Locked Loading Skeleton + Loaded HD Artwork) */}
              {(message.mode === 'image' || message.generatedImageUrl) && !message.isError && (() => {
                const imgAspect = message.aspectRatio || '1:1';
                const imgAspectClass =
                  imgAspect === '16:9'
                    ? 'aspect-video'
                    : imgAspect === '9:16'
                      ? 'aspect-[9/16]'
                      : 'aspect-square';
                const imgMaxWidthClass =
                  imgAspect === '16:9'
                    ? 'max-w-[640px]'
                    : imgAspect === '9:16'
                      ? 'max-w-[360px]'
                      : 'max-w-[540px]';

                return (
                <div className={`mx-auto w-full space-y-3 ${imgMaxWidthClass}`}>
                  <div className="relative overflow-hidden rounded-2xl border border-white/12 bg-[#0B0B0E] shadow-[0_10px_36px_rgba(0,0,0,0.5)]">
                    {/* Animated Loading Skeleton with Live Progress */}
                    {isImagePainting && (
                      <div
                        data-testid="vision-loading-skeleton"
                        className={`relative flex w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#111116] via-[#17171E] to-[#0E0E13] p-6 text-center ${imgAspectClass}`}
                      >
                        <div
                          aria-hidden="true"
                          className="vortex-vision-shimmer absolute inset-0 opacity-70"
                        />
                        <div className="relative z-10 flex flex-col items-center gap-4">
                          <Loader2 className="h-9 w-9 animate-spin text-sky-400" aria-hidden="true" />
                          <div className="space-y-1.5">
                            <p
                              data-testid="vision-progress-text"
                              className="font-[var(--font-display)] text-sm sm:text-base font-semibold text-neutral-100 tabular-nums"
                            >
                              {message.imageProgressText || 'Creating high-realism image...'}
                            </p>
                            <p className="text-xs text-neutral-400">
                              Vortex Vision Engine • {imgAspect}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Image Display Error State */}
                    {imgStatus === 'error' && !isImagePainting && (
                      <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
                        <AlertTriangle className="h-6 w-6 text-amber-300" />
                        <p className="text-sm text-neutral-200">
                          Image servers are briefly cooling down. Tap Regenerate to retry.
                        </p>
                        <button
                          type="button"
                          onClick={() => onRegenerate(message.id)}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/14 bg-[#191921] px-3.5 py-1.5 text-xs font-semibold text-neutral-100 transition-colors hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/20"
                        >
                          <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
                          <span>Regenerate</span>
                        </button>
                      </div>
                    )}

                    {/* Generated Artwork + Branded Bottom-Right Vortex AI Overlay Pill */}
                    {message.generatedImageUrl && objectImgUrl && imgStatus !== 'error' && (
                      <div
                        className={
                          imgStatus === 'loaded'
                            ? 'group/img relative w-full overflow-hidden'
                            : 'pointer-events-none absolute inset-0 h-full overflow-hidden opacity-0'
                        }
                      >
                        {message.originalImageUrl && imgStatus === 'loaded' ? (
                          <div className={`relative ${imgAspectClass} w-full select-none overflow-hidden bg-[#05070D]`}>
                            <img
                              src={objectImgUrl}
                              alt={message.enhancedPrompt || message.content || 'Edited Vortex AI image'}
                              referrerPolicy="no-referrer"
                              data-testid="generated-image-el"
                              className="h-full w-full object-cover"
                            />
                            <div
                              className="pointer-events-none absolute inset-0 overflow-hidden"
                              style={{ clipPath: `inset(0 ${100 - comparePercent}% 0 0)` }}
                            >
                              <img
                                src={message.originalImageUrl}
                                alt="Original reference photo"
                                className="h-full w-full object-cover"
                              />
                            </div>
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-y-0 w-0.5 bg-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.85)]"
                              style={{ left: `${comparePercent}%` }}
                            />
                            <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-md bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-neutral-100">
                              Before
                            </span>
                            <span className="pointer-events-none absolute top-2.5 right-2.5 rounded-md bg-[#2563EB]/80 px-2 py-0.5 text-[10px] font-semibold text-white">
                              After
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              value={comparePercent}
                              aria-label="Compare before and after edited image"
                              onChange={(e) => setComparePercent(Number(e.target.value))}
                              className="absolute inset-0 z-10 h-full w-full cursor-ew-resize opacity-0"
                            />
                          </div>
                        ) : (
                          <img
                            src={objectImgUrl}
                            alt={message.enhancedPrompt || message.content || 'Vortex AI generated image'}
                            referrerPolicy="no-referrer"
                            data-testid="generated-image-el"
                            onLoad={() => {
                              if (imgStatus === 'loading') setImgStatus('loaded');
                            }}
                            onError={() => {
                              setImgStatus('error');
                            }}
                            className={`${imgAspectClass} w-full object-cover bg-[#05070D] transition-opacity duration-500`}
                          />
                        )}

                        {imgStatus === 'loaded' && (
                          <>
                            <button
                              type="button"
                              onClick={handleDownloadHd}
                              disabled={isDownloading}
                              aria-label="Download HD image"
                              className="absolute top-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-xl border border-sky-400/50 bg-[#050811]/85 px-3 py-1.5 text-xs font-semibold text-white opacity-0 backdrop-blur-md shadow-[0_6px_18px_rgba(0,0,0,0.65)] transition-all group-hover/img:opacity-100 focus:opacity-100 hover:bg-[#2563EB]"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>{isDownloading ? 'Saving…' : 'Download HD'}</span>
                            </button>
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute bottom-0 right-0 z-[9] h-14 w-48 sm:h-14 sm:w-52 bg-gradient-to-tl from-[#050811] via-[#050811]/92 to-transparent"
                            />
                            <div
                              data-testid="vortex-watermark-badge"
                              aria-label="Vortex AI watermark"
                              className="pointer-events-none absolute bottom-2 right-2 z-10 inline-flex min-h-[38px] min-w-[162px] sm:min-w-[178px] items-center justify-center gap-2 rounded-2xl border border-cyan-400/50 bg-[#050811] px-3.5 py-1.5 backdrop-blur-md shadow-[0_6px_22px_rgba(0,0,0,0.82),0_0_18px_rgba(0,229,255,0.22)]"
                            >
                              <span className="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded-full border border-cyan-400/50 bg-[#07090E]">
                                <img
                                  src={OFFICIAL_VORTEX_LOGO_URL}
                                  alt=""
                                  aria-hidden="true"
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full scale-[1.18] object-cover mix-blend-screen"
                                />
                              </span>
                              <span className="font-[var(--font-display)] text-xs sm:text-[13px] font-bold tracking-wide text-cyan-50 drop-shadow-[0_0_8px_rgba(0,229,255,0.7)]">
                                Vortex AI
                              </span>
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {/* Glassmorphic Image Action Toolbar */}
                    {message.generatedImageUrl && imgStatus === 'loaded' && (
                      <div className="border-t border-white/10 bg-[#121217]/95 px-3.5 py-3 backdrop-blur-md">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              data-testid="download-image-btn"
                              onClick={handleDownloadHd}
                              disabled={isDownloading}
                              aria-label="Download HD image"
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-sky-400/50 bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_14px_rgba(37,99,235,0.28)] transition-all hover:bg-[#3B82F6] hover:shadow-[0_0_22px_rgba(56,189,248,0.45)] disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                            >
                              <Download className="h-3.5 w-3.5 shrink-0" />
                              <span>{isDownloading ? 'Saving...' : 'Download HD'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onRegenerate(message.id)}
                              aria-label="Regenerate image variation"
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/14 bg-[#191921] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_16px_rgba(59,130,246,0.3)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                            >
                              <span>🔄 Regenerate</span>
                            </button>
                          </div>

                          {message.enhancedPrompt && (
                            <button
                              type="button"
                              aria-expanded={promptExpanded}
                              onClick={() => setPromptExpanded((prev) => !prev)}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/14 bg-[#191921] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
                            >
                              <span>✨ Prompt Used</span>
                              {promptExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>

                        {promptExpanded && message.enhancedPrompt && (
                          <div
                            data-testid="enhanced-prompt-drawer"
                            className="mt-2.5 space-y-1.5 rounded-xl border border-white/10 bg-[#0B0B0F] px-3 py-2.5 text-xs leading-relaxed text-neutral-300"
                          >
                            <p>{message.enhancedPrompt}</p>
                            {message.negativePrompt && (
                              <p className="text-[11px] text-neutral-400">
                                <span className="font-semibold text-sky-300">Negative Filter:</span>{' '}
                                {message.negativePrompt}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
                );
              })()}

              {/* Grounding Verification Badge (shown for live/verified search answers) */}
              {message.mode !== 'image' &&
                message.mode !== 'video' &&
                message.content &&
                message.groundingMode &&
                (message.isLiveSearch ||
                  message.groundingMode === 'google_search' ||
                  message.groundingMode === 'live_fallback') && (
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  {message.groundingMode === 'google_search' ? (
                    <span
                      data-testid="grounding-verification-badge"
                      className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-400/12 px-2.5 py-1 text-[11px] font-semibold text-emerald-200"
                    >
                      ✅ Verified via Live Google Search
                    </span>
                  ) : message.groundingMode === 'live_fallback' ? (
                    <span
                      data-testid="grounding-verification-badge"
                      className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/40 bg-cyan-400/12 px-2.5 py-1 text-[11px] font-semibold text-cyan-200"
                    >
                      🌐 Live Web Sources
                    </span>
                  ) : (
                    <span
                      data-testid="grounding-verification-badge"
                      className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-400/12 px-2.5 py-1 text-[11px] font-semibold text-amber-200"
                    >
                      ⚠️ Offline / Memory Mode
                    </span>
                  )}
                </div>
              )}

              {message.content && (
                <div className={message.generatedImageUrl ? 'mt-3' : undefined}>
                  <MarkdownRenderer content={message.content} />
                </div>
              )}

              {/* Verified Clickable Sources (up to 3 safe http/https links below grounded answers) */}
              {(() => {
                const safeSources = (message.sources ?? [])
                  .filter((src) => /^https?:\/\//i.test(src.uri))
                  .slice(0, 3);
                if (safeSources.length === 0) return null;
                return (
                  <div
                    data-testid="live-web-sources"
                    className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/8 pt-2.5"
                  >
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-neutral-400">
                      Sources
                    </span>
                    {safeSources.map((src) => (
                      <a
                        key={src.uri}
                        href={src.uri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-white/14 bg-[#191921] px-2.5 py-1 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/20 hover:text-sky-100 hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] focus-visible:outline-2 focus-visible:outline-sky-400"
                      >
                        <span className="max-w-[220px] truncate">
                          {formatCleanSourceTitle(src.title, src.uri)}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
                      </a>
                    ))}
                  </div>
                );
              })()}
            </>
          )}
        </div>

        {/* Retry button below failed image generation notice */}
        {!isStreaming && message.mode === 'image' && message.isError && (
          <div className="flex flex-wrap items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={() => onRegenerate(message.id)}
              aria-label="Try generating image again"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#16161C] px-2.5 py-1 text-xs font-medium text-neutral-300 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
              <span>Try Again</span>
            </button>
          </div>
        )}

        {/* Response Length Selector + Action bar below Vortex response */}
        {!isStreaming && message.mode !== 'image' && message.mode !== 'video' && (
          <div className="space-y-2 pl-1">
            {onChangeResponseLength &&
              message.content &&
              !message.isError &&
              !message.generatedImageUrl && (
                <div
                  data-testid="response-length-bar"
                  role="group"
                  aria-label="Response length options"
                  className="inline-flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#141419]/92 px-3 py-2 backdrop-blur-md"
                >
                  <span className="text-xs font-medium text-neutral-300 whitespace-nowrap shrink-0">
                    📏 Want this answer in:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {RESPONSE_LENGTH_OPTIONS.map((option) => {
                      const activeLength: ResponseLengthMode = message.responseLength ?? 'medium';
                      const isActive = activeLength === option.id;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          data-testid={`length-btn-${option.id}`}
                          aria-pressed={isActive}
                          title={option.title}
                          disabled={isAnyGenerating}
                          onClick={() => onChangeResponseLength(message, option.id)}
                          className={`inline-flex min-h-[40px] sm:min-h-[32px] items-center justify-center rounded-full border px-3 py-1 text-xs font-semibold transition-all whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                            isActive
                              ? 'border-[#3B82F6]/80 bg-[#2563EB]/25 text-white shadow-[0_0_16px_rgba(37,99,235,0.34)] hover:bg-[#2563EB]/32 hover:shadow-[0_0_20px_rgba(59,130,246,0.45)]'
                              : 'border-white/14 bg-[#1C1C24] text-neutral-300 hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]'
                          }`}
                        >
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            <div className="flex flex-wrap items-center gap-1.5">
              {message.content && !message.isError && (
                isSpeaking ? (
                  <div
                    data-testid="tts-speaking-controls"
                    className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-[#3B82F6]/70 bg-[#2563EB]/22 px-2.5 py-1 text-xs font-semibold text-white shadow-[0_0_18px_rgba(37,99,235,0.35)]"
                  >
                    <span
                      data-testid="tts-speaking-indicator"
                      className="inline-flex items-center gap-1 animate-pulse"
                    >
                      <span>🔊 Speaking (Indian Voice)...</span>
                    </span>
                    <button
                      type="button"
                      data-testid="tts-stop-btn"
                      onClick={() => onToggleSpeak(message)}
                      aria-label="Stop reading aloud"
                      className="inline-flex items-center gap-1 rounded-md border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-100 transition-colors hover:bg-rose-500/35 focus-visible:outline-2 focus-visible:outline-rose-400"
                    >
                      <span>⏹️ Stop</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-testid="tts-listen-btn"
                    onClick={() => onToggleSpeak(message)}
                    aria-label="Listen to response"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#16161C] px-2.5 py-1 text-xs font-medium text-neutral-300 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] focus-visible:outline-2 focus-visible:outline-sky-400"
                  >
                    <span>🔊 Listen</span>
                  </button>
                )
              )}

              {message.content && (
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label="Copy response text"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#16161C] px-2.5 py-1 text-xs font-medium text-neutral-300 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] focus-visible:outline-2 focus-visible:outline-sky-400"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={() => onRegenerate(message.id)}
                aria-label="Regenerate response"
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#16161C] px-2.5 py-1 text-xs font-medium text-neutral-300 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
                <span>Regenerate</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
});
