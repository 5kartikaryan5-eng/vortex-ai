import { useMemo, useState } from 'react';
import { Award, CheckCircle2, RotateCcw, XCircle } from 'lucide-react';
import type { QuizQuestion } from '../types/study';

interface StudyQuizPanelProps {
  questions: QuizQuestion[];
}

export function StudyQuizPanel({ questions }: StudyQuizPanelProps) {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});

  const { answeredCount, correctCount } = useMemo(() => {
    let answered = 0;
    let correct = 0;
    questions.forEach((q, idx) => {
      const chosen = selectedAnswers[idx];
      if (typeof chosen === 'number') {
        answered += 1;
        if (chosen === q.correctIndex) {
          correct += 1;
        }
      }
    });
    return { answeredCount: answered, correctCount: correct };
  }, [questions, selectedAnswers]);

  if (!questions || questions.length === 0) {
    return null;
  }

  const allDone = answeredCount === questions.length;

  return (
    <section
      aria-label="Interactive 5-Question MCQ Quiz"
      data-testid="study-quiz-panel"
      className="mt-6 rounded-2xl border border-white/10 bg-[#14141A] p-4 sm:p-5"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h4 className="flex items-center gap-2 font-[var(--font-display)] text-base sm:text-lg font-semibold text-white">
            <Award className="h-5 w-5 text-sky-400" />
            <span>Interactive MCQ Practice Quiz</span>
          </h4>
          <p className="text-xs text-neutral-400">
            Tap an option below for instant green/red feedback &amp; explanation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            data-testid="quiz-score-counter"
            className="rounded-xl border border-white/12 bg-[#1B1B22] px-3 py-1.5 text-xs font-semibold text-neutral-100 tabular-nums"
          >
            Score: {correctCount} / {questions.length}
            {answeredCount > 0 ? ` (${answeredCount} answered)` : ''}
          </div>
          {answeredCount > 0 && (
            <button
              type="button"
              onClick={() => setSelectedAnswers({})}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3 py-1.5 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
              <span>Retake</span>
            </button>
          )}
        </div>
      </div>

      {allDone && (
        <div className="mb-4 rounded-xl border border-white/12 bg-[#191922] px-4 py-3 text-sm text-neutral-100">
          Quiz completed! You scored{' '}
          <strong className="font-semibold text-white tabular-nums">
            {correctCount} out of {questions.length}
          </strong>{' '}
          ({Math.round((correctCount / questions.length) * 100)}%).
        </div>
      )}

      <div className="space-y-5">
        {questions.map((q, qIdx) => {
          const chosen = selectedAnswers[qIdx];
          const hasAnswered = typeof chosen === 'number';
          const isQuestionCorrect = hasAnswered && chosen === q.correctIndex;

          return (
            <div
              key={`${qIdx}-${q.question.slice(0, 24)}`}
              data-testid={`quiz-question-${qIdx}`}
              className="rounded-xl border border-white/10 bg-[#17171E] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm sm:text-[15px] font-medium leading-relaxed text-white">
                  <span className="mr-1.5 font-semibold text-sky-400 tabular-nums">
                    Q{qIdx + 1}.
                  </span>
                  {q.question}
                </p>
                {hasAnswered && (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-semibold ${
                      isQuestionCorrect
                        ? 'bg-emerald-500/18 text-emerald-200 border border-emerald-400/35'
                        : 'bg-rose-500/18 text-rose-200 border border-rose-400/35'
                    }`}
                  >
                    {isQuestionCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Correct</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Incorrect</span>
                      </>
                    )}
                  </span>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {q.options.map((opt, optIdx) => {
                  const letter = String.fromCharCode(65 + optIdx);
                  const isChosen = chosen === optIdx;
                  const isCorrectOpt = optIdx === q.correctIndex;

                  let buttonClasses =
                    'border-white/12 bg-[#1D1D25] text-neutral-200 hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.24)]';

                  if (hasAnswered) {
                    if (isCorrectOpt) {
                      buttonClasses =
                        'border-emerald-400/65 bg-emerald-500/20 text-emerald-100 shadow-[0_0_16px_rgba(16,185,129,0.18)]';
                    } else if (isChosen && !isCorrectOpt) {
                      buttonClasses =
                        'border-rose-400/65 bg-rose-500/20 text-rose-100 shadow-[0_0_16px_rgba(244,63,94,0.18)]';
                    } else {
                      buttonClasses = 'border-white/8 bg-white/[0.02] text-neutral-400 opacity-75';
                    }
                  }

                  return (
                    <button
                      key={`${qIdx}-${optIdx}`}
                      type="button"
                      disabled={hasAnswered}
                      data-testid={`quiz-q${qIdx}-opt${optIdx}`}
                      onClick={() =>
                        setSelectedAnswers((prev) => ({
                          ...prev,
                          [qIdx]: optIdx,
                        }))
                      }
                      className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-xs sm:text-sm transition-all disabled:cursor-default ${buttonClasses}`}
                    >
                      <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-current/30 text-[11px] font-bold">
                        {letter}
                      </span>
                      <span className="flex-1 leading-snug">{opt}</span>
                    </button>
                  );
                })}
              </div>

              {hasAnswered && (
                <div
                  data-testid={`quiz-explanation-${qIdx}`}
                  className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                    isQuestionCorrect
                      ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                      : 'border-amber-400/30 bg-amber-500/10 text-amber-100'
                  }`}
                >
                  <strong className="font-semibold">
                    {isQuestionCorrect ? '✅ Well done: ' : `❌ Correct Answer (${String.fromCharCode(65 + q.correctIndex)}): `}
                  </strong>
                  {q.explanation}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
