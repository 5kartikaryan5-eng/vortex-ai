import React, { useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  Clock,
  Copy,
  FileCode2,
  FolderOpen,
  Gamepad2,
  Globe,
  LayoutDashboard,
  Link2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { StudioProjectCategory, StudioProjectRecord } from '../types/appBuilder';
import { formatRelativeTime } from '../utils/appGenerator';

export type GalleryFilterKey = 'all' | 'apps' | 'games' | 'published';

export interface StudioStarterIdea {
  label: string;
  summary: string;
  category: StudioProjectCategory;
  prompt: string;
}

export const STUDIO_STARTER_TEMPLATES: StudioStarterIdea[] = [
  {
    label: 'Personal Expense & Budget Tracker',
    summary: 'Track income, expenses, charts, filters, and CSV export.',
    category: 'Dashboard',
    prompt:
      'Build a Personal Expense & Budget Tracker with income/expense entry, category tags, live balance summary, interactive spending chart, search & filters, CSV export, and localStorage saving.',
  },
  {
    label: 'Neon Space Shooter Game',
    summary: '60fps arcade Canvas shooter with particles, SFX, and high scores.',
    category: 'Game',
    prompt:
      'Build a Neon Space Shooter arcade game using HTML5 Canvas with smooth 60fps ship movement, laser fire, enemy waves, particle explosions, power-ups, sound effects toggle, mobile touch controls, and saved high score.',
  },
  {
    label: 'Interactive Study Pomodoro & Notes App',
    summary: 'Circular focus timer, break modes, chime audio, and saved tasks.',
    category: 'Tool',
    prompt:
      'Build an Interactive Study Pomodoro & Notes App with a circular countdown timer (25/5/15 modes), gentle Web Audio chime, daily session counter, quick study notes, task checklist, and localStorage persistence.',
  },
];

function getCategoryMeta(category: StudioProjectCategory) {
  switch (category) {
    case 'Game':
      return {
        icon: Gamepad2,
        badgeClass: 'border-fuchsia-400/30 bg-fuchsia-500/12 text-fuchsia-300',
      };
    case 'Dashboard':
      return {
        icon: LayoutDashboard,
        badgeClass: 'border-amber-400/30 bg-amber-500/12 text-amber-300',
      };
    case 'Tool':
      return {
        icon: Wrench,
        badgeClass: 'border-cyan-400/30 bg-cyan-500/12 text-cyan-300',
      };
    case 'Portfolio':
      return {
        icon: Briefcase,
        badgeClass: 'border-violet-400/30 bg-violet-500/12 text-violet-300',
      };
    default:
      return {
        icon: Sparkles,
        badgeClass: 'border-sky-400/30 bg-sky-500/12 text-sky-300',
      };
  }
}

interface ProjectCardProps {
  project: StudioProjectRecord;
  isCopied: boolean;
  isDeleting: boolean;
  onOpen: (id: string) => void;
  onCopyLiveUrl: (project: StudioProjectRecord) => void;
  onDuplicate: (id: string) => void;
  onRequestDelete: (id: string) => void;
  onConfirmDelete: (id: string) => void;
  onCancelDelete: () => void;
}

const ProjectCard = React.memo<ProjectCardProps>(
  ({
    project,
    isCopied,
    isDeleting,
    onOpen,
    onCopyLiveUrl,
    onDuplicate,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
  }) => {
    const fileCount = Object.keys(project.files || {}).length;
    const latestVersion = project.versions?.[0]?.versionNumber || 0;
    const category = project.category || 'Web App';
    const meta = getCategoryMeta(category);
    const CategoryIcon = meta.icon;

    return (
      <article
        data-testid={`studio-project-card-${project.id}`}
        className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0D1220] p-4 transition-all hover:border-sky-400/35 hover:bg-[#11182B]"
      >
        <div>
          {/* Category Badge + LIVE Indicator */}
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
            >
              <CategoryIcon className="h-3 w-3" />
              <span>{category}</span>
            </span>

            {project.publishedUrl && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-300">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                LIVE
              </span>
            )}
          </div>

          <h3 className="line-clamp-1 text-sm font-bold text-white">{project.title}</h3>

          <p className="mt-1 line-clamp-2 min-h-[34px] text-xs leading-relaxed text-neutral-400">
            {project.summary || 'Modular interactive web app'}
          </p>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/8 bg-[#12192A] px-2 py-0.5 font-mono text-[10.5px] text-sky-200/85">
              <FileCode2 className="h-3 w-3 text-sky-400" />
              <span>
                {fileCount} {fileCount === 1 ? 'file' : 'files'}
                {latestVersion > 0 ? ` • v${latestVersion}` : ''}
              </span>
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" />
              <span>Edited {formatRelativeTime(project.updatedAt)}</span>
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/8 pt-3">
          <button
            type="button"
            data-testid={`studio-open-project-${project.id}`}
            onClick={() => onOpen(project.id)}
            className="inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-500/15 px-3 text-xs font-semibold text-sky-300 transition hover:bg-sky-500 hover:text-slate-950"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>Open Studio</span>
          </button>

          <div className="flex items-center gap-1">
            {project.publishedUrl && (
              <button
                type="button"
                onClick={() => onCopyLiveUrl(project)}
                title="Copy Link"
                aria-label="Copy Link"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141B2D] text-neutral-300 transition hover:border-emerald-400/40 hover:text-emerald-300"
              >
                {isCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Link2 className="h-3.5 w-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              data-testid={`studio-duplicate-project-${project.id}`}
              onClick={() => onDuplicate(project.id)}
              title="Duplicate Project"
              aria-label="Duplicate Project"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141B2D] text-neutral-300 transition hover:border-sky-400/40 hover:text-sky-300"
            >
              <Copy className="h-3.5 w-3.5" />
            </button>

            {isDeleting ? (
              <button
                type="button"
                data-testid={`studio-confirm-delete-${project.id}`}
                onClick={() => onConfirmDelete(project.id)}
                onBlur={onCancelDelete}
                className="inline-flex h-8 items-center rounded-lg bg-rose-600 px-2 text-[11px] font-semibold text-white hover:bg-rose-500"
              >
                Confirm
              </button>
            ) : (
              <button
                type="button"
                data-testid={`studio-delete-project-${project.id}`}
                onClick={() => onRequestDelete(project.id)}
                title="Delete Project"
                aria-label="Delete Project"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#141B2D] text-neutral-400 transition hover:border-rose-400/40 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </article>
    );
  },
);
ProjectCard.displayName = 'ProjectCard';

interface StudioProjectsGalleryProps {
  projects: readonly StudioProjectRecord[];
  onCreateBlankProject: () => void;
  onCreateFromStarter: (starter: StudioStarterIdea) => void;
  onOpenProject: (projectId: string) => void;
  onDuplicateProject: (projectId: string) => void;
  onDeleteProject: (projectId: string) => void;
}

export const StudioProjectsGallery: React.FC<StudioProjectsGalleryProps> = ({
  projects,
  onCreateBlankProject,
  onCreateFromStarter,
  onOpenProject,
  onDuplicateProject,
  onDeleteProject,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKey, setFilterKey] = useState<GalleryFilterKey>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const counts = useMemo(() => {
    let apps = 0;
    let games = 0;
    let published = 0;
    for (const p of projects) {
      if (p.category === 'Game') games++;
      else apps++;
      if (p.publishedUrl) published++;
    }
    return { all: projects.length, apps, games, published };
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (filterKey === 'games' && p.category !== 'Game') return false;
      if (filterKey === 'apps' && p.category === 'Game') return false;
      if (filterKey === 'published' && !p.publishedUrl) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [filterKey, projects, searchQuery]);

  const handleCopyLiveUrl = async (project: StudioProjectRecord) => {
    if (!project.publishedUrl) return;
    try {
      await navigator.clipboard.writeText(project.publishedUrl);
      setCopiedId(project.id);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === project.id ? null : cur));
      }, 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const filterPills: Array<{ key: GalleryFilterKey; label: string; count: number }> = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'apps', label: 'Apps', count: counts.apps },
    { key: 'games', label: 'Games', count: counts.games },
    { key: 'published', label: 'Published', count: counts.published },
  ];

  return (
    <div
      data-testid="studio-projects-gallery"
      className="flex h-full w-full flex-col overflow-hidden bg-[#060912]"
    >
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0A0E19]/95 px-4 py-3.5 backdrop-blur-md sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-400/25 bg-sky-500/10 text-sky-400">
            <Sparkles className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-white sm:text-lg">
                My Projects
              </h2>
              <span
                data-testid="studio-projects-count"
                className="rounded-md border border-sky-400/25 bg-sky-500/12 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-300 tabular-nums"
              >
                {projects.length}
              </span>
            </div>
            <p className="text-[11px] text-neutral-400">
              Vortex App Studio • Saved automatically on this device
            </p>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2.5 sm:flex-initial">
          <div className="relative min-w-[160px] max-w-xs flex-1 sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
            <input
              type="search"
              data-testid="studio-projects-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects..."
              aria-label="Search projects"
              className="h-9 w-full rounded-xl border border-white/10 bg-[#101524] pl-8 pr-3 text-xs text-white placeholder:text-neutral-500 focus:border-sky-400/55 focus:outline-none"
            />
          </div>

          <button
            type="button"
            data-testid="studio-new-app-btn"
            onClick={onCreateBlankProject}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-sky-500 px-3.5 text-xs font-semibold text-slate-950 shadow-lg shadow-sky-500/20 transition hover:bg-sky-400"
          >
            <Plus className="h-4 w-4" />
            <span>New App</span>
          </button>
        </div>
      </header>

      {/* Main Scrollable Content */}
      <div className="vortex-scroll min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-8">
          {/* Quick Starter Templates */}
          <section>
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                Start from a Template
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {STUDIO_STARTER_TEMPLATES.map((starter) => {
                const meta = getCategoryMeta(starter.category);
                const StarterIcon = meta.icon;
                return (
                  <button
                    key={starter.label}
                    type="button"
                    data-testid={`gallery-starter-${starter.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
                    onClick={() => onCreateFromStarter(starter)}
                    className="group flex flex-col items-start rounded-2xl border border-white/10 bg-[#0D1220] p-4 text-left transition-all hover:border-sky-400/45 hover:bg-[#121A2E]"
                  >
                    <div className="mb-2 flex w-full items-center justify-between gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-400/20 bg-sky-500/10 text-sky-400 transition group-hover:scale-105">
                        <StarterIcon className="h-4 w-4" />
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                      >
                        {starter.category}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-white group-hover:text-sky-200">
                      {starter.label}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-neutral-400">
                      {starter.summary}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Saved Projects Grid + Category Filters */}
          <section>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                Your Workspace Apps ({filteredProjects.length})
              </p>

              <div
                role="tablist"
                aria-label="Filter projects"
                className="flex flex-wrap items-center gap-1.5"
              >
                {filterPills.map((pill) => {
                  const active = filterKey === pill.key;
                  return (
                    <button
                      key={pill.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-testid={`studio-filter-${pill.key}`}
                      onClick={() => setFilterKey(pill.key)}
                      className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition ${
                        active
                          ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                          : 'border-white/10 bg-[#0D1220] text-neutral-400 hover:border-white/20 hover:text-white'
                      }`}
                    >
                      {pill.key === 'published' && (
                        <Globe className="h-3 w-3 text-emerald-400" />
                      )}
                      <span>{pill.label}</span>
                      <span className="font-mono text-[10px] opacity-75 tabular-nums">
                        {pill.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {projects.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#0B101D] px-6 py-14 text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/10 bg-white/5 text-sky-400">
                  <FolderOpen className="h-6 w-6" />
                </div>
                <h3 className="text-base font-semibold text-white">
                  No saved apps yet
                </h3>
                <p className="mt-1 max-w-sm text-xs leading-relaxed text-neutral-400">
                  Create a fresh app above or pick a starter template to open it directly inside Vortex App Studio.
                </p>
                <button
                  type="button"
                  onClick={onCreateBlankProject}
                  className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-xl bg-sky-500 px-4 text-xs font-semibold text-slate-950 transition hover:bg-sky-400"
                >
                  <Plus className="h-4 w-4" />
                  <span>Create Your First App</span>
                </button>
              </div>
            ) : filteredProjects.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-[#0B101D] px-6 py-10 text-center">
                <p className="text-sm font-medium text-neutral-300">
                  No matching projects found
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setFilterKey('all');
                  }}
                  className="mt-2 text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredProjects.map((project) => (
                  <ProjectCard
                    key={project.id}
                    project={project}
                    isCopied={copiedId === project.id}
                    isDeleting={confirmDeleteId === project.id}
                    onOpen={onOpenProject}
                    onCopyLiveUrl={(p) => void handleCopyLiveUrl(p)}
                    onDuplicate={onDuplicateProject}
                    onRequestDelete={(id) => setConfirmDeleteId(id)}
                    onConfirmDelete={(id) => {
                      setConfirmDeleteId(null);
                      onDeleteProject(id);
                    }}
                    onCancelDelete={() => setConfirmDeleteId(null)}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
