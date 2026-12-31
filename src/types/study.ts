import type { AttachmentItem } from './chat';

export type WorkspaceView = 'chat' | 'study' | 'code' | 'apps';

export type EducationBoard =
  | 'CBSE'
  | 'ICSE / ISC'
  | 'State Board'
  | 'Kids Early Learning'
  | 'JEE / NEET / CUET'
  | 'College / University / Competitive';

export type EducationGrade =
  | 'Nursery'
  | 'LKG'
  | 'UKG'
  | 'Class 1'
  | 'Class 2'
  | 'Class 3'
  | 'Class 4'
  | 'Class 5'
  | 'Class 6'
  | 'Class 7'
  | 'Class 8'
  | 'Class 9'
  | 'Class 10'
  | 'Class 11'
  | 'Class 12'
  | 'Undergraduate / College'
  | 'Postgraduate / Research'
  | 'Competitive Exams (UPSC / SSC / Coding)';

export type StudySubject =
  | 'All Subjects / Phonics & Numbers'
  | 'Mathematics'
  | 'Environmental Studies (EVS)'
  | 'General Science'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Social Science / History / Geography'
  | 'English / Hindi'
  | 'Computer Science / AI'
  | 'Commerce / Accountancy / Economics'
  | 'Engineering / Medical / Law';

export type StudyLanguage = 'Auto' | 'English' | 'Hinglish' | 'Hindi';

export type StudyTabId =
  | 'explainer'
  | 'notes'
  | 'tricks'
  | 'practice'
  | 'guidance'
  | 'strategy';

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface StudyFlashcard {
  id: string;
  front: string;
  back: string;
  hint?: string;
}

export interface StudyDoubtItem {
  id: string;
  question: string;
  answer: string;
  verifiedChapter?: string;
  createdAt: number;
}

export interface StudyTabOutput {
  content: string;
  quiz?: QuizQuestion[];
  verifiedChapter?: string;
  flashcards?: StudyFlashcard[];
  generatedAt: number;
}

export interface StudyConfig {
  board: EducationBoard;
  grade: EducationGrade;
  subject: StudySubject;
  topic: string;
  language: StudyLanguage;
}

export interface RoutineTask {
  id: string;
  timeSlot: string;
  durationLabel: string;
  subject: string;
  activity: string;
  type: 'study' | 'break' | 'revision';
  completed: boolean;
}

export interface StudyRoutinePlan {
  title: string;
  summary: string;
  items: RoutineTask[];
  updatedAt: number;
}

export interface StudyGenerateRequest extends StudyConfig {
  tab: StudyTabId;
  attachment?: AttachmentItem;
  verifiedChapterHint?: string;
}

export interface StudySessionAttachmentMeta {
  name: string;
  kind: 'image' | 'file';
  mimeType: string;
  size: number;
}

export interface StudySessionSnapshot {
  config: StudyConfig;
  activeTab: StudyTabId;
  cache: Record<string, StudyTabOutput>;
  verifiedChapters: Record<string, string>;
  flashcardsByKey: Record<string, StudyFlashcard[]>;
  doubtsByKey: Record<string, StudyDoubtItem[]>;
  attachmentMeta?: StudySessionAttachmentMeta;
}
