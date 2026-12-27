import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Layers,
  Loader2,
  RotateCw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { StudyFlashcard } from '../types/study';

interface StudyFlashcardsPanelProps {
  chapterTitle: string;
  flashcards: StudyFlashcard[];
  isLoading: boolean;
  errorMsg: string | null;
  onGenerateFlashcards: () => void;
}

export function StudyFlashcardsPanel({
  chapterTitle,
  flashcards,
  isLoading,
  errorMsg,
  onGenerateFlashcards,
}: StudyFlashcardsPanelProps) {
  const [cards, setCards] = useState<StudyFlashcard[]>(flashcards);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);

  useEffect(() => {
    setCards(flashcards);
    setActiveIndex(0);
    setIsFlipped(false);
  }, [flashcards]);

  const currentCard = cards[activeIndex] ?? null;

  const handleShuffle = () => {
    if (cards.length <= 1) return;
    const copy = [...cards];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setCards(copy);
    setActiveIndex(0);
    setIsFlipped(false);
  };

  const goPrev = () => {
    if (cards.length === 0) return;
    setActiveIndex((prev) => (prev - 1 + cards.length) % cards.length);
    setIsFlipped(false);
  };

  const goNext = () => {
    if (cards.length === 0) return;
    setActiveIndex((prev) => (prev + 1) % cards.length);
    setIsFlipped(false);
  };

  return (
    <section
      aria-label="Interactive Flip Flashcards"
      data-testid="study-flashcards-panel"
      className="mt-6 rounded-2xl border border-white/10 bg-[#121217] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
        <div>
          <h3 className="flex items-center gap-2 font-[var(--font-display)] text-base sm:text-lg font-semibold text-white">
            <Layers className="h-5 w-5 text-sky-400" />
            <span>Interactive Flip Flashcards</span>
          </h3>
          <p className="text-xs text-neutral-400">
            Active-recall flashcards locked to{' '}
            <span className="font-medium text-neutral-200">{chapterTitle}</span> — click any card to flip.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {cards.length > 1 && (
            <button
              type="button"
              onClick={handleShuffle}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3 py-1.5 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
            >
              <Shuffle className="h-3.5 w-3.5 text-sky-400" />
              <span>Shuffle</span>
            </button>
          )}
          <button
            type="button"
            data-testid="study-generate-flashcards-btn"
            disabled={isLoading}
            onClick={onGenerateFlashcards}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-sky-400/50 bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.28)] transition-all hover:bg-[#3B82F6] hover:shadow-[0_0_24px_rgba(56,189,248,0.45)] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            {isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>
              {isLoading
                ? 'Creating Cards...'
                : cards.length > 0
                  ? 'Regenerate Cards'
                  : 'Generate Flip Flashcards'}
            </span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-3 rounded-xl border border-rose-400/35 bg-rose-500/12 px-3.5 py-2.5 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {cards.length > 0 && currentCard ? (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            data-testid="flashcard-flip-card"
            aria-pressed={isFlipped}
            onClick={() => setIsFlipped((prev) => !prev)}
            className={`group relative flex min-h-[168px] w-full flex-col justify-between rounded-2xl border p-5 text-left transition-all duration-300 focus-visible:outline-2 focus-visible:outline-sky-400 ${
              isFlipped
                ? 'border-[#3B82F6]/65 bg-[#1B1B24] shadow-[0_0_22px_rgba(37,99,235,0.22)]'
                : 'border-white/14 bg-[#17171E] hover:border-[#3B82F6]/55 hover:shadow-[0_0_18px_rgba(37,99,235,0.18)]'
            }`}
          >
            <div className="flex w-full items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
              <span className="text-sky-300">
                {isFlipped ? '✅ Answer / Key Formula' : '❓ Concept Prompt'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium normal-case text-neutral-200">
                <RotateCw className="h-3 w-3" />
                <span>{isFlipped ? 'Tap for Question' : 'Tap to Flip'}</span>
              </span>
            </div>

            <div className="my-3 text-base sm:text-lg font-medium leading-relaxed text-white">
              {isFlipped ? currentCard.back : currentCard.front}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-neutral-400">
              <span>
                {!isFlipped && currentCard.hint ? `💡 Hint: ${currentCard.hint}` : 'Active Recall Deck'}
              </span>
              <span className="font-semibold text-neutral-300 tabular-nums">
                Card {activeIndex + 1} / {cards.length}
              </span>
            </div>
          </button>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="flashcard-prev-btn"
              onClick={goPrev}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-1.5 overflow-x-auto px-1">
              {cards.map((card, idx) => (
                <button
                  key={card.id}
                  type="button"
                  aria-label={`Go to flashcard ${idx + 1}`}
                  onClick={() => {
                    setActiveIndex(idx);
                    setIsFlipped(false);
                  }}
                  className={`h-2.5 rounded-full transition-all ${
                    idx === activeIndex
                      ? 'w-6 bg-[#3B82F6] shadow-[0_0_10px_rgba(59,130,246,0.6)]'
                      : 'w-2.5 bg-white/20 hover:bg-white/40'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              data-testid="flashcard-next-btn"
              onClick={goNext}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 bg-[#1A1A22] px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)]"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        !isLoading && (
          <p className="mt-3 text-xs text-neutral-400">
            Click <strong className="text-neutral-200">Generate Flip Flashcards</strong> to build a quick Q&amp;A revision deck for this exact chapter.
          </p>
        )
      )}
    </section>
  );
}
