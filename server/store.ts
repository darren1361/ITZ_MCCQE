/**
 * Namespaced progress store keyed strictly by `${qbankId}::${qid}` so numeric
 * QIDs never collide across MCCQE banks.
 * Writes atomically using unique temp filenames to prevent concurrent write races.
 */
import * as fs from 'fs';
import * as path from 'path';

export type ErrorCode = 'K' | 'M' | 'S' | 'T' | 'N' | '';

export interface AttemptRecord {
  key: string; // `${qbankId}::${qid}`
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

export interface StoreState {
  examDate: string;
  attempts: Record<string, AttemptRecord>;
  flashcards: FlashcardRecord[];
  checklistDone: Record<string, boolean>;
  practiceExams: PracticeExamLog[];
}

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
const STORE_PATH = path.join(DATA_DIR, 'progress.json');

const DEFAULT_STATE: StoreState = {
  examDate: '2027-04-20',
  attempts: {},
  flashcards: [],
  checklistDone: {},
  practiceExams: [],
};

export function loadStore(): StoreState {
  try {
    if (!fs.existsSync(STORE_PATH)) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      ...DEFAULT_STATE,
      ...parsed,
      attempts: parsed.attempts || {},
      flashcards: Array.isArray(parsed.flashcards) ? parsed.flashcards : [],
      checklistDone: parsed.checklistDone || {},
      practiceExams: Array.isArray(parsed.practiceExams) ? parsed.practiceExams : [],
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export function saveStore(state: StoreState): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STORE_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmp, STORE_PATH);
}

export function recordAttempt(input: Omit<AttemptRecord, 'key' | 'attemptedAt'>): AttemptRecord {
  const state = loadStore();
  const key = `${input.qbankId}::${input.qid}`;
  const entry: AttemptRecord = {
    ...input,
    key,
    attemptedAt: new Date().toISOString(),
  };
  state.attempts[key] = entry;
  saveStore(state);
  return entry;
}

export function computeAnalytics() {
  const state = loadStore();
  const list = Object.values(state.attempts);
  const total = list.length;
  const correct = list.filter((a) => a.isCorrect).length;
  const flagged = list.filter((a) => a.flagged).length;

  const byBank: Record<string, { total: number; correct: number }> = {};
  const bySystem: Record<string, { total: number; correct: number }> = {};
  const byError: Record<string, number> = { K: 0, M: 0, S: 0, T: 0, N: 0 };
  const byDate: Record<string, { total: number; correct: number }> = {};

  for (const a of list) {
    byBank[a.qbankId] ||= { total: 0, correct: 0 };
    byBank[a.qbankId].total += 1;
    if (a.isCorrect) byBank[a.qbankId].correct += 1;

    const sys = a.system || 'General';
    bySystem[sys] ||= { total: 0, correct: 0 };
    bySystem[sys].total += 1;
    if (a.isCorrect) bySystem[sys].correct += 1;

    if (a.errorCode && byError[a.errorCode] !== undefined) {
      byError[a.errorCode] += 1;
    }

    const day = (a.attemptedAt || '').slice(0, 10);
    if (day) {
      byDate[day] ||= { total: 0, correct: 0 };
      byDate[day].total += 1;
      if (a.isCorrect) byDate[day].correct += 1;
    }
  }

  return {
    total,
    correct,
    accuracy: total ? Math.round((correct / total) * 100) : 0,
    flagged,
    dueFlashcards: state.flashcards.filter((c) => new Date(c.dueAt).getTime() <= Date.now()).length,
    byBank: Object.entries(byBank).map(([id, v]) => ({
      id,
      total: v.total,
      correct: v.correct,
      accuracy: Math.round((v.correct / v.total) * 100),
    })),
    bySystem: Object.entries(bySystem)
      .map(([name, v]) => ({
        name,
        total: v.total,
        correct: v.correct,
        accuracy: Math.round((v.correct / v.total) * 100),
      }))
      .sort((a, b) => a.accuracy - b.accuracy),
    byError,
    trend: Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, v]) => ({
        date,
        total: v.total,
        correct: v.correct,
        accuracy: Math.round((v.correct / v.total) * 100),
      })),
  };
}

export function reviewFlashcard(id: string, rating: 'again' | 'hard' | 'good' | 'easy'): FlashcardRecord | null {
  const state = loadStore();
  const card = state.flashcards.find((c) => c.id === id);
  if (!card) return null;

  const now = Date.now();
  if (rating === 'again') {
    card.reps = 0;
    card.intervalDays = 0;
    card.ease = Math.max(1.3, card.ease - 0.2);
    card.dueAt = new Date(now + 10 * 60 * 1000).toISOString();
  } else if (rating === 'hard') {
    card.reps += 1;
    card.intervalDays = Math.max(1, Math.round((card.intervalDays || 1) * 1.2));
    card.ease = Math.max(1.3, card.ease - 0.15);
    card.dueAt = new Date(now + card.intervalDays * 86400000).toISOString();
  } else if (rating === 'good') {
    card.reps += 1;
    card.intervalDays = card.reps === 1 ? 1 : card.reps === 2 ? 4 : Math.round((card.intervalDays || 1) * card.ease);
    card.dueAt = new Date(now + card.intervalDays * 86400000).toISOString();
  } else {
    card.reps += 1;
    card.intervalDays = Math.max(4, Math.round((card.intervalDays || 1) * card.ease * 1.3));
    card.ease += 0.15;
    card.dueAt = new Date(now + card.intervalDays * 86400000).toISOString();
  }
  saveStore(state);
  return card;
}

export function updateFlashcard(
  id: string,
  patch: Partial<Pick<FlashcardRecord, 'front' | 'back' | 'deck'>>
): FlashcardRecord | null {
  const state = loadStore();
  const card = state.flashcards.find((c) => c.id === id);
  if (!card) return null;
  if (patch.front !== undefined) card.front = String(patch.front).trim();
  if (patch.back !== undefined) card.back = String(patch.back).trim();
  if (patch.deck !== undefined) card.deck = String(patch.deck).trim() || 'MCCQE Part I';
  saveStore(state);
  return card;
}

export function resetFlashcard(id: string): FlashcardRecord | null {
  const state = loadStore();
  const card = state.flashcards.find((c) => c.id === id);
  if (!card) return null;
  card.reps = 0;
  card.intervalDays = 0;
  card.ease = 2.5;
  card.dueAt = new Date().toISOString();
  saveStore(state);
  return card;
}

export function deleteFlashcard(id: string): boolean {
  const state = loadStore();
  const before = state.flashcards.length;
  state.flashcards = state.flashcards.filter((c) => c.id !== id);
  if (state.flashcards.length === before) return false;
  saveStore(state);
  return true;
}

export function deleteFlashcardDeck(deckName: string): number {
  const state = loadStore();
  const before = state.flashcards.length;
  state.flashcards = state.flashcards.filter(
    (c) => c.deck !== deckName && !c.deck.startsWith(`${deckName}::`)
  );
  const removed = before - state.flashcards.length;
  if (removed > 0) saveStore(state);
  return removed;
}

export function bulkAddFlashcards(cards: FlashcardRecord[]): number {
  if (!cards.length) return 0;
  const state = loadStore();
  const existingKeys = new Set(state.flashcards.map((c) => c.key).filter(Boolean));
  const fresh: FlashcardRecord[] = [];
  for (const c of cards) {
    if (c.key && existingKeys.has(c.key)) continue;
    if (c.key) existingKeys.add(c.key);
    fresh.push(c);
  }
  state.flashcards = [...fresh, ...state.flashcards];
  saveStore(state);
  return fresh.length;
}

export function deleteAttemptsBulk(keys: string[]): number {
  if (!keys.length) return 0;
  const state = loadStore();
  let removed = 0;
  for (const k of keys) {
    if (k && state.attempts[k]) {
      delete state.attempts[k];
      removed += 1;
    }
  }
  if (removed > 0) saveStore(state);
  return removed;
}

export function restoreStoreSnapshot(snapshot: Partial<StoreState>): StoreState {
  const next: StoreState = {
    examDate: typeof snapshot.examDate === 'string' && snapshot.examDate ? snapshot.examDate : DEFAULT_STATE.examDate,
    attempts: snapshot.attempts && typeof snapshot.attempts === 'object' ? snapshot.attempts : {},
    flashcards: Array.isArray(snapshot.flashcards) ? snapshot.flashcards : [],
    checklistDone:
      snapshot.checklistDone && typeof snapshot.checklistDone === 'object' ? snapshot.checklistDone : {},
    practiceExams: Array.isArray(snapshot.practiceExams) ? snapshot.practiceExams : [],
  };
  saveStore(next);
  return next;
}
