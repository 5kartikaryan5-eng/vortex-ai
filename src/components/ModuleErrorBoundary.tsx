import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

export interface ModuleErrorBoundaryProps {
  /** Human-friendly name shown in the recovery card (e.g., "Study Hub"). */
  name: string;
  children: ReactNode;
  /** Compact inline fallback suited for sub-panels and chat media cards. */
  compact?: boolean;
  /** If true, renders fallback (or null) silently without showing an error card. */
  silent?: boolean;
  /** Custom fallback node when an error occurs. */
  fallback?: ReactNode;
  /** Optional reset keys: when any key changes, the boundary clears its error automatically. */
  resetKeys?: readonly unknown[];
  /** Optional callback triggered when the user clicks "Try Again". */
  onReset?: () => void;
}

interface ModuleErrorBoundaryState {
  hasError: boolean;
}

function keysChanged(prev: readonly unknown[] | undefined, next: readonly unknown[] | undefined): boolean {
  if (prev === next) return false;
  if (!prev || !next || prev.length !== next.length) return true;
  for (let i = 0; i < prev.length; i += 1) {
    if (!Object.is(prev[i], next[i])) return true;
  }
  return false;
}

/**
 * Reusable React error boundary that isolates runtime exceptions inside any
 * Vortex module so the rest of the application stays smooth and demo-ready.
 */
export class ModuleErrorBoundary extends Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  state: ModuleErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ModuleErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`[Vortex ErrorBoundary: ${this.props.name}]`, error, errorInfo?.componentStack);
  }

  componentDidUpdate(prevProps: ModuleErrorBoundaryProps) {
    if (this.state.hasError && keysChanged(prevProps.resetKeys, this.props.resetKeys)) {
      this.setState({ hasError: false });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.silent) {
      return this.props.fallback ?? null;
    }

    if (this.props.fallback) {
      return this.props.fallback;
    }

    if (this.props.compact) {
      return (
        <div
          role="alert"
          data-testid={`error-boundary-${this.props.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/25 bg-[#13131A] px-4 py-3 text-xs text-neutral-200"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="truncate">
              {this.props.name} encountered a temporary glitch.
            </span>
          </div>
          <button
            type="button"
            onClick={this.handleReset}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#2563EB]/25 px-2.5 py-1.5 text-xs font-semibold text-sky-100 transition-colors hover:bg-[#2563EB]/40"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Try Again</span>
          </button>
        </div>
      );
    }

    return (
      <div
        role="alert"
        data-testid={`error-boundary-${this.props.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        className="mx-auto flex min-h-[260px] w-full max-w-lg flex-col items-center justify-center rounded-3xl border border-white/12 bg-[#101018]/95 px-6 py-8 text-center shadow-[0_18px_48px_rgba(0,0,0,0.6)]"
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/35 bg-amber-500/12 text-amber-300">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="font-[var(--font-display)] text-lg font-semibold text-white">
          {this.props.name} hit a quick snag
        </h2>
        <p className="mt-1.5 max-w-sm text-sm text-neutral-400">
          Everything else in Vortex is still running smoothly. Tap below to reload this panel instantly.
        </p>
        <button
          type="button"
          onClick={this.handleReset}
          className="mt-5 inline-flex items-center gap-2 rounded-xl border border-sky-400/55 bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(37,99,235,0.35)] transition-all hover:bg-[#3B82F6]"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Reload {this.props.name}</span>
        </button>
      </div>
    );
  }
}
