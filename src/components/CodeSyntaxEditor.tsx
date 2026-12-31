import { useMemo, useRef, useState } from 'react';
import hljs from 'highlight.js';
import { Check, Copy, Download } from 'lucide-react';
import { detectCodeLanguageForHighlight } from '../utils/codeLab';

interface CodeSyntaxEditorProps {
  value: string;
  onChange: (next: string) => void;
  language: string;
  fileName?: string;
  readOnly?: boolean;
  heightClass?: string;
  testId?: string;
  hideHeader?: boolean;
}

export function CodeSyntaxEditor({
  value,
  onChange,
  language,
  fileName,
  readOnly = false,
  heightClass = 'h-[360px]',
  testId = 'code-syntax-editor',
  hideHeader = false,
}: CodeSyntaxEditorProps) {
  const [copied, setCopied] = useState(false);
  const preRef = useRef<HTMLPreElement | null>(null);
  const linesRef = useRef<HTMLDivElement | null>(null);

  const highlightedHtml = useMemo(() => {
    const safeVal = value || '';
    const lang = detectCodeLanguageForHighlight(fileName || language);
    try {
      if (lang && lang !== 'plaintext' && hljs.getLanguage(lang)) {
        return hljs.highlight(safeVal, { language: lang, ignoreIllegals: true }).value;
      }
      return hljs.highlightAuto(safeVal).value;
    } catch {
      return safeVal
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
  }, [value, language, fileName]);

  const lineCount = useMemo(() => Math.max(1, value.split('\n').length), [value]);

  const handleScroll = (e: React.UIEvent<HTMLTextAreaElement>) => {
    const target = e.currentTarget;
    if (preRef.current) {
      preRef.current.scrollTop = target.scrollTop;
      preRef.current.scrollLeft = target.scrollLeft;
    }
    if (linesRef.current) {
      linesRef.current.scrollTop = target.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab' && !readOnly) {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const updated = `${value.slice(0, start)}  ${value.slice(end)}`;
      onChange(updated);
      window.requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDownloadFile = () => {
    const blob = new Blob([value], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName ? fileName.split('/').pop() || 'code.txt' : 'code.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#0A0B10]">
      {/* Editor Header */}
      {!hideHeader && (
        <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#12131A] px-3 py-1.5">
          <span className="truncate font-mono text-[11px] font-medium text-neutral-300">
            {fileName || language}
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              aria-label="Copy code"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-[#191B24] px-2 text-[11px] font-medium text-neutral-200 transition hover:border-sky-400/50 hover:text-white"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
            {fileName && (
              <button
                type="button"
                onClick={handleDownloadFile}
                aria-label={`Download ${fileName}`}
                title={`Download ${fileName}`}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-[#191B24] text-neutral-300 transition hover:border-sky-400/50 hover:text-white"
              >
                <Download className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Synchronized Highlight Layer + Line Numbers + Caret Textarea */}
      <div className={`relative flex w-full overflow-hidden font-mono text-[12.5px] leading-[1.6] ${heightClass}`}>
        <div
          ref={linesRef}
          aria-hidden="true"
          className="w-10 shrink-0 select-none overflow-hidden border-r border-white/8 bg-[#0D0E14] py-3 pr-2 text-right text-[11px] leading-[1.6] text-neutral-600 tabular-nums"
        >
          {Array.from({ length: lineCount }, (_, idx) => (
            <div key={idx}>{idx + 1}</div>
          ))}
        </div>

        <div className="relative min-w-0 flex-1 overflow-hidden">
          <pre
            ref={preRef}
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-3 font-mono text-[12.5px] leading-[1.6] text-neutral-100 hljs"
          >
            <code dangerouslySetInnerHTML={{ __html: `${highlightedHtml}\n` }} />
          </pre>

          <textarea
            value={value}
            readOnly={readOnly}
            onChange={(e) => onChange(e.target.value)}
            onScroll={handleScroll}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            data-testid={testId}
            aria-label={`Code editor for ${fileName || language}`}
            className="vortex-scroll relative z-10 h-full w-full resize-none overflow-auto whitespace-pre bg-transparent p-3 font-mono text-[12.5px] leading-[1.6] text-transparent caret-sky-300 focus:outline-none selection:bg-sky-500/30"
          />
        </div>
      </div>
    </div>
  );
}
