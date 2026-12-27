import { useEffect, useState } from 'react';
import { Coffee, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { formatTimerClock } from '../utils/studyUtils';

type TimerMode = 'focus' | 'shortBreak' | 'longBreak';

const MODE_CONFIG: Record<TimerMode, { label: string; minutes: number; accent: string }> = {
  focus: { label: '25m Study', minutes: 25, accent: '#3B82F6' },
  shortBreak: { label: '5m Break', minutes: 5, accent: '#34D399' },
  longBreak: { label: '15m Rest', minutes: 15, accent: '#94A3B8' },
};

const CYCLES_STORAGE_KEY = 'vortex_pomodoro_cycles_v1';

function loadStoredCycles(): number {
  try {
    const raw = localStorage.getItem(CYCLES_STORAGE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.6);
  } catch {
    // Ignore audio context restrictions gracefully
  }
}

export function PomodoroTimer() {
  const [mode, setMode] = useState<TimerMode>('focus');
  const [secondsLeft, setSecondsLeft] = useState<number>(MODE_CONFIG.focus.minutes * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [completedCycles, setCompletedCycles] = useState<number>(loadStoredCycles);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CYCLES_STORAGE_KEY, String(completedCycles));
    } catch {
      // Ignore storage errors
    }
  }, [completedCycles]);

  useEffect(() => {
    if (!isRunning) return;
    const timerId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timerId);
          setIsRunning(false);
          playGentleChime();
          if (mode === 'focus') {
            setCompletedCycles((c) => c + 1);
            setStatusBanner('Study sprint complete! Take a refreshing 5-minute break.');
          } else {
            setStatusBanner('Break finished — ready for your next focused session.');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timerId);
  }, [isRunning, mode]);

  const handleSelectMode = (nextMode: TimerMode) => {
    setIsRunning(false);
    setMode(nextMode);
    setSecondsLeft(MODE_CONFIG[nextMode].minutes * 60);
    setStatusBanner(null);
  };

  const handleReset = () => {
    setIsRunning(false);
    setSecondsLeft(MODE_CONFIG[mode].minutes * 60);
    setStatusBanner(null);
  };

  const totalDuration = MODE_CONFIG[mode].minutes * 60;
  const elapsedFraction = totalDuration > 0 ? (totalDuration - secondsLeft) / totalDuration : 0;
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.min(Math.max(elapsedFraction, 0), 1));
  const activeColor = MODE_CONFIG[mode].accent;

  return (
    <section
      aria-label="Pomodoro Focus Timer"
      className="vortex-glass flex flex-col justify-between rounded-2xl border border-white/10 p-5 shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#17171D] text-neutral-200">
              <Timer className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-[var(--font-display)] text-base font-semibold text-neutral-100">
                Pomodoro Focus Timer
              </h3>
              <p className="text-xs text-neutral-400">25m study &amp; 5m break sprints</p>
            </div>
          </div>
          <div className="shrink-0 whitespace-nowrap rounded-lg border border-white/10 bg-[#16161C] px-2.5 py-1 text-xs font-medium text-neutral-300 tabular-nums">
            {completedCycles} {completedCycles === 1 ? 'cycle' : 'cycles'}
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#111116] p-1">
          {(['focus', 'shortBreak', 'longBreak'] as TimerMode[]).map((m) => {
            const active = mode === m;
            return (
              <button
                key={m}
                type="button"
                onClick={() => handleSelectMode(m)}
                data-testid={`pomodoro-mode-${m}`}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'border border-[#3B82F6]/55 bg-[#2563EB] text-white shadow-[0_0_16px_rgba(37,99,235,0.38)]'
                    : 'text-neutral-400 hover:bg-white/[0.06] hover:text-neutral-200'
                }`}
              >
                {m !== 'focus' && <Coffee className="h-3 w-3 shrink-0" />}
                <span>{MODE_CONFIG[m].label}</span>
              </button>
            );
          })}
        </div>

        {/* Circular SVG Ring + Digital Readout */}
        <div className="my-5 flex flex-col items-center justify-center">
          <div className="relative flex h-36 w-36 items-center justify-center">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="7"
              />
              <circle
                cx="60"
                cy="60"
                r={radius}
                fill="none"
                stroke={activeColor}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span
                data-testid="pomodoro-clock"
                className="font-mono text-3xl font-bold tracking-tight text-white tabular-nums"
              >
                {formatTimerClock(secondsLeft)}
              </span>
              <span className="mt-0.5 text-[11px] font-medium text-neutral-400">
                {mode === 'focus' ? 'Deep Focus' : 'Recharge'}
              </span>
            </div>
          </div>

          {statusBanner && (
            <p className="mt-2 rounded-lg border border-emerald-400/30 bg-emerald-500/12 px-3 py-1.5 text-center text-xs text-emerald-200">
              {statusBanner}
            </p>
          )}
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          data-testid="pomodoro-toggle-btn"
          data-sound={isRunning ? 'tap' : 'primary'}
          onClick={() => {
            setStatusBanner(null);
            if (secondsLeft === 0) {
              setSecondsLeft(MODE_CONFIG[mode].minutes * 60);
            }
            setIsRunning((prev) => !prev);
          }}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#3B82F6]/55 bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(37,99,235,0.34)] transition-all hover:bg-[#3B82F6] hover:shadow-[0_0_24px_rgba(59,130,246,0.5)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
        >
          {isRunning ? (
            <>
              <Pause className="h-4 w-4 fill-current" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" />
              <span>{secondsLeft === totalDuration ? 'Start Focus' : 'Resume'}</span>
            </>
          )}
        </button>

        <button
          type="button"
          data-testid="pomodoro-reset-btn"
          onClick={handleReset}
          aria-label="Reset timer"
          className="inline-flex h-10 w-11 items-center justify-center rounded-xl border border-white/12 bg-[#16161C] text-neutral-300 transition-all hover:border-[#3B82F6]/55 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.32)] active:scale-95 focus-visible:outline-2 focus-visible:outline-[#3B82F6]"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
