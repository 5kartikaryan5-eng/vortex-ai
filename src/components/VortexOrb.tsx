import { useState } from 'react';
import { motion } from 'motion/react';

interface VortexOrbProps {
  size?: 'sm' | 'md' | 'lg';
  isThinking?: boolean;
}

const OFFICIAL_VORTEX_LOGO = '/assets/aistudio/Screenshot__66__86e472c2.png';

export function VortexOrb({ size = 'sm', isThinking = false }: VortexOrbProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dimensions =
    size === 'lg'
      ? 'h-24 w-24 sm:h-28 sm:w-28'
      : size === 'md'
        ? 'h-11 w-11'
        : 'h-9 w-9';

  return (
    <div className={`relative flex shrink-0 items-center justify-center rounded-full ${dimensions}`}>
      {/* Ambient outer halo */}
      <motion.div
        aria-hidden="true"
        animate={{
          scale: isThinking ? [1, 1.22, 1] : [1, 1.08, 1],
          opacity: isThinking ? [0.55, 0.95, 0.55] : [0.35, 0.55, 0.35],
        }}
        transition={{
          duration: isThinking ? 1.1 : 3.2,
          repeat: Infinity,
          ease: 'easeInOut',
        }}
        className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#2563EB]/25 via-[#3B82F6]/20 to-[#2563EB]/25 blur-md"
      />

      {/* Official Vortex Logo Emblem */}
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#0B0B0E]/92 shadow-[0_0_20px_rgba(37,99,235,0.2)]">
        {!imgFailed ? (
          <img
            src={OFFICIAL_VORTEX_LOGO}
            alt="Vortex official logo"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`h-full w-full scale-[1.18] object-cover mix-blend-screen vortex-animate-spin ${
              isThinking
                ? 'animate-[spin_2.2s_linear_infinite]'
                : 'animate-[spin_14s_linear_infinite]'
            }`}
          />
        ) : (
          <div
            aria-hidden="true"
            className="h-3/4 w-3/4 rounded-full border-2 border-[#3B82F6]/70 bg-[#141419]"
          />
        )}
      </div>
    </div>
  );
}
