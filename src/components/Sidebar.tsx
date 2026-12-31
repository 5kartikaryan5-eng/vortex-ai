import { memo, useState } from 'react';
import {
  Check,
  Code2,
  GraduationCap,
  LayoutGrid,
  LogOut,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ChatSession } from '../types/chat';
import type { WorkspaceView } from '../types/study';
import { getUserInitials, type VortexAuthSession } from '../utils/auth';
import { VortexOrb } from './VortexOrb';

interface SidebarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  activeWorkspace: WorkspaceView;
  isOpen: boolean;
  userSession?: VortexAuthSession | null;
  onLogout?: () => void;
  onCloseMobile: () => void;
  onToggleCollapse: () => void;
  onSelectWorkspace: (workspace: WorkspaceView) => void;
  onNewChat: () => void;
  onSelectSession: (id: string) => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
}

interface SidebarSessionRowProps {
  session: ChatSession;
  isActive: boolean;
  isEditing: boolean;
  draftTitle: string;
  onDraftTitleChange: (val: string) => void;
  onStartEdit: (session: ChatSession) => void;
  onCommitEdit: (id: string) => void;
  onCancelEdit: () => void;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onCloseMobile: () => void;
}

const SidebarSessionRow = memo(function SidebarSessionRow({
  session,
  isActive,
  isEditing,
  draftTitle,
  onDraftTitleChange,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onSelect,
  onDelete,
  onCloseMobile,
}: SidebarSessionRowProps) {
  return (
    <div
      className={`group flex items-center gap-1.5 rounded-xl border px-2.5 py-2 transition-all ${
        isActive
          ? 'border-white/20 bg-[#1B1B22] text-white'
          : 'border-transparent text-neutral-400 hover:border-white/10 hover:bg-white/[0.04] hover:text-neutral-100'
      }`}
    >
      {isEditing ? (
        <form
          className="flex flex-1 items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            onCommitEdit(session.id);
          }}
        >
          <input
            type="text"
            value={draftTitle}
            onChange={(e) => onDraftTitleChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                onCancelEdit();
              }
            }}
            aria-label={`Edit title for ${session.title}`}
            autoFocus
            className="min-w-0 flex-1 rounded-lg border border-[#3B82F6]/60 bg-[#0D0D11] px-2 py-1 text-xs text-white focus:outline-none"
          />
          <button
            type="submit"
            aria-label={`Save title for ${session.title}`}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-sky-400 hover:bg-[#2563EB]/20 hover:shadow-[0_0_12px_rgba(59,130,246,0.3)]"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCancelEdit}
            aria-label="Cancel rename"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-neutral-400 hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </form>
      ) : (
        <>
          <button
            type="button"
            onClick={() => {
              onSelect(session.id);
              onCloseMobile();
            }}
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-0.5 text-left focus-visible:outline-2 focus-visible:outline-sky-400"
          >
            {session.kind === 'study' ? (
              <GraduationCap
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-sky-300' : 'text-sky-400/80 group-hover:text-sky-300'
                }`}
              />
            ) : session.kind === 'code' ? (
              <Code2
                className={`h-4 w-4 shrink-0 ${
                  isActive
                    ? 'text-emerald-300'
                    : 'text-emerald-400/80 group-hover:text-emerald-300'
                }`}
              />
            ) : session.kind === 'app' ? (
              <LayoutGrid
                className={`h-4 w-4 shrink-0 ${
                  isActive
                    ? 'text-violet-300'
                    : 'text-violet-400/80 group-hover:text-violet-300'
                }`}
              />
            ) : (
              <MessageSquare
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-sky-400' : 'text-neutral-500 group-hover:text-neutral-300'
                }`}
              />
            )}
            <span className="flex min-w-0 flex-1 items-center gap-1.5">
              <span className="truncate text-sm font-medium">{session.title}</span>
              {session.kind === 'study' && (
                <span
                  data-testid="study-session-badge"
                  className="shrink-0 rounded-md border border-sky-400/35 bg-[#2563EB]/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-200"
                >
                  Study
                </span>
              )}
              {session.kind === 'code' && (
                <span
                  data-testid="code-session-badge"
                  className="shrink-0 rounded-md border border-emerald-400/35 bg-emerald-500/18 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-200"
                >
                  Code
                </span>
              )}
              {session.kind === 'app' && (
                <span
                  data-testid="app-session-badge"
                  className="shrink-0 rounded-md border border-violet-400/35 bg-violet-500/18 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-200"
                >
                  App
                </span>
              )}
            </span>
          </button>

          <div className="flex shrink-0 items-center gap-0.5 opacity-80 transition-opacity md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100">
            <button
              type="button"
              onClick={() => onStartEdit(session)}
              aria-label={`Rename chat ${session.title}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-[#2563EB]/20 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(session.id)}
              aria-label={`Delete chat ${session.title}`}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-rose-500/15 hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-rose-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
});

export const Sidebar = memo(function Sidebar({
  sessions,
  activeSessionId,
  activeWorkspace,
  isOpen,
  userSession,
  onLogout,
  onCloseMobile,
  onToggleCollapse,
  onSelectWorkspace,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onDeleteSession,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  const startEditing = (session: ChatSession) => {
    setEditingId(session.id);
    setDraftTitle(session.title);
  };

  const commitEdit = (id: string) => {
    if (draftTitle.trim()) {
      onRenameSession(id, draftTitle.trim());
    }
    setEditingId(null);
  };

  const cancelEdit = () => setEditingId(null);

  const sidebarContent = (
    <aside
      aria-label="Vortex conversation history"
      className="vortex-glass flex h-full w-[276px] shrink-0 flex-col border-r border-white/10 shadow-[8px_0_32px_rgba(0,0,0,0.55)]"
    >
      {/* Brand Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <VortexOrb size="sm" />
          <div className="min-w-0">
            <span className="block truncate font-[var(--font-display)] text-base font-semibold tracking-tight text-[#CFD4DE]">
              Vortex
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Collapse sidebar"
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-[#2563EB]/15 hover:text-sky-300 hover:shadow-[0_0_14px_rgba(59,130,246,0.28)] active:bg-[#2563EB]/25 focus-visible:outline-2 focus-visible:outline-sky-400 md:inline-flex"
        >
          <PanelLeftClose className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-neutral-400 transition-all hover:bg-[#2563EB]/15 hover:text-sky-300 focus-visible:outline-2 focus-visible:outline-sky-400 md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Workspace Mode Toggle: Chat vs Study vs Code vs Apps */}
      <div className="px-3 pt-3">
        <div
          role="tablist"
          aria-label="Workspace mode"
          className="grid grid-cols-4 gap-1 rounded-xl border border-white/10 bg-[#141419] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeWorkspace === 'chat'}
            data-testid="workspace-toggle-chat"
            onClick={() => {
              onSelectWorkspace('chat');
              onCloseMobile();
            }}
            className={`flex items-center justify-center rounded-lg px-1 py-2 text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeWorkspace === 'chat'
                ? 'border border-[#3B82F6]/70 bg-[#2563EB]/25 text-white shadow-[0_0_16px_rgba(37,99,235,0.34)] hover:bg-[#2563EB]/32'
                : 'border border-transparent text-neutral-400 hover:bg-white/[0.05] hover:text-neutral-200'
            }`}
          >
            <span>Chat</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeWorkspace === 'study'}
            data-testid="workspace-toggle-study"
            onClick={() => {
              onSelectWorkspace('study');
              onCloseMobile();
            }}
            className={`flex items-center justify-center rounded-lg px-1 py-2 text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeWorkspace === 'study'
                ? 'border border-[#3B82F6]/70 bg-[#2563EB]/25 text-white shadow-[0_0_16px_rgba(37,99,235,0.34)] hover:bg-[#2563EB]/32'
                : 'border border-transparent text-neutral-400 hover:bg-white/[0.05] hover:text-neutral-200'
            }`}
          >
            <span>Study</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeWorkspace === 'code'}
            data-testid="workspace-toggle-code"
            onClick={() => {
              onSelectWorkspace('code');
              onCloseMobile();
            }}
            className={`flex items-center justify-center rounded-lg px-1 py-2 text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeWorkspace === 'code'
                ? 'border border-[#3B82F6]/70 bg-[#2563EB]/25 text-white shadow-[0_0_16px_rgba(37,99,235,0.34)] hover:bg-[#2563EB]/32'
                : 'border border-transparent text-neutral-400 hover:bg-white/[0.05] hover:text-neutral-200'
            }`}
          >
            <span>Code</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeWorkspace === 'apps'}
            data-testid="workspace-toggle-apps"
            onClick={() => {
              onSelectWorkspace('apps');
              onCloseMobile();
            }}
            className={`flex items-center justify-center rounded-lg px-1 py-2 text-[11px] font-semibold transition-all whitespace-nowrap ${
              activeWorkspace === 'apps'
                ? 'border border-violet-400/70 bg-violet-600/25 text-white shadow-[0_0_16px_rgba(139,92,246,0.36)] hover:bg-violet-600/32'
                : 'border border-transparent text-neutral-400 hover:bg-white/[0.05] hover:text-neutral-200'
            }`}
          >
            <span>Apps</span>
          </button>
        </div>
      </div>

      {/* Primary Action: + New Chat */}
      <div className="p-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
          aria-label="+ New Chat"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-sky-400/50 bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_0_18px_rgba(37,99,235,0.34)] transition-all hover:bg-[#3B82F6] hover:border-sky-300/75 hover:shadow-[0_0_26px_rgba(56,189,248,0.48)] active:scale-[0.99] active:shadow-[0_0_30px_rgba(56,189,248,0.58)] focus-visible:outline-2 focus-visible:outline-sky-400 whitespace-nowrap"
        >
          <Plus className="h-4 w-4 text-white" />
          <span>New Chat</span>
        </button>
      </div>

      {/* Saved Chat History */}
      <div className="px-4 pb-2 pt-1">
        <span className="text-xs font-medium text-neutral-400">Saved Conversations</span>
      </div>

      <nav className="vortex-scroll flex-1 overflow-y-auto px-2.5 pb-4 space-y-1">
        {sessions.length === 0 ? (
          <div className="rounded-xl border border-white/8 bg-[#131318] px-3 py-4 text-center text-xs text-neutral-400">
            No saved chats yet. Start a prompt to save it here automatically.
          </div>
        ) : (
          sessions.map((session) => (
            <SidebarSessionRow
              key={session.id}
              session={session}
              isActive={session.id === activeSessionId}
              isEditing={editingId === session.id}
              draftTitle={editingId === session.id ? draftTitle : ''}
              onDraftTitleChange={setDraftTitle}
              onStartEdit={startEditing}
              onCommitEdit={commitEdit}
              onCancelEdit={cancelEdit}
              onSelect={onSelectSession}
              onDelete={onDeleteSession}
              onCloseMobile={onCloseMobile}
            />
          ))
        )}
      </nav>

      {/* Single Unified Bottom-Left Account Card */}
      <div className="shrink-0 border-t border-white/10 p-3">
        {userSession ? (
          <div
            data-testid="sidebar-user-card"
            className="flex w-full items-center gap-2.5 rounded-xl border border-white/12 bg-[#141419] px-3 py-2.5 shadow-[0_6px_20px_rgba(0,0,0,0.35)]"
          >
            <div
              aria-hidden="true"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-sky-400/45 bg-[#2563EB]/22 text-xs font-bold text-sky-200 shadow-[0_0_14px_rgba(37,99,235,0.22)]"
            >
              {getUserInitials(userSession.fullName)}
            </div>
            <div className="min-w-0 flex-1">
              <span
                data-testid="sidebar-user-name"
                className="block truncate text-xs font-semibold text-white"
              >
                {userSession.fullName}
              </span>
              <span
                data-testid="sidebar-user-subtitle"
                className="block truncate text-[11px] text-neutral-400"
              >
                {userSession.email}
              </span>
            </div>
            {onLogout && (
              <button
                type="button"
                data-testid="sidebar-logout-button"
                onClick={onLogout}
                aria-label="Log out"
                title="Log out"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#1B1B24] text-neutral-300 transition-all hover:border-rose-400/45 hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-2 focus-visible:outline-rose-400"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#141419] px-3 py-2.5 text-left">
            <div className="min-w-0">
              <span className="block truncate text-xs font-semibold text-neutral-200">
                Team Vortex
              </span>
              <span className="block truncate text-[11px] text-neutral-400">
                Flagship AI
              </span>
            </div>
            <Sparkles className="h-4 w-4 shrink-0 text-neutral-400" />
          </div>
        )}
      </div>
    </aside>
  );

  if (!isOpen) return null;

  return (
    <>
      <div
        className="absolute inset-0 z-40 bg-black/65 backdrop-blur-sm md:hidden"
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <div className="absolute inset-y-0 left-0 z-50 h-full md:static md:z-10">
        {sidebarContent}
      </div>
    </>
  );
});
