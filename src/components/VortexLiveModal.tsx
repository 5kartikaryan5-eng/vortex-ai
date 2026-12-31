import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  SwitchCamera,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  LIVE_INPUT_SAMPLE_RATE,
  LIVE_OUTPUT_SAMPLE_RATE,
  LIVE_VIDEO_FRAME_INTERVAL_MS,
  base64ToInt16Pcm,
  buildLiveWebSocketUrl,
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16Pcm,
  int16PcmToBase64,
  int16PcmToFloat32,
  stripBase64DataUrlPrefix,
} from '../utils/liveAudioUtils';
import {
  LIVE_HEARTBEAT_INTERVAL_MS,
  LIVE_MAX_AUTO_RETRIES,
  computeLiveReconnectDelayMs,
  formatLiveDisconnectMessage,
  isSocketReadyForMedia,
  shouldAutoReconnectLive,
} from '../utils/liveReconnect';

interface VortexLiveModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ConnectionPhase = 'connecting' | 'live' | 'error';

export function VortexLiveModal({ isOpen, onClose }: VortexLiveModalProps) {
  const [phase, setPhase] = useState<ConnectionPhase>('connecting');
  const [isCameraOn, setIsCameraOn] = useState<boolean>(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionToken, setSessionToken] = useState<number>(0);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const captureCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const visualizerCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const activeOutputSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef<number>(0);
  const frameIntervalRef = useRef<number | null>(null);
  const wsConnectTimeoutRef = useRef<number | null>(null);
  const heartbeatIntervalRef = useRef<number | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef<number>(0);
  const userEndedRef = useRef<boolean>(false);
  const isSessionLiveRef = useRef<boolean>(false);

  // Refs accessed inside audio/timer callbacks to avoid stale closures
  const isMutedRef = useRef<boolean>(false);
  const isCameraOnRef = useRef<boolean>(true);
  const isAiSpeakingRef = useRef<boolean>(false);
  const inputEnergyRef = useRef<number>(0);
  const outputEnergyRef = useRef<number>(0);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    isCameraOnRef.current = isCameraOn;
  }, [isCameraOn]);

  const stopOutputPlayback = useCallback(() => {
    for (const src of activeOutputSourcesRef.current) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    }
    activeOutputSourcesRef.current.clear();
    nextPlayTimeRef.current = 0;
    isAiSpeakingRef.current = false;
    setIsAiSpeaking(false);
    outputEnergyRef.current = 0;
  }, []);

  const stopVideoStream = useCallback(() => {
    if (frameIntervalRef.current !== null) {
      window.clearInterval(frameIntervalRef.current);
      frameIntervalRef.current = null;
    }
    if (videoStreamRef.current) {
      videoStreamRef.current.getTracks().forEach((track) => track.stop());
      videoStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startVideoStream = useCallback(
    async (mode: 'user' | 'environment') => {
      stopVideoStream();
      if (!navigator.mediaDevices?.getUserMedia) {
        setIsCameraOn(false);
        setStatusNotice('Camera unavailable in this browser — Audio-only mode active');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        videoStreamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setStatusNotice(null);

        frameIntervalRef.current = window.setInterval(() => {
          const ws = wsRef.current;
          const video = videoRef.current;
          if (
            !isCameraOnRef.current ||
            !isSessionLiveRef.current ||
            !isSocketReadyForMedia(ws, WebSocket.OPEN) ||
            !video ||
            video.readyState < 2 ||
            video.videoWidth === 0 ||
            video.videoHeight === 0
          ) {
            return;
          }

          const targetW = 640;
          const targetH = Math.max(
            240,
            Math.round((video.videoHeight / video.videoWidth) * targetW),
          );
          let canvas = captureCanvasRef.current;
          if (!canvas) {
            canvas = document.createElement('canvas');
            captureCanvasRef.current = canvas;
          }
          if (canvas.width !== targetW || canvas.height !== targetH) {
            canvas.width = targetW;
            canvas.height = targetH;
          }
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, targetW, targetH);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          const base64 = stripBase64DataUrlPrefix(dataUrl);
          if (base64 && ws && ws.readyState === WebSocket.OPEN) {
            try {
              ws.send(JSON.stringify({ type: 'video', data: base64 }));
            } catch {
              // Socket closed mid-frame
            }
          }
        }, LIVE_VIDEO_FRAME_INTERVAL_MS);
      } catch {
        setIsCameraOn(false);
        setStatusNotice('Camera unavailable or permission denied — Audio-only mode active');
      }
    },
    [stopVideoStream],
  );

  const stopSocketTimers = useCallback(() => {
    if (wsConnectTimeoutRef.current !== null) {
      window.clearTimeout(wsConnectTimeoutRef.current);
      wsConnectTimeoutRef.current = null;
    }
    if (heartbeatIntervalRef.current !== null) {
      window.clearInterval(heartbeatIntervalRef.current);
      heartbeatIntervalRef.current = null;
    }
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
  }, []);

  const closeActiveSocket = useCallback(() => {
    isSessionLiveRef.current = false;
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        if (
          wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING
        ) {
          wsRef.current.close(1000, 'Client closing');
        }
      } catch {
        // Ignore socket close error
      }
      wsRef.current = null;
    }
  }, []);

  const cleanupAll = useCallback(() => {
    stopSocketTimers();
    stopOutputPlayback();
    stopVideoStream();

    if (processorRef.current) {
      try {
        processorRef.current.disconnect();
        processorRef.current.onaudioprocess = null;
      } catch {
        // Ignore processor disconnect errors
      }
      processorRef.current = null;
    }

    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      if (inputAudioCtxRef.current.state !== 'closed') {
        void inputAudioCtxRef.current.close().catch(() => undefined);
      }
      inputAudioCtxRef.current = null;
    }

    if (outputAudioCtxRef.current) {
      if (outputAudioCtxRef.current.state !== 'closed') {
        void outputAudioCtxRef.current.close().catch(() => undefined);
      }
      outputAudioCtxRef.current = null;
    }

    closeActiveSocket();
  }, [closeActiveSocket, stopOutputPlayback, stopSocketTimers, stopVideoStream]);

  const handleEndCall = useCallback(() => {
    userEndedRef.current = true;
    cleanupAll();
    onClose();
  }, [cleanupAll, onClose]);

  // Manage Esc key to end call cleanly
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleEndCall();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEndCall, isOpen]);

  // Primary WebSocket + Mic + Audio Playback Lifecycle
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    userEndedRef.current = false;
    retryCountRef.current = 0;
    isSessionLiveRef.current = false;
    setPhase('connecting');
    setErrorMessage(null);
    setStatusNotice(null);
    setIsMuted(false);
    setIsCameraOn(true);
    isMutedRef.current = false;
    isCameraOnRef.current = true;

    const playPcm24Chunk = (base64Pcm: string) => {
      const outCtx = outputAudioCtxRef.current;
      if (!outCtx || outCtx.state === 'closed') return;
      if (outCtx.state === 'suspended') {
        void outCtx.resume().catch(() => undefined);
      }

      const int16 = base64ToInt16Pcm(base64Pcm);
      if (int16.length === 0) return;
      const floatSamples = int16PcmToFloat32(int16);
      outputEnergyRef.current = Math.max(outputEnergyRef.current, computeRmsLevel(floatSamples));

      const audioBuffer = outCtx.createBuffer(1, floatSamples.length, LIVE_OUTPUT_SAMPLE_RATE);
      audioBuffer.copyToChannel(new Float32Array(floatSamples), 0);

      const source = outCtx.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(outCtx.destination);

      const now = outCtx.currentTime;
      const startAt = Math.max(now + 0.02, nextPlayTimeRef.current);
      nextPlayTimeRef.current = startAt + audioBuffer.duration;

      activeOutputSourcesRef.current.add(source);
      isAiSpeakingRef.current = true;
      setIsAiSpeaking(true);

      source.onended = () => {
        activeOutputSourcesRef.current.delete(source);
        if (activeOutputSourcesRef.current.size === 0) {
          isAiSpeakingRef.current = false;
          setIsAiSpeaking(false);
          outputEnergyRef.current = 0;
        }
      };

      source.start(startAt);
    };

    const boot = async () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

        const outCtx = new AudioCtx({ sampleRate: LIVE_OUTPUT_SAMPLE_RATE });
        if (cancelled) {
          void outCtx.close().catch(() => undefined);
          return;
        }
        outputAudioCtxRef.current = outCtx;
        if (outCtx.state === 'suspended') {
          await outCtx.resume().catch(() => undefined);
        }

        const connectSocket = (isRetry = false) => {
          if (cancelled || userEndedRef.current) return;

          stopSocketTimers();
          closeActiveSocket();

          if (isRetry) {
            setPhase('connecting');
            setStatusNotice('Reconnecting live session…');
          }

          const baseWsUrl = buildLiveWebSocketUrl(window.location.protocol, window.location.host);
          const wsUrl = isRetry ? `${baseWsUrl}?resume=1` : baseWsUrl;
          const ws = new WebSocket(wsUrl);
          wsRef.current = ws;
          let handledFailure = false;

          const clearConnectTimeout = () => {
            if (wsConnectTimeoutRef.current !== null) {
              window.clearTimeout(wsConnectTimeoutRef.current);
              wsConnectTimeoutRef.current = null;
            }
          };

          const handleSocketFailure = (rawReason?: string, closeCode?: number) => {
            if (handledFailure || cancelled || userEndedRef.current) return;
            handledFailure = true;
            isSessionLiveRef.current = false;
            clearConnectTimeout();
            if (heartbeatIntervalRef.current !== null) {
              window.clearInterval(heartbeatIntervalRef.current);
              heartbeatIntervalRef.current = null;
            }

            const isMissingKey = /missing api key|api key/i.test(rawReason || '');
            if (
              !isMissingKey &&
              shouldAutoReconnectLive({
                cancelled,
                userEnded: userEndedRef.current,
                retryCount: retryCountRef.current,
                maxRetries: LIVE_MAX_AUTO_RETRIES,
                closeCode,
              })
            ) {
              const delayMs = computeLiveReconnectDelayMs(retryCountRef.current);
              retryCountRef.current += 1;
              setPhase('connecting');
              setErrorMessage(null);
              setStatusNotice(`Reconnecting live session… (${retryCountRef.current}/${LIVE_MAX_AUTO_RETRIES})`);
              reconnectTimerRef.current = window.setTimeout(() => {
                connectSocket(true);
              }, delayMs);
              return;
            }

            setPhase('error');
            setStatusNotice(null);
            setErrorMessage(formatLiveDisconnectMessage(rawReason));
          };

          wsConnectTimeoutRef.current = window.setTimeout(() => {
            if (cancelled || userEndedRef.current) return;
            if (!isSessionLiveRef.current) {
              try {
                ws.close();
              } catch {
                // Ignore socket close error
              }
              handleSocketFailure('Live connection timed out.');
            }
          }, 15000);

          ws.onopen = () => {
            if (cancelled || userEndedRef.current) return;
            if (heartbeatIntervalRef.current !== null) {
              window.clearInterval(heartbeatIntervalRef.current);
            }
            heartbeatIntervalRef.current = window.setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                try {
                  ws.send(JSON.stringify({ type: 'ping' }));
                } catch {
                  // Ignore transient ping write error
                }
              }
            }, LIVE_HEARTBEAT_INTERVAL_MS);
          };

          ws.onmessage = (event) => {
            if (cancelled || userEndedRef.current) return;
            try {
              const msg = JSON.parse(event.data as string) as {
                type?: string;
                data?: string;
                text?: string;
                message?: string;
                code?: number;
                reason?: string;
              };

              if (msg.type === 'pong') {
                return;
              } else if (msg.type === 'connected') {
                clearConnectTimeout();
                isSessionLiveRef.current = true;
                retryCountRef.current = 0;
                setPhase('live');
                setErrorMessage(null);
                setStatusNotice(null);
              } else if (msg.type === 'reconnecting') {
                setStatusNotice('Reconnecting live audio stream…');
              } else if (msg.type === 'audio' && msg.data) {
                playPcm24Chunk(msg.data);
              } else if (msg.type === 'interrupted') {
                stopOutputPlayback();
              } else if (msg.type === 'turnComplete') {
                // Spoken turn finished cleanly
              } else if (msg.type === 'closed') {
                handleSocketFailure(msg.reason, msg.code);
              } else if (msg.type === 'error') {
                handleSocketFailure(msg.message);
              }
            } catch {
              // Ignore malformed socket frames
            }
          };

          ws.onerror = () => {
            handleSocketFailure('Live WebSocket connection interrupted.');
          };

          ws.onclose = (evt) => {
            handleSocketFailure(evt?.reason || 'Live conversation interrupted.', evt?.code);
          };
        };

        connectSocket(false);

        // Start microphone capture
        if (navigator.mediaDevices?.getUserMedia) {
          try {
            const micStream = await navigator.mediaDevices.getUserMedia({
              audio: {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
                channelCount: 1,
              },
              video: false,
            });
            if (cancelled) {
              micStream.getTracks().forEach((t) => t.stop());
              return;
            }
            audioStreamRef.current = micStream;

            const inCtx = new AudioCtx({ sampleRate: LIVE_INPUT_SAMPLE_RATE });
            if (cancelled) {
              micStream.getTracks().forEach((t) => t.stop());
              void inCtx.close().catch(() => undefined);
              return;
            }
            inputAudioCtxRef.current = inCtx;
            if (inCtx.state === 'suspended') {
              await inCtx.resume().catch(() => undefined);
            }

            const micSource = inCtx.createMediaStreamSource(micStream);
            const processor = inCtx.createScriptProcessor(2048, 1, 1);
            const silentGain = inCtx.createGain();
            silentGain.gain.value = 0;

            processor.onaudioprocess = (e) => {
              if (cancelled || isMutedRef.current) {
                inputEnergyRef.current = 0;
                return;
              }
              const raw = e.inputBuffer.getChannelData(0);
              const level = computeRmsLevel(raw);
              inputEnergyRef.current = level;

              const activeWs = wsRef.current;
              if (
                !isSessionLiveRef.current ||
                !isSocketReadyForMedia(activeWs, WebSocket.OPEN)
              ) {
                return;
              }

              const downsampled = downsampleFloat32(raw, inCtx.sampleRate, LIVE_INPUT_SAMPLE_RATE);
              const pcm16 = float32ToInt16Pcm(downsampled);
              const base64 = int16PcmToBase64(pcm16);
              try {
                if (activeWs && activeWs.readyState === WebSocket.OPEN) {
                  activeWs.send(JSON.stringify({ type: 'audio', data: base64 }));
                }
              } catch {
                // Socket closed mid-packet
              }
            };

            micSource.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(inCtx.destination);
            processorRef.current = processor;
          } catch {
            setIsMuted(true);
            isMutedRef.current = true;
            setStatusNotice('Microphone permission blocked — Enable mic to speak live');
          }
        }

        if (!cancelled) {
          void startVideoStream('user');
        }
      } catch (err) {
        if (!cancelled) {
          setPhase('error');
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to start Vortex Live Conversation.',
          );
        }
      }
    };

    void boot();

    return () => {
      cancelled = true;
      cleanupAll();
    };
  }, [cleanupAll, closeActiveSocket, isOpen, sessionToken, startVideoStream, stopOutputPlayback, stopSocketTimers]);

  // Glowing Blue Animated Voice Visualizer Canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = visualizerCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let frameId = 0;
    let smoothLevel = 0.08;
    let phaseT = 0;

    const draw = () => {
      const targetLevel = Math.max(
        isAiSpeakingRef.current ? Math.max(0.28, outputEnergyRef.current) : 0,
        !isMutedRef.current ? inputEnergyRef.current : 0,
      );
      smoothLevel += (targetLevel - smoothLevel) * 0.22;
      outputEnergyRef.current *= 0.88;
      phaseT += 0.065 + smoothLevel * 0.08;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const barCount = 28;
      const maxBarH = h * 0.36;

      // Ambient glowing blue radial core
      const glowRadius = Math.min(w, h) * (0.28 + smoothLevel * 0.14);
      const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowRadius);
      glow.addColorStop(0, `rgba(59, 130, 246, ${(0.28 + smoothLevel * 0.38).toFixed(3)})`);
      glow.addColorStop(0.5, `rgba(37, 99, 235, ${(0.14 + smoothLevel * 0.2).toFixed(3)})`);
      glow.addColorStop(1, 'rgba(6, 6, 9, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Symmetric glowing electric-blue waveform bars
      const totalWidth = Math.min(w * 0.78, barCount * 10);
      const step = totalWidth / barCount;
      const startX = cx - totalWidth * 0.5 + step * 0.5;

      for (let i = 0; i < barCount; i++) {
        const normDist = Math.abs(i - (barCount - 1) * 0.5) / ((barCount - 1) * 0.5);
        const envelope = 1 - normDist * 0.65;
        const wave =
          0.35 +
          0.65 *
            Math.abs(
              Math.sin(phaseT + i * 0.38) * 0.65 + Math.cos(phaseT * 0.7 - i * 0.22) * 0.35,
            );
        const barH = Math.max(6, (8 + maxBarH * (0.18 + smoothLevel * 1.15) * wave) * envelope);
        const bx = startX + i * step;
        const by = cy - barH * 0.5;

        ctx.fillStyle = isAiSpeakingRef.current
          ? `rgba(96, 165, 250, ${(0.72 + smoothLevel * 0.28).toFixed(3)})`
          : `rgba(59, 130, 246, ${(0.6 + smoothLevel * 0.35).toFixed(3)})`;
        ctx.beginPath();
        ctx.roundRect(bx - 2.2, by, 4.4, barH, 999);
        ctx.fill();
      }

      frameId = requestAnimationFrame(draw);
    };

    frameId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frameId);
  }, [isOpen]);

  const handleToggleCamera = () => {
    if (isCameraOn) {
      setIsCameraOn(false);
      isCameraOnRef.current = false;
      stopVideoStream();
    } else {
      setIsCameraOn(true);
      isCameraOnRef.current = true;
      void startVideoStream(facingMode);
    }
  };

  const handleSwitchCamera = () => {
    const nextMode = facingMode === 'user' ? 'environment' : 'user';
    setFacingMode(nextMode);
    if (!isCameraOn) {
      setIsCameraOn(true);
      isCameraOnRef.current = true;
    }
    void startVideoStream(nextMode);
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (audioStreamRef.current) {
        audioStreamRef.current.getAudioTracks().forEach((t) => {
          t.enabled = !next;
        });
      }
      return next;
    });
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vortex Live Conversation"
      data-testid="vortex-live-modal"
      className="absolute inset-0 z-50 flex flex-col bg-[#060609] text-neutral-100"
    >
      {/* Subtle Ambient Electric Blue Horizon Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,rgba(37,99,235,0.14),transparent_60%)]"
      />

      {/* Top Header */}
      <header className="relative z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#0B0B10]/85 px-4 py-3.5 backdrop-blur-xl sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#3B82F6]/55 bg-[#2563EB]/20 text-sky-300 shadow-[0_0_16px_rgba(37,99,235,0.35)]">
            <AudioLines className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-[var(--font-display)] text-base sm:text-lg font-semibold text-neutral-100">
              Vortex Live Conversation
            </h2>
            <p className="flex items-center gap-1.5 text-xs text-neutral-400">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  phase === 'error'
                    ? 'bg-rose-400'
                    : isAiSpeaking
                      ? 'bg-[#38BDF8] shadow-[0_0_8px_#38BDF8]'
                      : phase === 'live'
                        ? 'bg-emerald-400 shadow-[0_0_8px_#34D399]'
                        : 'bg-amber-400 animate-pulse'
                }`}
              />
              <span>
                {phase === 'error'
                  ? 'Disconnected'
                  : isAiSpeaking
                    ? 'Vortex speaking… (speak anytime to interrupt)'
                    : phase === 'live'
                      ? isCameraOn
                        ? 'Live • Camera & Voice active'
                        : 'Live • Audio-Only mode'
                      : 'Connecting to Vortex Live…'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isCameraOn && (
            <button
              type="button"
              onClick={handleSwitchCamera}
              data-testid="live-switch-camera-btn"
              aria-label={`Switch to ${facingMode === 'user' ? 'rear' : 'front'} camera`}
              title="Switch Front / Rear Camera"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#3B82F6]/45 bg-[#2563EB]/16 px-3 text-xs font-semibold text-sky-200 transition-all hover:border-sky-400/75 hover:bg-[#2563EB]/28 hover:text-white hover:shadow-[0_0_16px_rgba(59,130,246,0.38)] active:scale-95"
            >
              <SwitchCamera className="h-4 w-4" />
              <span className="hidden sm:inline">
                {facingMode === 'user' ? 'Front' : 'Rear'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleEndCall}
            aria-label="Close Vortex Live Conversation"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#14141A] text-neutral-300 transition-colors hover:border-white/25 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Camera / Audio-Only Stage */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-hidden p-4 sm:p-6">
        <div className="relative flex h-full w-full max-w-4xl flex-col items-center justify-center overflow-hidden rounded-3xl border border-white/10 bg-[#0B0B10]/90 shadow-[0_24px_64px_rgba(0,0,0,0.75)]">
          {/* Live Camera Stream */}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            data-testid="live-camera-video"
            className={`h-full w-full object-cover transition-opacity duration-300 ${
              facingMode === 'user' ? '-scale-x-100' : ''
            } ${isCameraOn ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'}`}
          />

          {/* Audio-Only Glowing Blue Voice Orb & Waveform Centerpiece */}
          {!isCameraOn && (
            <div
              data-testid="live-audio-only-stage"
              className="flex flex-col items-center justify-center px-6 text-center"
            >
              <div className="relative mb-5 flex h-32 w-32 sm:h-40 sm:w-40 items-center justify-center rounded-full border border-[#3B82F6]/45 bg-[#10121C] shadow-[0_0_48px_rgba(37,99,235,0.32)]">
                <div
                  className={`absolute inset-0 rounded-full border border-sky-400/35 ${
                    isAiSpeaking ? 'animate-ping opacity-40' : 'opacity-20'
                  }`}
                />
                <AudioLines className="h-12 w-12 sm:h-14 sm:w-14 text-sky-400 drop-shadow-[0_0_16px_rgba(56,189,248,0.65)]" />
              </div>
              <p className="text-sm sm:text-base font-medium text-neutral-200">
                Audio-Only Live Conversation
              </p>
              <p className="mt-1 text-xs text-neutral-400">
                Tap Camera below anytime to stream live video
              </p>
            </div>
          )}

          {/* Unified Non-Overlapping Top Stage Overlays */}
          <div className="pointer-events-none absolute inset-x-3 top-3 z-30 flex flex-col items-center gap-2.5 sm:inset-x-4 sm:top-4">
            {(statusNotice || errorMessage) && (
              <div className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-white/12 bg-[#111118]/92 px-3.5 py-1.5 text-[11px] sm:text-xs text-neutral-200 backdrop-blur-xl shadow-lg">
                <span className="truncate">{errorMessage || statusNotice}</span>
                {phase === 'error' && (
                  <button
                    type="button"
                    onClick={() => setSessionToken((t) => t + 1)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#2563EB] px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-[#3B82F6]"
                  >
                    <RefreshCw className="h-3 w-3" />
                    <span>Reconnect</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bottom Floating Glowing Blue Waveform Visualizer */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center bg-gradient-to-t from-[#060609]/95 via-[#060609]/65 to-transparent px-4 pt-10 pb-4">
            <canvas
              ref={visualizerCanvasRef}
              width={420}
              height={76}
              data-testid="live-voice-visualizer"
              aria-hidden="true"
              className="h-[64px] w-full max-w-[380px]"
            />
          </div>
        </div>
      </main>

      {/* Bottom Controls Dock */}
      <footer className="relative z-10 flex items-center justify-center px-3 pb-6 pt-2 sm:px-4">
        <div className="flex items-center gap-2 sm:gap-3.5 rounded-2xl border border-white/12 bg-[#111116]/95 px-3 py-2.5 sm:px-4 sm:py-3 backdrop-blur-xl shadow-[0_14px_40px_rgba(0,0,0,0.75)]">
          {/* Camera Toggle Button */}
          <button
            type="button"
            onClick={handleToggleCamera}
            data-testid="live-camera-toggle-btn"
            aria-label={isCameraOn ? 'Turn camera off' : 'Turn camera on'}
            aria-pressed={isCameraOn}
            className={`inline-flex h-11 sm:h-12 items-center gap-1.5 sm:gap-2 rounded-xl border px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 ${
              isCameraOn
                ? 'border-[#3B82F6]/65 bg-[#2563EB]/24 text-white shadow-[0_0_20px_rgba(37,99,235,0.4)] hover:bg-[#2563EB]/36 hover:shadow-[0_0_26px_rgba(56,189,248,0.52)] active:scale-95'
                : 'border-white/14 bg-[#191922] text-neutral-300 hover:border-[#3B82F6]/50 hover:bg-[#2563EB]/16 hover:text-white active:scale-95'
            }`}
          >
            {isCameraOn ? <Video className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-sky-300" /> : <VideoOff className="h-4 w-4 sm:h-4.5 sm:w-4.5" />}
            <span>{isCameraOn ? 'Camera ON' : 'Camera OFF'}</span>
          </button>

          {/* Mute / Unmute Mic Button */}
          <button
            type="button"
            onClick={handleToggleMute}
            data-testid="live-mic-toggle-btn"
            aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
            aria-pressed={!isMuted}
            className={`inline-flex h-11 sm:h-12 items-center gap-1.5 sm:gap-2 rounded-xl border px-3 sm:px-4 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-sky-400 ${
              !isMuted
                ? 'border-[#3B82F6]/65 bg-[#2563EB]/24 text-white shadow-[0_0_20px_rgba(37,99,235,0.4)] hover:bg-[#2563EB]/36 hover:shadow-[0_0_26px_rgba(56,189,248,0.52)] active:scale-95'
                : 'border-amber-400/45 bg-amber-500/16 text-amber-200 hover:bg-amber-500/25 active:scale-95'
            }`}
          >
            {isMuted ? <MicOff className="h-4 w-4 sm:h-4.5 sm:w-4.5" /> : <Mic className="h-4 w-4 sm:h-4.5 sm:w-4.5 text-sky-300" />}
            <span>{isMuted ? 'Muted' : 'Mic ON'}</span>
          </button>

          {/* Red End Conversation Button */}
          <button
            type="button"
            onClick={handleEndCall}
            data-testid="live-end-call-btn"
            aria-label="End conversation"
            className="inline-flex h-11 sm:h-12 items-center gap-1.5 rounded-xl border border-rose-400/60 bg-rose-600 px-3 sm:px-4 text-[10px] sm:text-[11px] font-semibold text-white shadow-[0_0_24px_rgba(225,29,72,0.5)] transition-all hover:bg-rose-500 hover:shadow-[0_0_30px_rgba(244,63,94,0.65)] active:scale-95 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-rose-300"
          >
            <PhoneOff className="h-3.5 w-3.5 shrink-0" />
            <span>End Conversation</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
