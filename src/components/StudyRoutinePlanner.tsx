import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  Circle,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  EducationBoard,
  EducationGrade,
  RoutineTask,
  StudyLanguage,
  StudyRoutinePlan,
} from '../types/study';
import { fetchWithAutoRetry, toFriendlyClientErrorMessage } from '../utils/resilience';
import { computeRoutineProgress } from '../utils/studyUtils';

interface StudyRoutinePlannerProps {
  board: EducationBoard;
  grade: EducationGrade;
  language: StudyLanguage;
}

const ROUTINE_STORAGE_KEY = 'vortex_study_routine_v1';

const DEFAULT_ROUTINE: StudyRoutinePlan = {
  title: 'Balanced Smart Study Plan',
  summary: 'Sample zero-stress routine with active recall & breaks. Generate a custom AI plan anytime!',
  updatedAt: Date.now(),
  items: [
    {
      id: 'default-1',
      timeSlot: '04:00 PM – 04:50 PM',
      durationLabel: '50 mins',
      subject: 'Core Concept Study',
      activity: 'Read & understand new chapter concepts step-by-step',
      type: 'study',
      completed: false,
    },
    {
      id: 'default-2',
      timeSlot: '04:50 PM – 05:05 PM',
      durationLabel: '15 mins',
      subject: 'Mind Refresh Break',
      activity: 'Hydrate, stretch & step away from screens',
      type: 'break',
      completed: false,
    },
    {
      id: 'default-3',
      timeSlot: '05:05 PM – 05:55 PM',
      durationLabel: '50 mins',
      subject: 'Practice & Numericals',
      activity: 'Solve important questions & attempt 5-MCQ self quiz',
      type: 'study',
      completed: false,
    },
    {
      id: 'default-4',
      timeSlot: '05:55 PM – 06:25 PM',
      durationLabel: '30 mins',
      subject: 'Active Recall Revision',
      activity: 'Review short notes, formulas & memory tricks',
      type: 'revision',
      completed: false,
    },
  ],
};

function loadStoredRoutine(): StudyRoutinePlan {
  try {
    const raw = localStorage.getItem(ROUTINE_STORAGE_KEY);
    if (!raw) return DEFAULT_ROUTINE;
    const parsed = JSON.parse(raw) as StudyRoutinePlan;
    if (parsed && Array.isArray(parsed.items)) {
      return parsed;
    }
    return DEFAULT_ROUTINE;
  } catch {
    return DEFAULT_ROUTINE;
  }
}

export function StudyRoutinePlanner({ board, grade, language }: StudyRoutinePlannerProps) {
  const [plan, setPlan] = useState<StudyRoutinePlan>(loadStoredRoutine);
  const [dailyHours, setDailyHours] = useState<string>('4');
  const [subjectsInput, setSubjectsInput] = useState<string>('Mathematics, Science, English');
  const [goalInput, setGoalInput] = useState<string>('Finish 1 chapter cleanly with short notes & quiz');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [newTaskSubject, setNewTaskSubject] = useState<string>('');
  const [newTaskActivity, setNewTaskActivity] = useState<string>('');
  const [newTaskTime, setNewTaskTime] = useState<string>('');

  const routineAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      routineAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(ROUTINE_STORAGE_KEY, JSON.stringify(plan));
    } catch {
      // Ignore localStorage quota issues
    }
  }, [plan]);

  const progress = useMemo(() => computeRoutineProgress(plan.items), [plan.items]);

  const handleGenerateRoutine = async (e: FormEvent) => {
    e.preventDefault();
    routineAbortRef.current?.abort();
    const controller = new AbortController();
    routineAbortRef.current = controller;

    setErrorMsg(null);
    setIsLoading(true);
    try {
      const response = await fetchWithAutoRetry(
        '/api/study/routine',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            board,
            grade,
            dailyHours: Number(dailyHours) || 4,
            subjects: subjectsInput,
            goal: goalInput,
            language,
          }),
          signal: controller.signal,
        },
        { maxRetries: 3, baseDelayMs: 650, timeoutMs: 40000 },
      );
      const data = (await response.json()) as Partial<StudyRoutinePlan> & { error?: string };
      if (!response.ok || !Array.isArray(data.items) || data.items.length === 0) {
        throw new Error(data.error || 'Could not build study timetable right now.');
      }
      setPlan({
        title: data.title || 'AI Daily Study Timetable',
        summary: data.summary || 'Balanced routine tailored to your goals.',
        items: data.items,
        updatedAt: Date.now(),
      });
    } catch (err) {
      if ((err as { name?: string })?.name === 'AbortError') return;
      const raw = err instanceof Error ? err.message : 'Unable to generate timetable.';
      setErrorMsg(toFriendlyClientErrorMessage(raw));
    } finally {
      if (routineAbortRef.current === controller) {
        setIsLoading(false);
        routineAbortRef.current = null;
      }
    }
  };

  const toggleTask = (id: string) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      items: prev.items.map((item) =>
        item.id === id ? { ...item, completed: !item.completed } : item,
      ),
    }));
  };

  const deleteTask = (id: string) => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      items: prev.items.filter((item) => item.id !== id),
    }));
  };

  const resetCheckmarks = () => {
    setPlan((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      items: prev.items.map((item) => ({ ...item, completed: false })),
    }));
  };

  const handleAddCustomTask = (e: FormEvent) => {
    e.preventDefault();
    if (!newTaskActivity.trim()) return;
    const item: RoutineTask = {
      id: `custom-${Date.now().toString(36)}`,
      timeSlot: newTaskTime.trim() || 'Flexible Slot',
      durationLabel: '30 mins',
      subject: newTaskSubject.trim() || 'Self Study',
      activity: newTaskActivity.trim(),
      type: 'study',
      completed: false,
    };
    setPlan((prev) => ({
      ...prev,
      updatedAt: Date.now(),
      items: [...prev.items, item],
    }));
    setNewTaskSubject('');
    setNewTaskActivity('');
    setNewTaskTime('');
  };

  return (
    <section
      aria-label="AI Daily Study Routine & Timetable Planner"
      className="vortex-glass rounded-2xl border border-white/10 p-5 shadow-[0_12px_36px_rgba(0,0,0,0.45)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/12 bg-[#17171D] text-neutral-200">
            <CalendarClock className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="font-[var(--font-display)] text-base font-semibold text-neutral-100">
              AI Daily Study Routine &amp; Timetable
            </h3>
            <p className="text-xs text-neutral-400">
              Custom hour-by-hour timetable saved automatically in your browser
            </p>
          </div>
        </div>

        <div
          data-testid="routine-progress-label"
          className="rounded-lg border border-white/12 bg-[#16161C] px-3 py-1 text-xs font-semibold text-neutral-200 tabular-nums"
        >
          {progress.completedCount}/{progress.totalCount} Done ({progress.percentage}%)
        </div>
      </div>

      {/* Live Daily Completion Progress Bar (SVG, zero inline style={{}}) */}
      <div className="mt-3">
        <svg
          viewBox="0 0 100 4"
          preserveAspectRatio="none"
          role="progressbar"
          aria-valuenow={progress.percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Daily study routine completion percentage"
          className="h-2.5 w-full overflow-hidden rounded-full bg-white/10"
        >
          <rect x="0" y="0" width="100" height="4" fill="rgba(255,255,255,0.06)" />
          <rect
            x="0"
            y="0"
            width={progress.percentage}
            height="4"
            rx="2"
            fill="#3B82F6"
          />
        </svg>
      </div>

      {/* AI Timetable Generator Form */}
      <form
        onSubmit={handleGenerateRoutine}
        className="mt-4 grid grid-cols-1 gap-2.5 rounded-xl border border-white/10 bg-[#121217]/85 p-3.5 sm:grid-cols-12"
      >
        <div className="sm:col-span-2">
          <label className="mb-1 block text-[11px] font-medium text-neutral-400" htmlFor="study-hours">
            Hours / Day
          </label>
          <input
            id="study-hours"
            type="number"
            min="0.5"
            max="16"
            step="0.5"
            value={dailyHours}
            onChange={(e) => setDailyHours(e.target.value)}
            className="w-full rounded-lg border border-white/12 bg-[#16161C] px-2.5 py-2 text-xs text-neutral-100 focus:border-[#3B82F6]/60 focus:outline-none tabular-nums"
          />
        </div>

        <div className="sm:col-span-5">
          <label
            className="mb-1 block text-[11px] font-medium text-neutral-400"
            htmlFor="study-subjects"
          >
            Subjects to Cover
          </label>
          <input
            id="study-subjects"
            type="text"
            value={subjectsInput}
            onChange={(e) => setSubjectsInput(e.target.value)}
            placeholder="e.g., Physics, Maths, English"
            className="w-full rounded-lg border border-white/12 bg-[#16161C] px-2.5 py-2 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-[#3B82F6]/60 focus:outline-none"
          />
        </div>

        <div className="sm:col-span-5">
          <label className="mb-1 block text-[11px] font-medium text-neutral-400" htmlFor="study-goal">
            Today&apos;s Goal
          </label>
          <input
            id="study-goal"
            type="text"
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            placeholder="e.g., Exam revision + 20 MCQs"
            className="w-full rounded-lg border border-white/12 bg-[#16161C] px-2.5 py-2 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-[#3B82F6]/60 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-12">
          <span className="text-[11px] text-neutral-400">
            Tailored for {grade} ({board}) • {language}
          </span>
          <button
            type="submit"
            disabled={isLoading}
            data-testid="generate-routine-btn"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#3B82F6]/50 bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.3)] transition-all hover:bg-[#3B82F6] hover:shadow-[0_0_22px_rgba(59,130,246,0.48)] active:scale-[0.98] disabled:opacity-50"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-white" />
            )}
            <span>{isLoading ? 'Building Timetable...' : '✨ Generate AI Timetable'}</span>
          </button>
        </div>
      </form>

      {errorMsg && (
        <div className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/12 px-3 py-2 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Checklist Header */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-semibold text-neutral-100">{plan.title}</h4>
          <p className="text-xs text-neutral-400">{plan.summary}</p>
        </div>
        {plan.items.length > 0 && (
          <button
            type="button"
            onClick={resetCheckmarks}
            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#17171D] px-2.5 py-1 text-[11px] font-medium text-neutral-300 transition-all hover:border-[#3B82F6]/50 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_12px_rgba(59,130,246,0.28)] active:scale-95"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Checks</span>
          </button>
        )}
      </div>

      {/* Interactive Checklist Items */}
      <div className="mt-3 space-y-2">
        {plan.items.map((item, idx) => {
          const typeLabel =
            item.type === 'break' ? 'Break' : item.type === 'revision' ? 'Revision' : 'Study';
          const typeBadgeClass =
            item.type === 'break'
              ? 'text-emerald-300 bg-emerald-500/12 border-emerald-400/25'
              : item.type === 'revision'
                ? 'text-amber-200 bg-amber-500/12 border-amber-400/25'
                : 'text-neutral-200 bg-white/[0.06] border-white/15';

          return (
            <div
              key={item.id}
              data-testid={`routine-item-${idx}`}
              className={`group flex items-start gap-3 rounded-xl border p-3 transition-all ${
                item.completed
                  ? 'border-emerald-400/25 bg-emerald-500/[0.06] opacity-80'
                  : 'border-white/10 bg-[#141419] hover:border-white/20'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleTask(item.id)}
                data-testid={`routine-toggle-${idx}`}
                aria-label={
                  item.completed ? `Mark "${item.activity}" incomplete` : `Mark "${item.activity}" complete`
                }
                className="mt-0.5 shrink-0 text-neutral-300 transition-all hover:scale-105 hover:text-[#3B82F6]"
              >
                {item.completed ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : (
                  <Circle className="h-5 w-5 text-neutral-500 hover:text-[#3B82F6]" />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-neutral-200 tabular-nums">
                    {item.timeSlot}
                  </span>
                  <span className="text-[11px] text-neutral-400 tabular-nums">
                    ({item.durationLabel})
                  </span>
                  <span
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${typeBadgeClass}`}
                  >
                    {typeLabel}
                  </span>
                  <span className="text-xs font-medium text-neutral-300">• {item.subject}</span>
                </div>
                <p
                  className={`mt-1 text-xs sm:text-sm leading-snug ${
                    item.completed ? 'line-through text-neutral-500' : 'text-neutral-100'
                  }`}
                >
                  {item.activity}
                </p>
              </div>

              <button
                type="button"
                onClick={() => deleteTask(item.id)}
                aria-label={`Remove ${item.activity}`}
                className="shrink-0 rounded-lg p-1.5 text-neutral-500 opacity-75 transition-colors hover:bg-rose-500/15 hover:text-rose-300 group-hover:opacity-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Quick Add Custom Task */}
      <form
        onSubmit={handleAddCustomTask}
        className="mt-3 flex flex-col gap-2 border-t border-white/10 pt-3 sm:flex-row"
      >
        <input
          type="text"
          value={newTaskTime}
          onChange={(e) => setNewTaskTime(e.target.value)}
          placeholder="Time (e.g. 7:30 PM)"
          aria-label="Custom slot time"
          className="rounded-lg border border-white/10 bg-[#16161C] px-2.5 py-1.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-[#3B82F6]/60 focus:outline-none sm:w-32"
        />
        <input
          type="text"
          value={newTaskSubject}
          onChange={(e) => setNewTaskSubject(e.target.value)}
          placeholder="Subject"
          aria-label="Custom slot subject"
          className="rounded-lg border border-white/10 bg-[#16161C] px-2.5 py-1.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-[#3B82F6]/60 focus:outline-none sm:w-36"
        />
        <input
          type="text"
          value={newTaskActivity}
          onChange={(e) => setNewTaskActivity(e.target.value)}
          placeholder="Add custom study task..."
          aria-label="Custom slot activity"
          className="flex-1 rounded-lg border border-white/10 bg-[#16161C] px-2.5 py-1.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-[#3B82F6]/60 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!newTaskActivity.trim()}
          className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#3B82F6]/45 bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white shadow-[0_0_12px_rgba(37,99,235,0.28)] transition-all hover:bg-[#3B82F6] hover:shadow-[0_0_18px_rgba(59,130,246,0.45)] active:scale-95 disabled:border-white/10 disabled:bg-[#1A1A22] disabled:text-neutral-500 disabled:shadow-none"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add</span>
        </button>
      </form>
    </section>
  );
}
