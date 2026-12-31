import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { CinemaSceneSpec } from '../utils/cinemaCanvas';
import { buildSandboxedCinemaSrcDoc } from '../utils/cinemaCanvas';
import type { ProceduralVideoSpec } from '../types/chat';
import { VideoStudioPlayer } from './VideoStudioPlayer';

interface CinemaCanvasPlayerProps {
  scene: CinemaSceneSpec;
  fallbackSpec?: ProceduralVideoSpec;
  onRegenerateScene: () => void;
}

export function CinemaCanvasPlayer({
  scene,
  fallbackSpec,
  onRegenerateScene,
}: CinemaCanvasPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [hasRuntimeError, setHasRuntimeError] = useState(false);

  const aspectRatio = scene.aspectRatio === '9:16' ? '9:16' : '16:9';

  const srcDoc = useMemo(() => buildSandboxedCinemaSrcDoc(scene), [scene]);

  const sendControl = useCallback((cmd: 'play' | 'pause' | 'replay' | 'mute' | 'unmute') => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage({ type: 'VORTEX_CTRL', cmd }, '*');
    } catch {
      // Ignore transient iframe communication issues
    }
  }, []);

  useEffect(() => {
    setIsReady(false);
    setHasRuntimeError(false);
    setIsPlaying(true);
    setIsMuted(true);
  }, [srcDoc]);

  useEffect(() => {
    const handleMessage = (ev: MessageEvent) => {
      if (ev.source !== iframeRef.current?.contentWindow) return;
      const data = ev.data as { type?: string } | null;
      if (!data?.type) return;
      if (data.type === 'VORTEX_CINEMA_READY') {
        setIsReady(true);
      } else if (data.type === 'VORTEX_CINEMA_ERROR') {
        setHasRuntimeError(true);
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const handlePlayPause = () => {
    const next = !isPlaying;
    setIsPlaying(next);
    sendControl(next ? 'play' : 'pause');
  };

  const handleReplay = () => {
    setIsPlaying(true);
    sendControl('replay');
  };

  const handleMuteToggle = () => {
    const next = !isMuted;
    setIsMuted(next);
    sendControl(next ? 'mute' : 'unmute');
  };

  const handleFullscreenToggle = async () => {
    const el = containerRef.current;
    if (!el) return;
    try {
      if (document.fullscreenElement === el) {
        await document.exitFullscreen();
      } else if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
      }
    } catch {
      // Gracefully ignore restricted fullscreen requests in iframes
    }
  };

  // Silent automatic fallback to deterministic 60fps player if generated script throws at runtime
  if (hasRuntimeError && fallbackSpec) {
    return (
      <VideoStudioPlayer
        spec={{ ...fallbackSpec, aspectRatio }}
        onRegenerateScene={onRegenerateScene}
      />
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="cinema-canvas-player"
      className={`group/cinema mx-auto w-full overflow-hidden rounded-2xl border border-white/12 bg-[#07070C] shadow-[0_14px_42px_rgba(0,0,0,0.65)] ${
        isFullscreen
          ? 'flex max-w-none flex-col justify-between rounded-none border-0 bg-black'
          : aspectRatio === '9:16'
            ? 'max-w-[380px]'
            : 'max-w-[680px]'
      }`}
    >
      {/* Sleek editorial header */}
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#121219]/95 px-4 py-2.5">
        <div className="min-w-0">
          <h3
            data-testid="cinema-scene-title"
            className="truncate font-[var(--font-display)] text-sm sm:text-[15px] font-semibold text-neutral-100"
          >
            {scene.title}
          </h3>
          <p className="truncate text-xs text-neutral-400">
            {scene.mood} · {aspectRatio} · 60fps
          </p>
        </div>
        <span className="shrink-0 text-[11px] font-semibold tracking-wide text-sky-300/90">
          Vortex Cinema Engine
        </span>
      </div>

      {/* Sandboxed 16:9 / 9:16 Live 60fps Viewport */}
      <div
        className={`relative w-full bg-[#04050A] ${
          isFullscreen
            ? 'flex-1'
            : aspectRatio === '9:16'
              ? 'aspect-[9/16]'
              : 'aspect-video'
        }`}
      >
        <iframe
          ref={iframeRef}
          title={scene.title}
          srcDoc={srcDoc}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          allow="fullscreen"
          data-testid="cinema-canvas-iframe"
          className="block h-full w-full border-0 bg-[#04050A]"
        />

        {!isReady && !hasRuntimeError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#06070D]/80 text-xs font-medium text-neutral-300">
            Initializing 60fps scene…
          </div>
        )}

        {/* Subtle bottom-right watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 bottom-2.5 rounded-full border border-cyan-400/35 bg-[#050811]/75 px-2.5 py-1 text-[10px] font-bold tracking-wide text-cyan-100 backdrop-blur-md"
        >
          Vortex AI
        </div>
      </div>

      {/* Clean Control Bar: Play/Pause, Replay, Mute/Unmute, Regenerate, Fullscreen */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-[#121219]/95 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="cinema-play-pause"
            onClick={handlePlayPause}
            aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#3B82F6]/50 bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_14px_rgba(37,99,235,0.28)] transition hover:bg-[#3B82F6] active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>

          <button
            type="button"
            data-testid="cinema-replay"
            onClick={handleReplay}
            aria-label="Replay animation"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Replay</span>
          </button>

          <button
            type="button"
            data-testid="cinema-mute-toggle"
            onClick={handleMuteToggle}
            aria-pressed={!isMuted}
            aria-label={isMuted ? 'Unmute ambient sound' : 'Mute ambient sound'}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
              !isMuted
                ? 'border-sky-400/60 bg-[#2563EB]/30 text-sky-100'
                : 'border-white/12 bg-[#1A1A22] text-neutral-200 hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white'
            }`}
          >
            {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span>{isMuted ? 'Unmute' : 'Sound On'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="cinema-regenerate"
            onClick={onRegenerateScene}
            aria-label="Regenerate animation"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3 py-1.5 text-xs font-semibold text-neutral-200 transition hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            <RefreshCw className="h-3.5 w-3.5 text-sky-400" />
            <span>Regenerate</span>
          </button>

          <button
            type="button"
            data-testid="cinema-fullscreen"
            onClick={() => void handleFullscreenToggle()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#1A1A22] text-neutral-200 transition hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white active:scale-[0.98] shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            {isFullscreen ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
