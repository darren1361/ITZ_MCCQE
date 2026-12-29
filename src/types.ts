export type ErrorCode = 'K' | 'M' | 'S' | 'T' | 'N' | '';

export interface BankInfo {
  id: string;
  name: string;
  exam: string;
  group: 'core' | 'mcc_official';
  questionCount: number;
  hasLocal: boolean;
  hasDrive: boolean;
  ready: boolean;
}

export interface TaxonomyItem {
  id: number;
  name: string;
  count: number;
}

export interface AnswerChoice {
  id: number;
  letter: string;
  text: string;
  isCorrect: boolean;
  correctPercentage?: number;
}

export interface QuestionItem {
  key: string; // `${qbankId}::${qid}`
  qbankId: string;
  qid: number;
  subject: string;
  system: string;
  questionHtml: string;
  explanationHtml: string;
  answers: AnswerChoice[];
}

export interface AttemptRecord {
  key: string;
  qbankId: string;
  qid: number;
  subject: string;
  system: string;
  selectedLetter: string;
  correctLetter: string;
  isCorrect: boolean;
  flagged: boolean;
  bookmarked: boolean;
  errorCode: ErrorCode;
  ruleNote: string;
  timeSec: number;
  attemptedAt: string;
}

export interface AnalyticsSummary {
  total: number;
  correct: number;
  accuracy: number;
  flagged: number;
  dueFlashcards: number;
  byBank: Array<{ id: string; total: number; correct: number; accuracy: number }>;
  bySystem: Array<{ name: string; total: number; correct: number; accuracy: number }>;
  byError: Record<string, number>;
  trend?: Array<{ date: string; total: number; correct: number; accuracy: number }>;
}

export interface FlashcardRecord {
  id: string;
  key?: string;
  deck: string;
  front: string;
  back: string;
  intervalDays: number;
  ease: number;
  reps: number;
  dueAt: string;
  createdAt: string;
}

export interface PracticeExamLog {
  id: string;
  bankId: string;
  name: string;
  date: string;
  correct: number;
  total: number;
  percent: number;
  notes: string;
}

export interface SavedBlock {
  id: string;
  bankId: string;
  bankName: string;
  mode: 'tutor' | 'timed' | 'official';
  subjectLabel: string;
  status: 'in_progress' | 'completed';
  questions: QuestionItem[];
  index: number;
  selected: Record<string, string>;
  revealed: Record<string, boolean>;
  struck: Record<string, string[]>;
  flagged: Record<string, boolean>;
  bookmarked: Record<string, boolean>;
  errorCodes: Record<string, ErrorCode>;
  ruleNotes: Record<string, string>;
  highlightedHtml: Record<string, string>;
  timeSpentSec?: Record<string, number>;
  answerChanges?: Record<string, number>;
  secondsLeft: number;
  createdAt: string;
  updatedAt: string;
  score: { correct: number; answered: number; total: number; percent: number };
}

export interface NoteItem {
  id: string;
  title: string;
  system: string;
  content: string;
  pinned: boolean;
  updatedAt: string;
}

export interface LibraryLink {
  id: string;
  title: string;
  category: string;
  url: string;
  note?: string;
}
