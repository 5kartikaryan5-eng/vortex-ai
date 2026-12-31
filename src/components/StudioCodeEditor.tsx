import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  Palette,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import type { StudioFileMap } from '../types/appBuilder';
import { sanitizeStudioFileName, sortStudioFileNames } from '../utils/appGenerator';

interface StudioCodeEditorProps {
  files: StudioFileMap;
  activeFile: string;
  compact?: boolean;
  onSelectFile: (fileName: string) => void;
  onChangeFileContent: (fileName: string, content: string) => void;
  onAddFile: (fileName: string) => void;
  onDeleteFile: (fileName: string) => void;
  onRunPreview: () => void;
  onDownloadZip: () => void;
}

function getFileIcon(name: string) {
  const low = name.toLowerCase();
  if (low.endsWith('.css')) return <Palette className="h-3.5 w-3.5 text-fuchsia-400" />;
  if (low.endsWith('.js')) return <FileCode2 className="h-3.5 w-3.5 text-amber-300" />;
  if (low.endsWith('.json')) return <FileJson className="h-3.5 w-3.5 text-emerald-400" />;
  if (low.endsWith('.html') || low.endsWith('.htm'))
    return <FileText className="h-3.5 w-3.5 text-sky-400" />;
  return <FileCode2 className="h-3.5 w-3.5 text-neutral-400" />;
}

interface HighlightToken {
  text: string;
  className: string;
}

const JS_TOKEN_REGEX =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|for|while|switch|case|break|continue|new|try|catch|finally|throw|async|await|class|extends|true|false|null|undefined|this|typeof|instanceof|import|export|default)\b|\b\d+(?:\.\d+)?\b)/g;

const HTML_TOKEN_REGEX =
  /(<!--[\s\S]*?-->|<\/?[a-zA-Z0-9-]+|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\/>|>)/g;

const CSS_TOKEN_REGEX =
  /(\/\*[\s\S]*?\*\/|#[0-9a-fA-F]{3,8}\b|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b\d+(?:\.\d+)?(?:px|rem|em|%|vh|vw|s|ms|deg|fr)?\b|[a-zA-Z-]+(?=\s*:))/g;

function tokenizeLineByMode(code: string, fileName: string): HighlightToken[] {
  const low = fileName.toLowerCase();
  const isHtml = low.endsWith('.html') || low.endsWith('.htm') || low.endsWith('.svg');
  const isCss = low.endsWith('.css');
  const regex = isHtml ? HTML_TOKEN_REGEX : isCss ? CSS_TOKEN_REGEX : JS_TOKEN_REGEX;
  regex.lastIndex = 0;

  const tokens: HighlightToken[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(code)) !== null) {
    if (match.index > cursor) {
      tokens.push({ text: code.slice(cursor, match.index), className: 'text-slate-200' });
    }
    const tok = match[0];
    let className = 'text-slate-200';
    if (tok.startsWith('//') || tok.startsWith('/*') || tok.startsWith('<!--')) {
      className = 'text-slate-500 italic';
    } else if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      className = 'text-emerald-300';
    } else if (isHtml) {
      if (tok.startsWith('<')) className = 'text-sky-400';
      else if (tok === '>' || tok === '/>') className = 'text-sky-300/80';
    } else if (isCss) {
      if (tok.startsWith('#') || /^\d/.test(tok)) className = 'text-amber-300';
      else className = 'text-sky-300';
    } else if (/^\d/.test(tok)) {
      className = 'text-amber-300';
    } else {
      className = 'text-fuchsia-300';
    }
    tokens.push({ text: tok, className });
    cursor = match.index + tok.length;
  }

  if (cursor < code.length) {
    tokens.push({ text: code.slice(cursor), className: 'text-slate-200' });
  }
  return tokens;
}

const MAX_HIGHLIGHT_CHARS = 65000;

export const StudioCodeEditor: React.FC<StudioCodeEditorProps> = ({
  files,
  activeFile,
  compact = false,
  onSelectFile,
  onChangeFileContent,
  onAddFile,
  onDeleteFile,
  onRunPreview,
  onDownloadZip,
}) => {
  const [copied, setCopied] = useState(false);
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileError, setNewFileError] = useState<string | null>(null);
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  const fileNames = useMemo(() => sortStudioFileNames(Object.keys(files)), [files]);
  const currentName = files[activeFile] !== undefined ? activeFile : fileNames[0] || 'index.html';
  const currentContent = files[currentName] ?? '';

  const lineCount = useMemo(() => {
    if (!currentContent) return 1;
    return currentContent.split('\n').length;
  }, [currentContent]);

  const canHighlight = currentContent.length <= MAX_HIGHLIGHT_CHARS;
  const highlightedTokens = useMemo(
    () => (canHighlight ? tokenizeLineByMode(currentContent, currentName) : []),
    [canHighlight, currentContent, currentName],
  );

  const handleCopyFile = async () => {
    try {
      await navigator.clipboard.writeText(currentContent);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleCreateFile = (e: React.FormEvent) => {
    e.preventDefault();
    const safe = sanitizeStudioFileName(newFileName);
    if (!safe) {
      setNewFileError('Use .html, .css, .js, .json, or .svg');
      return;
    }
    if (files[safe] !== undefined) {
      setNewFileError('File already exists');
      return;
    }
    onAddFile(safe);
    setNewFileName('');
    setNewFileError(null);
    setAddingFile(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const updated = `${currentContent.slice(0, start)}  ${currentContent.slice(end)}`;
      onChangeFileContent(currentName, updated);
      window.requestAnimationFrame(() => {
        if (editorRef.current) {
          editorRef.current.selectionStart = start + 2;
          editorRef.current.selectionEnd = start + 2;
        }
      });
    } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      onRunPreview();
    }
  };

  const syncScroll = () => {
    if (!editorRef.current) return;
    if (gutterRef.current) {
      gutterRef.current.scrollTop = editorRef.current.scrollTop;
    }
    if (highlightRef.current) {
      highlightRef.current.scrollTop = editorRef.current.scrollTop;
      highlightRef.current.scrollLeft = editorRef.current.scrollLeft;
    }
  };

  return (
    <div
      data-testid="studio-code-editor"
      className="flex h-full min-h-0 w-full overflow-hidden rounded-xl border border-white/10 bg-[#0A0F1A]"
    >
      {/* Left Multi-File Explorer */}
      {!compact && (
        <aside className="flex w-44 shrink-0 flex-col border-r border-white/10 bg-[#0D1322] sm:w-48">
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
            <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-400">
              Files ({fileNames.length})
            </span>
            <button
              type="button"
              data-testid="studio-add-file-btn"
              onClick={() => {
                setAddingFile((v) => !v);
                setNewFileError(null);
              }}
              title="Add new file"
              aria-label="Add new file"
              className="inline-flex h-5 w-5 items-center justify-center rounded text-neutral-400 hover:bg-white/10 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {addingFile && (
            <form onSubmit={handleCreateFile} className="border-b border-white/10 p-2">
              <input
                type="text"
                autoFocus
                value={newFileName}
                onChange={(e) => {
                  setNewFileName(e.target.value);
                  setNewFileError(null);
                }}
                placeholder="data.js"
                className="w-full rounded border border-sky-400/40 bg-[#080C16] px-2 py-1 font-mono text-[11px] text-white placeholder:text-neutral-500 focus:outline-none"
              />
              {newFileError && (
                <p className="mt-1 text-[10px] text-rose-400">{newFileError}</p>
              )}
            </form>
          )}

          <div className="vortex-scroll min-h-0 flex-1 overflow-y-auto py-1.5">
            {fileNames.map((name) => {
              const selected = name === currentName;
              const isCore = name.toLowerCase() === 'index.html';
              return (
                <div
                  key={name}
                  className={`group flex items-center justify-between px-2.5 py-1.5 text-xs transition ${
                    selected
                      ? 'bg-sky-500/15 font-medium text-sky-200'
                      : 'text-neutral-400 hover:bg-white/5 hover:text-neutral-200'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`studio-file-tab-${name}`}
                    onClick={() => onSelectFile(name)}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    {getFileIcon(name)}
                    <span className="truncate font-mono text-[11.5px]">{name}</span>
                  </button>
                  {!isCore && fileNames.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteFile(name)}
                      title={`Delete ${name}`}
                      aria-label={`Delete ${name}`}
                      className="hidden h-4 w-4 shrink-0 items-center justify-center rounded text-neutral-500 hover:text-rose-400 group-hover:inline-flex"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}

      {/* Right Live Editable Editor */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Editor Toolbar */}
        {compact ? (
          <div className="flex flex-col border-b border-white/10 bg-[#101627]">
            <div className="vortex-scroll flex min-w-0 items-center gap-1 overflow-x-auto border-b border-white/6 px-2.5 py-1.5">
              {fileNames.map((name) => (
                <button
                  key={name}
                  type="button"
                  data-testid={`studio-file-tab-${name}`}
                  onClick={() => onSelectFile(name)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 font-mono text-[11px] transition ${
                    name === currentName
                      ? 'bg-sky-500/20 font-semibold text-sky-200'
                      : 'text-neutral-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  {getFileIcon(name)}
                  <span>{name}</span>
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <span className="text-[10.5px] text-neutral-500 tabular-nums">
                {lineCount} {lineCount === 1 ? 'line' : 'lines'}
              </span>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  data-testid="studio-run-code-btn"
                  onClick={onRunPreview}
                  title="Apply edits to live preview (Ctrl/Cmd+S)"
                  className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
                >
                  <Play className="h-3 w-3 fill-current" />
                  <span>Apply Edits</span>
                </button>

                <button
                  type="button"
                  data-testid="app-code-copy-btn"
                  onClick={() => void handleCopyFile()}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/12 bg-[#161F35] px-2 text-[11px] font-medium text-neutral-200 transition hover:bg-[#202C49] hover:text-white"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy File</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="studio-download-zip-btn"
                  onClick={onDownloadZip}
                  title="Download Project ZIP"
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/12 bg-[#161F35] px-2 text-[11px] font-medium text-neutral-200 transition hover:bg-[#202C49] hover:text-white"
                >
                  <Download className="h-3 w-3" />
                  <span>ZIP</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#101627] px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-2 text-xs">
              {getFileIcon(currentName)}
              <span className="truncate font-mono font-medium text-white">{currentName}</span>
              <span className="text-[11px] text-neutral-500 tabular-nums">
                {lineCount} {lineCount === 1 ? 'line' : 'lines'}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                data-testid="studio-run-code-btn"
                onClick={onRunPreview}
                title="Apply edits to live preview (Ctrl/Cmd+S)"
                className="inline-flex h-7 items-center gap-1 rounded-lg bg-emerald-500/20 px-2.5 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500 hover:text-slate-950"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>Apply Edits</span>
              </button>

              <button
                type="button"
                data-testid="app-code-copy-btn"
                onClick={() => void handleCopyFile()}
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/12 bg-[#161F35] px-2 text-[11px] font-medium text-neutral-200 transition hover:bg-[#202C49] hover:text-white"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" />
                    <span className="hidden sm:inline">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    <span className="hidden sm:inline">Copy File</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="studio-download-zip-btn"
                onClick={onDownloadZip}
                title="Download Project ZIP"
                className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/12 bg-[#161F35] px-2 text-[11px] font-medium text-neutral-200 transition hover:bg-[#202C49] hover:text-white"
              >
                <Download className="h-3 w-3" />
                <span className="hidden sm:inline">ZIP</span>
              </button>
            </div>
          </div>
        )}

        {/* Gutter + Syntax-Highlighted Live Editable Layer */}
        <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[#080C15]">
          <div
            ref={gutterRef}
            aria-hidden="true"
            className="w-11 shrink-0 select-none overflow-hidden border-r border-white/8 bg-[#0B101D] py-3 pr-2.5 text-right font-mono text-[11.5px] leading-[1.6] text-neutral-600 tabular-nums"
          >
            {Array.from({ length: lineCount }, (_, idx) => (
              <div key={idx}>{idx + 1}</div>
            ))}
          </div>
          <div className="relative min-h-0 min-w-0 flex-1 overflow-hidden">
            {canHighlight && (
              <pre
                ref={highlightRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 m-0 overflow-hidden whitespace-pre p-3 font-mono text-[12px] leading-[1.6]"
              >
                {highlightedTokens.map((tok, i) => (
                  <span key={i} className={tok.className}>
                    {tok.text}
                  </span>
                ))}
                {currentContent.endsWith('\n') ? ' ' : ''}
              </pre>
            )}
            <textarea
              ref={editorRef}
              data-testid="app-code-inspector"
              value={currentContent}
              onChange={(e) => onChangeFileContent(currentName, e.target.value)}
              onKeyDown={handleKeyDown}
              onScroll={syncScroll}
              wrap="off"
              spellCheck={false}
              autoCapitalize="off"
              autoCorrect="off"
              aria-label={`Code editor for ${currentName}`}
              className={`vortex-scroll relative z-10 h-full min-h-0 w-full resize-none overflow-auto whitespace-pre bg-transparent p-3 font-mono text-[12px] leading-[1.6] caret-sky-400 focus:outline-none ${
                canHighlight ? 'text-transparent selection:bg-sky-500/35' : 'text-sky-100/95'
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
