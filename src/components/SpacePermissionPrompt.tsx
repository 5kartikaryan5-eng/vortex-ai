import { motion } from 'motion/react';

interface SpacePermissionPromptProps {
  onKeep3DSpace: () => void;
  onCleanDarkMode: () => void;
}

export function SpacePermissionPrompt({
  onKeep3DSpace,
  onCleanDarkMode,
}: SpacePermissionPromptProps) {
  return (
    <motion.section
      role="region"
      aria-label="3D Solar System preference"
      data-testid="space-permission-prompt"
      initial={{ opacity: 0, y: 10, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
      className="sm:pl-[52px]"
    >
      <div className="vortex-chat-card-3d flex flex-col gap-3 rounded-2xl border border-white/12 px-4 py-3.5 shadow-[0_8px_28px_rgba(0,0,0,0.48)] sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium leading-snug text-neutral-100">
          🌌 Keep the 3D Solar System animation active while chatting?
        </p>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onKeep3DSpace}
            className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-sky-400/50 bg-[#2563EB] px-3.5 py-1.5 text-xs font-semibold text-white shadow-[0_0_16px_rgba(37,99,235,0.28)] transition-all hover:bg-[#3B82F6] hover:border-sky-300/75 hover:shadow-[0_0_24px_rgba(56,189,248,0.45)] active:scale-[0.99] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            ✨ Yes, Keep 3D Space
          </button>

          <button
            type="button"
            onClick={onCleanDarkMode}
            className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-white/14 bg-[#18181F] px-3.5 py-1.5 text-xs font-semibold text-neutral-200 transition-all hover:border-[#3B82F6]/60 hover:bg-[#2563EB]/18 hover:text-white hover:shadow-[0_0_16px_rgba(59,130,246,0.28)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            📖 No, Clean Dark Mode
          </button>
        </div>
      </div>
    </motion.section>
  );
}
