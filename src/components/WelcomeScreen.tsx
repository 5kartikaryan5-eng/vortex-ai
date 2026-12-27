import { motion } from 'motion/react';
import { VortexOrb } from './VortexOrb';

export interface StarterCard {
  id: string;
  label: string;
  prompt: string;
  accent: 'cyan' | 'purple';
}

export const STARTER_CARDS: StarterCard[] = [
  {
    id: 'explain',
    label: '🧠 Explain any complex topic in simple, easy words ✨',
    prompt: 'Explain quantum computing in simple, easy words with an everyday analogy.',
    accent: 'cyan',
  },
  {
    id: 'creative',
    label: '🎨 Generate a stunning futuristic AI image 🚀',
    prompt: 'Generate a stunning futuristic AI image of a glowing neon cybernetic city beneath cosmic stars',
    accent: 'purple',
  },
  {
    id: 'news',
    label: '🌍 What are today’s top news and trending updates? ⚡',
    prompt: 'What are today’s top global technology news and trending updates?',
    accent: 'cyan',
  },
  {
    id: 'code',
    label: '💻 Write or debug clean code with step-by-step logic 🔥',
    prompt: 'Write a clean TypeScript binary search algorithm with step-by-step logic and edge-case tests.',
    accent: 'purple',
  },
];

export function WelcomeScreen() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col items-center justify-center px-4 pt-2 pb-44 sm:pt-2 sm:pb-52">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="-mt-10 flex flex-col items-center text-center"
      >
        <div className="mt-4">
          <VortexOrb size="lg" />
        </div>

        <h1 className="mt-2.5 font-[var(--font-display)] text-4xl font-bold tracking-tight text-[#A5ACB9] drop-shadow-[0_4px_18px_rgba(0,0,0,0.95)] sm:text-5xl text-balance">
          Vortex
        </h1>

        <p className="mt-2.5 max-w-2xl text-base leading-relaxed text-[#7A818E] drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] sm:text-lg text-balance">
          From complex questions to instant clarity.
        </p>
      </motion.div>
    </div>
  );
}
