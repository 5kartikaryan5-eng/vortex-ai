import React, { useEffect, useRef, useState } from 'react';
import { Download, Maximize2, Minimize2, Pause, Play, RefreshCw, RotateCcw, Volume2, VolumeX } from 'lucide-react';

export type PhotoMotionKind = 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'orbit';

interface AnimatedPhotoPlayerProps {
  imageUrl: string;
  motion?: PhotoMotionKind;
  aspectRatio?: '16:9' | '9:16' | '1:1';
  title?: string;
  onRegenerate?: () => void;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
}

function createAmbientParticles(count: number, width: number, height: number): Particle[] {
  return Array.from({ length: count }, (_, idx) => {
    const seed = (idx * 9301 + 49297) % 233280;
    const rng = seed / 233280;
    const seed2 = ((idx + 17) * 7919 + 12347) % 233280;
    const rng2 = seed2 / 233280;
    return {
      x: rng * width,
      y: rng2 * height,
      r: 1.2 + (idx % 4) * 0.75,
      vx: (rng - 0.5) * 14,
      vy: -8 - (idx % 5) * 4.5,
      alpha: 0.25 + (idx % 3) * 0.18,
    };
  });
}

export const AnimatedPhotoPlayer: React.FC<AnimatedPhotoPlayerProps> = ({
  imageUrl,
  motion = 'zoom_in',
  aspectRatio = '16:9',
  title = 'Animated Scene',
  onRegenerate,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [replayTick, setReplayTick] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [progress, setProgress] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);

  const dims =
    aspectRatio === '9:16'
      ? { width: 540, height: 960 }
      : aspectRatio === '1:1'
        ? { width: 720, height: 720 }
        : { width: 960, height: 540 };

  useEffect(() => {
    setImgLoaded(false);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      setImgLoaded(true);
    };
    img.src = imageUrl;
    return () => {
      img.onload = null;
    };
  }, [imageUrl]);

  // Ambient soundscape (gentle harmonic pad unlocked only when user unmutes)
  useEffect(() => {
    if (isMuted || !isPlaying) {
      if (gainNodeRef.current && audioCtxRef.current) {
        gainNodeRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.2);
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        const ctx = new AudioCtx();
        const masterGain = ctx.createGain();
        masterGain.gain.value = 0;
        masterGain.connect(ctx.destination);

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        osc1.type = 'sine';
        osc2.type = 'triangle';
        osc1.frequency.value = 110;
        osc2.frequency.value = 164.81;
        const g1 = ctx.createGain();
        g1.gain.value = 0.08;
        const g2 = ctx.createGain();
        g2.gain.value = 0.035;
        osc1.connect(g1).connect(filter);
        osc2.connect(g2).connect(filter);
        filter.connect(masterGain);
        osc1.start();
        osc2.start();

        audioCtxRef.current = ctx;
        gainNodeRef.current = masterGain;
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      gainNodeRef.current?.gain.setTargetAtTime(0.45, audioCtxRef.current.currentTime, 0.35);
    } catch {
      // Ignore audio init errors on restricted browsers
    }
  }, [isMuted, isPlaying]);

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!imgLoaded) return;
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const particles = createAmbientParticles(34, dims.width, dims.height);
    const DURATION_MS = 8000;
    let rafId = 0;
    let startTs = performance.now();
    let lastTs = startTs;

    const drawFrame = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const elapsed = (ts - startTs) % DURATION_MS;
      const t = elapsed / DURATION_MS;
      const ease = 0.5 - Math.cos(t * Math.PI * 2) * 0.5;
      setProgress(Math.round(t * 100));

      ctx.clearRect(0, 0, dims.width, dims.height);

      // Compute cover scaling
      const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
      const canvasAspect = dims.width / dims.height;
      let baseW = dims.width;
      let baseH = dims.height;
      if (imgAspect > canvasAspect) {
        baseW = dims.height * imgAspect;
      } else {
        baseH = dims.width / imgAspect;
      }

      let scale = 1.06;
      let offsetX = 0;
      let offsetY = 0;
      if (motion === 'zoom_in') {
        scale = 1.02 + ease * 0.14;
      } else if (motion === 'zoom_out') {
        scale = 1.16 - ease * 0.14;
      } else if (motion === 'pan_left') {
        scale = 1.14;
        offsetX = (0.5 - ease) * (dims.width * 0.08);
      } else if (motion === 'pan_right') {
        scale = 1.14;
        offsetX = (ease - 0.5) * (dims.width * 0.08);
      } else {
        scale = 1.12;
        offsetX = Math.sin(t * Math.PI * 2) * 18;
        offsetY = Math.cos(t * Math.PI * 2) * 10;
      }

      const drawW = baseW * scale;
      const drawH = baseH * scale;
      const drawX = (dims.width - drawW) / 2 + offsetX;
      const drawY = (dims.height - drawH) / 2 + offsetY;

      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      // Subtle atmospheric light sweep
      const sweepX = -dims.width * 0.4 + t * dims.width * 1.8;
      const sweep = ctx.createLinearGradient(sweepX, 0, sweepX + dims.width * 0.45, dims.height);
      sweep.addColorStop(0, 'rgba(255,255,255,0)');
      sweep.addColorStop(0.5, 'rgba(191,219,254,0.11)');
      sweep.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sweep;
      ctx.fillRect(0, 0, dims.width, dims.height);

      // Floating glowing dust motes
      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.y < -8) {
          p.y = dims.height + 8;
        }
        if (p.x < -8) p.x = dims.width + 8;
        if (p.x > dims.width + 8) p.x = -8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(224,242,254,${p.alpha})`;
        ctx.fill();
      }

      // Soft cinematic vignette
      const vig = ctx.createRadialGradient(
        dims.width / 2,
        dims.height / 2,
        dims.height * 0.32,
        dims.width / 2,
        dims.height / 2,
        dims.width * 0.72,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(7,7,11,0.42)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, dims.width, dims.height);

      if (isPlaying) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    if (isPlaying) {
      rafId = requestAnimationFrame(drawFrame);
    } else {
      drawFrame(performance.now());
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [dims.height, dims.width, imgLoaded, isPlaying, motion, replayTick]);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(document.fullscreenElement === containerRef.current);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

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
      // Ignore restricted fullscreen requests
    }
  };

  const handleDownloadVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isRecording || typeof MediaRecorder === 'undefined') return;
    setIsRecording(true);
    setIsPlaying(true);

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/mp4')
        ? 'video/mp4'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
          ? 'video/webm;codecs=vp9'
          : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const done = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });
      recorder.start();
      await new Promise((r) => window.setTimeout(r, 4500));
      recorder.stop();
      const blob = await done;
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vortex-cinema-${Date.now()}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setIsRecording(false);
    }
  };

  return (
    <div
      ref={containerRef}
      data-testid="animated-photo-player"
      className={`group relative overflow-hidden border border-white/12 bg-[#0B0B10] shadow-[0_12px_36px_rgba(0,0,0,0.5)] ${
        isFullscreen ? 'flex h-full w-full items-center justify-center rounded-none border-0 bg-black' : 'rounded-2xl'
      }`}
    >
      <canvas
        ref={canvasRef}
        width={dims.width}
        height={dims.height}
        aria-label={title}
        className="block h-auto w-full object-cover"
      />
      {!imgLoaded && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0D0D13] text-xs text-neutral-300">
          Preparing animated photo…
        </div>
      )}

      {/* Sleek bottom controls bar */}
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2.5 pt-6">
        <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-sky-400 transition-[width] duration-100"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition hover:border-sky-400/60 hover:bg-[#2563EB]/30"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setReplayTick((v) => v + 1);
                setIsPlaying(true);
              }}
              aria-label="Replay animation"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition hover:border-sky-400/60 hover:bg-[#2563EB]/30"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute ambient audio' : 'Mute ambient audio'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition hover:border-sky-400/60 hover:bg-[#2563EB]/30"
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
            {onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                aria-label="Regenerate animation"
                className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition hover:border-sky-400/60 hover:bg-[#2563EB]/30"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleDownloadVideo()}
              disabled={isRecording || !imgLoaded}
              aria-label="Download HD video"
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-sky-400/45 bg-[#2563EB]/30 px-3 text-[11px] font-semibold text-white backdrop-blur-md transition hover:bg-[#2563EB]/50 disabled:opacity-60"
            >
              <Download className="h-3.5 w-3.5" />
              <span>{isRecording ? 'Exporting…' : 'Download HD'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleFullscreenToggle()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-black/50 text-white backdrop-blur-md transition hover:border-sky-400/60 hover:bg-[#2563EB]/30"
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
