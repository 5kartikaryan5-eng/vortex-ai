import { memo, useMemo, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import hljs from 'highlight.js';
import { Check, Copy, Terminal } from 'lucide-react';
import { cleanLatexMathToUnicode } from '../utils/chatUtils';

interface CodeBlockProps {
  language?: string;
  code: string;
}

function CodeBlock({ language, code }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const highlightedHtml = useMemo(() => {
    try {
      if (language && hljs.getLanguage(language)) {
        return hljs.highlight(code, { language }).value;
      }
      return hljs.highlightAuto(code).value;
    } catch {
      return code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }
  }, [code, language]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-white/12 bg-[#0B0B0F] shadow-[0_8px_24px_rgba(0,0,0,0.48)]">
      <div className="flex items-center justify-between border-b border-white/10 bg-[#141419] px-3.5 py-2">
        <div className="flex items-center gap-2 text-xs font-medium text-neutral-300">
          <Terminal className="h-3.5 w-3.5 text-neutral-400" />
          <span className="font-[var(--font-mono)] lowercase">{language || 'code'}</span>
        </div>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={`Copy ${language || 'code'} snippet`}
          className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-[#1B1B22] px-2.5 py-1 text-xs font-medium text-neutral-200 transition-all hover:border-[#3B82F6]/65 hover:bg-[#2563EB]/20 hover:text-white hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy Code</span>
            </>
          )}
        </button>
      </div>
      <pre className="vortex-scroll overflow-x-auto p-4 text-[13px] leading-relaxed font-[var(--font-mono)]">
        <code
          className={`hljs ${language ? `language-${language}` : ''}`}
          // Highlight.js escapes raw HTML entities safely before wrapping spans
          dangerouslySetInnerHTML={{ __html: highlightedHtml }}
        />
      </pre>
    </div>
  );
}

interface MarkdownRendererProps {
  content: string;
}

export const MarkdownRenderer = memo(function MarkdownRenderer({
  content,
}: MarkdownRendererProps) {
  const renderedContent = useMemo(() => cleanLatexMathToUnicode(content), [content]);

  return (
    <div className="space-y-3 text-[15px] leading-relaxed text-neutral-100 break-words">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children }) => (
            <h1 className="mt-4 mb-2 font-[var(--font-display)] text-xl font-semibold text-white">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="mt-4 mb-2 font-[var(--font-display)] text-lg font-semibold text-neutral-100">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="mt-3 mb-1.5 font-[var(--font-display)] text-base font-semibold text-neutral-200">
              {children}
            </h3>
          ),
          p: ({ children }) => <p className="leading-relaxed text-neutral-100">{children}</p>,
          strong: ({ children }) => (
            <strong className="font-semibold text-white">{children}</strong>
          ),
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1.5 pl-5 text-neutral-200">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1.5 pl-5 text-neutral-200">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 rounded-xl border border-white/14 bg-[#17171D] px-4 py-2.5 text-sm text-neutral-200">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-sky-400 underline decoration-sky-400/40 underline-offset-2 transition-colors hover:text-sky-300 hover:decoration-sky-300"
            >
              {children}
            </a>
          ),
          table: ({ children }) => (
            <div className="vortex-scroll my-3 overflow-x-auto rounded-xl border border-white/12 bg-[#0E0E13]">
              <table className="w-full border-collapse text-left text-sm">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="border-b border-white/12 bg-[#16161C] text-xs font-semibold text-neutral-200">
              {children}
            </thead>
          ),
          th: ({ children }) => <th className="px-3.5 py-2.5">{children}</th>,
          td: ({ children }) => (
            <td className="border-t border-white/8 px-3.5 py-2.5 text-neutral-200 tabular-nums">
              {children}
            </td>
          ),
          hr: () => <hr className="my-4 border-white/10" />,
          pre: ({ children }) => <>{children}</>,
          code: ({ className, children }: { className?: string; children?: ReactNode }) => {
            const match = /language-(\w+)/.exec(className || '');
            const rawCode = String(children ?? '').replace(/\n$/, '');
            const isBlock = Boolean(match) || rawCode.includes('\n');

            if (isBlock) {
              return <CodeBlock language={match?.[1]} code={rawCode} />;
            }

            return (
              <code className="rounded-md border border-white/12 bg-[#1A1A22] px-1.5 py-0.5 font-[var(--font-mono)] text-[13px] text-neutral-100">
                {children}
              </code>
            );
          },
        }}
      >
        {renderedContent}
      </ReactMarkdown>
    </div>
  );
});
