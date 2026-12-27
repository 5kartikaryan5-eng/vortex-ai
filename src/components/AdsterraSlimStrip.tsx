import { memo, useEffect, useRef, useState } from 'react';
import {
  SLIM_STRIP_AD_HEIGHT_PX,
  SLIM_STRIP_AD_KEY,
  SLIM_STRIP_AD_SCRIPT_SRC,
  SLIM_STRIP_AD_WIDTH_PX,
  computeBannerScale,
  createSlimStripAtOptions,
  isAdsTemporarilyPaused,
  type AdsterraAtOptions,
} from '../utils/adSlots';

interface AdsterraWindow extends Window {
  atOptions?: AdsterraAtOptions;
}

export interface AdsterraSlimStripProps {
  /** Monotonic counter incremented on every 50-word (25s cooldown) or 30s active-mode refresh. */
  refreshCycle: number;
  className?: string;
}

function hasVisibleAdNode(container: HTMLElement): boolean {
  return Array.from(container.childNodes).some((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const tag = (node as HTMLElement).tagName;
      return tag !== 'SCRIPT' && tag !== 'STYLE' && tag !== 'NOSCRIPT';
    }
    if (node.nodeType === Node.TEXT_NODE) {
      return Boolean(node.textContent && node.textContent.trim().length > 0);
    }
    return false;
  });
}

/**
 * Always-visible 320x50 Adsterra banner docked at the very top of the
 * viewport (z-index: 50, min-height: 50px). Injects window.atOptions and the
 * external Adsterra script directly into the container div (no restrictive
 * iframe sandbox). Clears innerHTML and re-injects cleanly on every refreshCycle.
 */
export const AdsterraSlimStrip = memo(function AdsterraSlimStrip({
  refreshCycle,
  className = '',
}: AdsterraSlimStripProps) {
  const [hasAdContent, setHasAdContent] = useState(false);

  const stripRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const adContainerRef = useRef<HTMLDivElement | null>(null);

  // Scale proportionally only when viewport width is narrower than 320px.
  useEffect(() => {
    const strip = stripRef.current;
    const stage = stageRef.current;
    if (!strip || !stage) return;

    const fit = () => {
      const rect = strip.getBoundingClientRect();
      const availW = Math.max(1, rect.width);
      const scale = computeBannerScale(
        availW,
        SLIM_STRIP_AD_HEIGHT_PX,
        SLIM_STRIP_AD_WIDTH_PX,
        SLIM_STRIP_AD_HEIGHT_PX,
      );
      stage.style.transform = scale < 1 ? `scale(${scale})` : 'none';
    };

    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(strip);
    window.addEventListener('resize', fit);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);

  // Directly inject window.atOptions config script + Adsterra 320x50 script into
  // the mounted container div on mount and on every 50-word / 30s refreshCycle.
  useEffect(() => {
    if (isAdsTemporarilyPaused()) return;
    const container = adContainerRef.current;
    if (!container) return;

    setHasAdContent(false);
    container.innerHTML = '';

    const observer = new MutationObserver(() => {
      if (hasVisibleAdNode(container)) {
        setHasAdContent(true);
      }
    });
    observer.observe(container, { childList: true, subtree: true, characterData: true });

    const win = window as AdsterraWindow;
    win.atOptions = createSlimStripAtOptions();

    const configScript = document.createElement('script');
    configScript.type = 'text/javascript';
    configScript.text = `window.atOptions = { 'key': '${SLIM_STRIP_AD_KEY}', 'format': 'iframe', 'height': ${SLIM_STRIP_AD_HEIGHT_PX}, 'width': ${SLIM_STRIP_AD_WIDTH_PX}, 'params': {} };`;

    const adScript = document.createElement('script');
    adScript.type = 'text/javascript';
    adScript.setAttribute('data-cfasync', 'false');
    adScript.src = SLIM_STRIP_AD_SCRIPT_SRC;

    container.appendChild(configScript);
    container.appendChild(adScript);

    return () => {
      observer.disconnect();
      container.innerHTML = '';
    };
  }, [refreshCycle]);

  if (isAdsTemporarilyPaused()) {
    return null;
  }

  return (
    <div
      ref={stripRef}
      data-testid="adsterra-slim-strip"
      data-refresh-cycle={refreshCycle}
      role="complementary"
      aria-label="Sponsored banner"
      className={`relative z-50 flex h-[50px] min-h-[50px] w-full shrink-0 items-center justify-center overflow-hidden border-b border-[#1e293b] bg-[#0B0B10]/95 backdrop-blur-md ${className}`}
    >
      <div
        ref={stageRef}
        data-testid="slim-strip-stage"
        className="relative flex h-[50px] min-h-[50px] w-[320px] shrink-0 origin-center items-center justify-center overflow-hidden border border-[#1e293b] bg-[#121218]"
      >
        {!hasAdContent && (
          <div className="pointer-events-none absolute inset-0 flex select-none items-center justify-center gap-2 text-center">
            <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-500">
              Sponsored
            </span>
            <span className="text-[10px] text-neutral-600">•</span>
            <span className="text-[10px] text-neutral-500">320×50</span>
          </div>
        )}
        <div
          ref={adContainerRef}
          data-testid="adsterra-script-container"
          className="relative z-10 flex h-[50px] min-h-[50px] w-[320px] items-center justify-center overflow-hidden"
        />
      </div>
    </div>
  );
});
