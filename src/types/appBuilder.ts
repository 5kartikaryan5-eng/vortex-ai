export type StudioFileMap = Record<string, string>;

export type AppViewportMode = 'desktop' | 'tablet' | 'mobile';

export type StudioViewMode = 'preview' | 'code' | 'split';

export type StudioProjectCategory = 'Web App' | 'Game' | 'Dashboard' | 'Tool' | 'Portfolio';

export interface AppBuilderMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  highlights?: string[];
  timestamp: number;
}

export interface StudioVersionSnapshot {
  id: string;
  versionNumber: number;
  label: string;
  summary: string;
  files: StudioFileMap;
  createdAt: number;
}

export interface StudioConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error';
  message: string;
  line?: number;
  timestamp: number;
}

export interface PublishedAppRecord {
  id: string;
  title: string;
  html: string;
  createdAt: number;
}

export interface StudioProjectRecord {
  id: string;
  title: string;
  summary: string;
  category: StudioProjectCategory;
  files: StudioFileMap;
  activeFile: string;
  versions: StudioVersionSnapshot[];
  messages: AppBuilderMessage[];
  suggestions: string[];
  viewMode: StudioViewMode;
  viewportMode: AppViewportMode;
  publishedId?: string | null;
  publishedUrl?: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface AppBuilderSessionSnapshot {
  title: string;
  html: string;
  files?: StudioFileMap;
  activeProjectId?: string | null;
  messages: AppBuilderMessage[];
  suggestions: string[];
  viewportMode: AppViewportMode;
  activePaneMode?: StudioViewMode;
  lastPublishedId?: string | null;
  lastPublishedUrl?: string | null;
}
