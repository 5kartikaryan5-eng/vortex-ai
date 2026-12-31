export type CodeSubTab = 'courses' | 'builder';

export type CodeCourseLevel =
  | 'Beginner'
  | 'Intermediate'
  | 'Advanced'
  | 'Pro Mastery';

export type CodeLanguageCategory =
  | 'Web & Frontend'
  | 'Backend & Enterprise'
  | 'Systems, Low-Level & Hardware'
  | 'Mobile & Cross-Platform'
  | 'Data Science, AI & Math'
  | 'Databases & Query Languages'
  | 'Scripting, DevOps & Shell'
  | 'Blockchain, Game Dev & Functional';

export interface CodeLanguageOption {
  id: string;
  label: string;
  category: CodeLanguageCategory;
  pistonLang: string;
  pistonVersion: string;
  fileExt: string;
  hljsLang: string;
  isWebRunner?: boolean;
  isReactRunner?: boolean;
  skipPiston?: boolean;
  defaultCode: string;
}

export interface CodeCourseModule {
  stepNumber?: number;
  level: CodeCourseLevel;
  title: string;
  summary: string;
  keyConcepts: string[];
  lessonMarkdown: string;
  runnableCode: string;
  commonPitfalls: string[];
  challengePrompt: string;
}

export interface CodeRunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  engineLabel: string;
  isSimulated?: boolean;
}

export interface CodeProjectFile {
  path: string;
  content: string;
  language: string;
}

export interface CodeBuildPlanFile {
  path: string;
  purpose: string;
}

export interface CodeBuildPlan {
  title: string;
  summary: string;
  architecture: string;
  stack: string;
  entryFile: string;
  files: CodeBuildPlanFile[];
}

export interface CodeBuilderHistoryItem {
  id: string;
  prompt: string;
  summary: string;
  changedFiles: string[];
  timestamp: number;
}

export interface CodeBuilderChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  changedFiles?: string[];
  suggestions?: string[];
  timestamp: number;
}

export interface CodeStarterTemplate {
  id: string;
  title: string;
  tagline: string;
  category: string;
  prompt: string;
  accent: string;
}

export interface CodeLessonDoubtMessage {
  id: string;
  question: string;
  answer: string;
  timestamp: number;
}

export interface CodeSessionSnapshot {
  activeSubTab: CodeSubTab;
  selectedLanguageId: string;
  customLanguage: string;
  selectedCourseLevel?: CodeCourseLevel;
  courseLanguageLabel: string;
  courseModules: CodeCourseModule[];
  activeModuleIndex: number;
  completedModuleIndices?: number[];
  lessonDoubts?: Record<number, CodeLessonDoubtMessage[]>;
  runnerCode: string;
  runnerStdin: string;
  lastRunResult: CodeRunResult | null;
  builderPrompt: string;
  activeTemplateId: string | null;
  buildPlan: CodeBuildPlan | null;
  projectFiles: CodeProjectFile[];
  activeFilePath: string | null;
  builderHistory: CodeBuilderHistoryItem[];
  builderMessages?: CodeBuilderChatMessage[];
  latestSuggestions?: string[];
}
