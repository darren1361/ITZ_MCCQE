import React, { useEffect, useRef, useState } from 'react';
import {
  Flag,
  Bookmark,
  CheckCircle2,
  XCircle,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  Play,
  FlaskConical,
  Calculator,
  Highlighter,
  Clock,
  PauseCircle,
  Send,
  Eraser,
  History,
  Trash2,
  RotateCcw,
  Eye,
  Layers,
  Target,
  ShieldCheck,
  Zap,
  Timer,
  Award,
  Sun,
  Moon,
} from 'lucide-react';
import type {
  AnalyticsSummary,
  BankInfo,
  ErrorCode,
  QuestionItem,
  SavedBlock,
  TaxonomyItem,
} from '../types';
import {
  deleteSavedBlock,
  loadSavedBlocks,
  postWithOfflineQueue,
  upsertSavedBlock,
} from '../utils/offlineSync';
import CalculatorPopup from './CalculatorPopup';
import PostBlockVerdict from './PostBlockVerdict';
import AiExportModal from './AiExportModal';

interface Props {
  banks: BankInfo[];
  analytics: AnalyticsSummary | null;
  initialBankId?: string;
  blockToLaunch?: { block: SavedBlock; review: boolean; nonce: number } | null;
  onAttemptSaved: () => void;
  onBlocksChanged: (blocks: SavedBlock[]) => void;
  onSendToTutor: (q: QuestionItem) => void;
  onCreateCard: (q: QuestionItem, ruleNote: string) => void;
  onOpenLabs: () => void;
  onExamActiveChange: (active: boolean) => void;
}

const ERROR_CODES: Array<{ code: ErrorCode; label: string }> = [
  { code: 'K', label: 'Knowledge gap' },
  { code: 'N', label: 'Next step' },
  { code: 'M', label: 'Misread stem' },
  { code: 'S', label: 'Second-guess' },
  { code: 'T', label: 'Time pressure' },
];

type Mode = 'tutor' | 'timed' | 'official';

function formatClock(sec: number) {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return [h, m, r].map((v) => String(v).padStart(2, '0')).join(':');
}

function calcScore(questions: QuestionItem[], selected: Record<string, string>) {
  let answered = 0;
  let correct = 0;
  for (const q of questions) {
    const pick = selected[q.key];
    if (!pick) continue;
    answered += 1;
    const ans = q.answers.find((a) => a.isCorrect)?.letter;
    if (ans && pick === ans) correct += 1;
  }
  const total = questions.length || 1;
  return { correct, answered, total: questions.length, percent: Math.round((correct / total) * 100) };
}

export default function QBankTab({
  banks,
  analytics,
  initialBankId,
  blockToLaunch,
  onAttemptSaved,
  onBlocksChanged,
  onSendToTutor,
  onCreateCard,
  onOpenLabs,
  onExamActiveChange,
}: Props) {
  const [bankId, setBankId] = useState(initialBankId || banks[0]?.id || 'amboss_mccqe1_2026');
  const [mode, setMode] = useState<Mode>('tutor');
  const [subjects, setSubjects] = useState<TaxonomyItem[]>([]);
  const [systems, setSystems] = useState<TaxonomyItem[]>([]);
  const [subjectId, setSubjectId] = useState<number>(0);
  const [systemId, setSystemId] = useState<number>(0);
  const [limit, setLimit] = useState<number>(20);
  const [activeBlockId, setActiveBlockId] = useState<string>('');
  const [activeCreatedAt, setActiveCreatedAt] = useState<string>('');
  const [activeBankName, setActiveBankName] = useState<string>('');
  const [activeSubjectLabel, setActiveSubjectLabel] = useState<string>('All Subjects');
  const [savedBlocks, setSavedBlocks] = useState<SavedBlock[]>(() => loadSavedBlocks());
  const [questions, setQuestions] = useState<QuestionItem[]>([]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [struck, setStruck] = useState<Record<string, string[]>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [bookmarked, setBookmarked] = useState<Record<string, boolean>>({});
  const [errorCodes, setErrorCodes] = useState<Record<string, ErrorCode>>({});
  const [ruleNotes, setRuleNotes] = useState<Record<string, string>>({});
  const [highlightedHtml, setHighlightedHtml] = useState<Record<string, string>>({});
  const [timeSpentSec, setTimeSpentSec] = useState<Record<string, number>>({});
  const [answerChanges, setAnswerChanges] = useState<Record<string, number>>({});
  const [showVerdict, setShowVerdict] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [hlMode, setHlMode] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [fontSize, setFontSize] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('itz2_mccqe_exam_fontsize')) || 15.5;
    } catch {
      return 15.5;
    }
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('itz2_mccqe_exam_dark') === '1';
    } catch {
      return false;
    }
  });
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [reviewMode, setReviewMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const stemRef = useRef<HTMLDivElement | null>(null);
  const coreBanks = banks.filter((b) => b.group === 'core');
  const mccBanks = banks.filter((b) => b.group === 'mcc_official');
  const totalPool = banks.reduce((acc, b) => acc + (b.questionCount || 0), 0);
  const activeBank = banks.find((b) => b.id === bankId);
  const current = questions[index];
  const isExamOpen = Boolean(current);

  useEffect(() => {
    if (initialBankId) {
      setBankId(initialBankId);
      setSubjectId(0);
      setSystemId(0);
    }
  }, [initialBankId]);

  useEffect(() => {
    if (blockToLaunch?.block) {
      resumeBlock(blockToLaunch.block, blockToLaunch.review);
    }
  }, [blockToLaunch?.nonce]);

  useEffect(() => {
    onBlocksChanged(savedBlocks);
  }, [savedBlocks, onBlocksChanged]);

  useEffect(() => {
    onExamActiveChange(isExamOpen);
    return () => onExamActiveChange(false);
  }, [isExamOpen, onExamActiveChange]);

  useEffect(() => {
    if (!bankId && banks.length) setBankId(banks[0].id);
  }, [banks, bankId]);

  useEffect(() => {
    if (!bankId) return;
    fetch(`/api/qbank/${encodeURIComponent(bankId)}/taxonomy`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) {
          setSubjects([]);
          setSystems([]);
          return;
        }
        setSubjects(d.subjects || []);
        setSystems(d.systems || []);
      })
      .catch(() => {
        setSubjects([]);
        setSystems([]);
      });
  }, [bankId]);

  // Countdown timer for Timed & Official 115-Q Section modes
  useEffect(() => {
    if (!isExamOpen || reviewMode || mode === 'tutor' || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [isExamOpen, reviewMode, mode, secondsLeft]);

  // Per-question pacing tracker (tracks real seconds spent on active item)
  useEffect(() => {
    if (!current || reviewMode || showVerdict) return;
    const qKey = current.key;
    const t = setInterval(() => {
      setTimeSpentSec((prev) => ({ ...prev, [qKey]: (prev[qKey] || 0) + 1 }));
    }, 1000);
    return () => clearInterval(t);
  }, [current?.key, reviewMode, showVerdict]);

  // Auto-persist active block to localStorage on every change so reloads/offline/tab switches never lose progress
  useEffect(() => {
    if (!activeBlockId || !questions.length) return;
    const snapshot: SavedBlock = {
      id: activeBlockId,
      bankId,
      bankName: activeBankName || activeBank?.name || bankId,
      mode,
      subjectLabel: activeSubjectLabel,
      status: reviewMode ? 'completed' : 'in_progress',
      questions,
      index,
      selected,
      revealed,
      struck,
      flagged,
      bookmarked,
      errorCodes,
      ruleNotes,
      highlightedHtml,
      secondsLeft,
      createdAt: activeCreatedAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      score: calcScore(questions, selected),
    };
    setSavedBlocks(upsertSavedBlock(snapshot));
  }, [
    activeBlockId,
    activeBankName,
    activeCreatedAt,
    activeSubjectLabel,
    bankId,
    activeBank?.name,
    mode,
    reviewMode,
    questions,
    index,
    selected,
    revealed,
    struck,
    flagged,
    bookmarked,
    errorCodes,
    ruleNotes,
    highlightedHtml,
  ]);

  function chooseMode(m: Mode) {
    setMode(m);
    if (m === 'official') setLimit(115);
    else if (limit === 115) setLimit(20);
  }

  async function startSession() {
    setLoading(true);
    setError('');
    setReviewMode(false);
    try {
      const effectiveLimit = mode === 'official' ? 115 : Math.min(Math.max(limit || 20, 1), 115);
      const qs = new URLSearchParams({ limit: String(effectiveLimit) });
      if (subjectId) qs.set('subjectId', String(subjectId));
      if (systemId) qs.set('systemId', String(systemId));
      const res = await fetch(`/api/qbank/${encodeURIComponent(bankId)}/questions?${qs.toString()}`);
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || 'Failed to load questions');
      const loaded: QuestionItem[] = data.questions || [];
      if (!loaded.length) throw new Error('No questions found for this filter.');
      const subjName = subjectId ? subjects.find((s) => s.id === subjectId)?.name || 'Filtered' : 'All Subjects';
      const nowIso = new Date().toISOString();
      setActiveBlockId(`blk_${Date.now()}`);
      setActiveCreatedAt(nowIso);
      setActiveBankName(activeBank?.name || bankId);
      setActiveSubjectLabel(subjName);
      setQuestions(loaded);
      setIndex(0);
      setSelected({});
      setRevealed({});
      setStruck({});
      setFlagged({});
      setBookmarked({});
      setErrorCodes({});
      setRuleNotes({});
      setHighlightedHtml({});
      setTimeSpentSec({});
      setAnswerChanges({});
      setShowVerdict(false);
      setSecondsLeft(mode === 'official' ? 160 * 60 : Math.round(loaded.length * 83.5));
    } catch (e: any) {
      setError(e?.message || 'Could not load questions.');
      setQuestions([]);
    } finally {
      setLoading(false);
    }
  }

  function resumeBlock(blk: SavedBlock, forceReview = false) {
    setError('');
    setActiveBlockId(blk.id);
    setActiveCreatedAt(blk.createdAt);
    setActiveBankName(blk.bankName);
    setActiveSubjectLabel(blk.subjectLabel);
    setBankId(blk.bankId);
    setMode(blk.mode);
    setQuestions(blk.questions || []);
    setIndex(forceReview ? 0 : Math.min(blk.index || 0, Math.max((blk.questions?.length || 1) - 1, 0)));
    setSelected(blk.selected || {});
    setRevealed(blk.revealed || {});
    setStruck(blk.struck || {});
    setFlagged(blk.flagged || {});
    setBookmarked(blk.bookmarked || {});
    setErrorCodes(blk.errorCodes || {});
    setRuleNotes(blk.ruleNotes || {});
    setHighlightedHtml(blk.highlightedHtml || {});
    setTimeSpentSec(blk.timeSpentSec || {});
    setAnswerChanges(blk.answerChanges || {});
    setShowVerdict(false);
    setSecondsLeft(blk.secondsLeft || 0);
    setReviewMode(forceReview || blk.status === 'completed');
  }

  function suspendBlock() {
    if (activeBlockId && questions.length) {
      const snapshot: SavedBlock = {
        id: activeBlockId,
        bankId,
        bankName: activeBankName || activeBank?.name || bankId,
        mode,
        subjectLabel: activeSubjectLabel,
        status: reviewMode ? 'completed' : 'in_progress',
        questions,
        index,
        selected,
        revealed,
        struck,
        flagged,
        bookmarked,
        errorCodes,
        ruleNotes,
        highlightedHtml,
        timeSpentSec,
        answerChanges,
        secondsLeft,
        createdAt: activeCreatedAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        score: calcScore(questions, selected),
      };
      setSavedBlocks(upsertSavedBlock(snapshot));
    }
    setQuestions([]);
    setActiveBlockId('');
    setReviewMode(false);
    setShowVerdict(false);
    setHlMode(false);
    setCalcOpen(false);
  }

  function submitAndReview() {
    setReviewMode(true);
    const rev: Record<string, boolean> = {};
    for (const q of questions) rev[q.key] = true;
    setRevealed((p) => ({ ...p, ...rev }));
    setShowVerdict(true);
  }

  const isRevealed = current
    ? reviewMode || Boolean(revealed[current.key]) || (mode === 'tutor' && Boolean(selected[current.key]))
    : false;

  async function saveCurrentAttempt(
    q: QuestionItem,
    letter: string,
    nextError?: ErrorCode,
    nextNote?: string,
    nextFlag?: boolean,
    nextBm?: boolean
  ) {
    const correctAns = q.answers.find((a) => a.isCorrect)?.letter || '';
    await postWithOfflineQueue('/api/attempts', {
      qbankId: q.qbankId,
      qid: q.qid,
      subject: q.subject,
      system: q.system,
      selectedLetter: letter,
      correctLetter: correctAns,
      isCorrect: letter === correctAns,
      flagged: nextFlag ?? Boolean(flagged[q.key]),
      bookmarked: nextBm ?? Boolean(bookmarked[q.key]),
      errorCode: nextError ?? (errorCodes[q.key] || ''),
      ruleNote: nextNote ?? (ruleNotes[q.key] || ''),
      timeSec: timeSpentSec[q.key] || 0,
    });
    onAttemptSaved();
  }

  function pickAnswer(q: QuestionItem, letter: string) {
    if (reviewMode) return;
    if (selected[q.key] && selected[q.key] !== letter) {
      setAnswerChanges((prev) => ({ ...prev, [q.key]: (prev[q.key] || 0) + 1 }));
    }
    setSelected((prev) => ({ ...prev, [q.key]: letter }));
    if (mode === 'tutor') {
      setRevealed((prev) => ({ ...prev, [q.key]: true }));
    }
    saveCurrentAttempt(q, letter).catch(() => {});
  }

  function toggleStrike(q: QuestionItem, letter: string) {
    setStruck((prev) => {
      const list = prev[q.key] || [];
      return {
        ...prev,
        [q.key]: list.includes(letter) ? list.filter((x) => x !== letter) : [...list, letter],
      };
    });
  }

  function handleStemMouseUp() {
    if (!hlMode || !current || !stemRef.current) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!stemRef.current.contains(range.commonAncestorContainer)) return;
    try {
      const mark = document.createElement('mark');
      mark.className = 'mcc-hl';
      range.surroundContents(mark);
      setHighlightedHtml((p) => ({ ...p, [current.key]: stemRef.current?.innerHTML || '' }));
    } catch {
      // Selection spanned across complex elements; ignore gracefully
    } finally {
      sel.removeAllRanges();
    }
  }

  // Exam keyboard shortcuts: A-E / 1-5 select choice, ←/→ navigate, F flag, H highlight, L labs, C calc
  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const k = e.key.toLowerCase();
      if (k === 'arrowleft') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (k === 'arrowright') {
        e.preventDefault();
        setIndex((i) => Math.min(questions.length - 1, i + 1));
      } else if (k === 'f') {
        e.preventDefault();
        setFlagged((p) => ({ ...p, [current.key]: !p[current.key] }));
      } else if (k === 'h') {
        e.preventDefault();
        setHlMode((v) => !v);
      } else if (k === 'l') {
        e.preventDefault();
        onOpenLabs();
      } else if (k === 'c') {
        e.preventDefault();
        setCalcOpen((v) => !v);
      } else if (!reviewMode) {
        const letters = ['A', 'B', 'C', 'D', 'E'];
        const idxFromNum = ['1', '2', '3', '4', '5'].indexOf(k);
        const letter = idxFromNum >= 0 ? letters[idxFromNum] : letters.find((l) => l.toLowerCase() === k);
        if (letter && current.answers.some((a) => a.letter === letter)) {
          e.preventDefault();
          pickAnswer(current, letter);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, questions.length, reviewMode]);

  // ==================== VIEW 1: UWORLD CREATE TEST DASHBOARD ====================
  if (!current) {
    const inProgress = savedBlocks.filter((b) => b.status === 'in_progress');
    const completed = savedBlocks.filter((b) => b.status === 'completed');
    const presets = [5, 10, 20, 40, 115];

    return (
      <div className="space-y-4 itz-animate-in">
        {/* Compact Ocean-Blue Block Builder (Zero Clutter) */}
        <div className="bg-white rounded-3xl p-6 shadow-[0_10px_34px_-18px_rgba(18,78,120,0.22)] border border-sky-200/70 space-y-5 relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#4A154B] via-sky-500 to-cyan-400" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-sky-50/90 border border-sky-100">
              {[
                { id: 'tutor' as Mode, label: 'Tutor' },
                { id: 'timed' as Mode, label: 'Timed' },
                { id: 'official' as Mode, label: 'Official 115-Q' },
              ].map((m) => (
                <button
                  key={m.id}
                  onClick={() => chooseMode(m.id)}
                  className={`px-4 py-1.5 rounded-xl text-xs font-bold transition ${
                    mode === m.id
                      ? 'bg-[#4A154B] text-white shadow-sm'
                      : 'text-sky-800/75 hover:text-[#3a0f3b]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {activeBank && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-50 border border-sky-200/70 text-xs font-mono font-bold text-[#4A154B] tabular-nums">
                {activeBank.questionCount.toLocaleString()} Qs
              </span>
            )}
          </div>

          {/* Clean 3-Column Selector: Bank Dropdown + Subject + System */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#4A154B] mb-1.5">
                Question Bank
              </label>
              <select
                value={bankId}
                onChange={(e) => {
                  setBankId(e.target.value);
                  setSubjectId(0);
                  setSystemId(0);
                }}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-sky-50/50 border border-sky-200/80 text-sm font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B] focus:ring-2 focus:ring-sky-500/15 transition"
              >
                <optgroup label={`Core 2026 Banks (${coreBanks.length})`}>
                  {coreBanks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.questionCount.toLocaleString()})
                    </option>
                  ))}
                </optgroup>
                {mccBanks.length > 0 && (
                  <optgroup label={`Official MCC Exams (${mccBanks.length})`}>
                    {mccBanks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.questionCount.toLocaleString()})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>

            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#4A154B] mb-1.5">
                Subject (MCC Blueprint)
              </label>
              <select
                value={subjectId}
                onChange={(e) => setSubjectId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-sky-50/50 border border-sky-200/80 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B] focus:ring-2 focus:ring-sky-500/15 transition"
              >
                <option value={0}>All Subjects</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.count})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#4A154B] mb-1.5">
                System / Category
              </label>
              <select
                value={systemId}
                onChange={(e) => setSystemId(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-2xl bg-sky-50/50 border border-sky-200/80 text-sm font-medium text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B] focus:ring-2 focus:ring-sky-500/15 transition"
              >
                <option value={0}>All Systems</option>
                {systems.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
              {error}
            </div>
          )}

          {/* Footer Controls + Quick Block Size Presets */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-1">Block Size</span>
              {presets.map((p) => {
                const active = (mode === 'official' ? 115 : limit) === p;
                return (
                  <button
                    key={p}
                    disabled={mode === 'official' && p !== 115}
                    onClick={() => {
                      if (p === 115) chooseMode('official');
                      else {
                        if (mode === 'official') setMode('tutor');
                        setLimit(p);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold border transition tabular-nums disabled:opacity-35 ${
                      active
                        ? 'bg-[#4A154B] border-[#4A154B] text-white'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {p}
                  </button>
                );
              })}
              <input
                type="number"
                min={1}
                max={115}
                value={mode === 'official' ? 115 : limit}
                disabled={mode === 'official'}
                onChange={(e) => setLimit(Number(e.target.value) || 20)}
                className="w-16 px-2 py-1 rounded-lg bg-[#f6f4f8] border border-slate-200 text-xs font-mono font-bold text-slate-900 text-center disabled:opacity-50"
              />
            </div>

            <button
              onClick={startSession}
              disabled={loading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#4A154B] to-[#3a0f3b] hover:from-[#3a0f3b] hover:to-[#4A154B] disabled:opacity-50 text-white font-display font-bold text-sm shadow-md shadow-[#4A154B]/20 transition"
            >
              <Play className="w-4 h-4 fill-current" />
              {loading ? 'Loading Block...' : 'Generate & Launch Block'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== POST-BLOCK VERDICT VIEW ====================
  if (showVerdict) {
    return (
      <div className="flex-1 bg-[#f6f4f8] min-h-screen overflow-y-auto">
        <PostBlockVerdict
          bankName={activeBankName || current.qbankId}
          subjectLabel={activeSubjectLabel}
          questions={questions}
          selected={selected}
          flagged={flagged}
          errorCodes={errorCodes}
          timeSpentSec={timeSpentSec}
          answerChanges={answerChanges}
          onJumpToQuestion={(idx) => {
            setIndex(idx);
            setShowVerdict(false);
          }}
          onReviewAll={() => {
            setIndex(0);
            setShowVerdict(false);
          }}
          onReviewMisses={() => {
            const firstMiss = questions.findIndex((q) => {
              const pick = selected[q.key];
              const ans = q.answers.find((a) => a.isCorrect)?.letter;
              return pick && ans && pick !== ans;
            });
            setIndex(firstMiss >= 0 ? firstMiss : 0);
            setShowVerdict(false);
          }}
          onExportAi={() => setExportOpen(true)}
          onBackToDashboard={suspendBlock}
        />
        <AiExportModal
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          title={`${activeBankName || current.qbankId} — ${activeSubjectLabel}`}
          questions={questions}
          selected={selected}
          ruleNotes={ruleNotes}
          banks={banks}
        />
      </div>
    );
  }

  // ==================== VIEW 2 & 3: OFFICIAL MCCQE EXAM PORTAL & SPLIT REVIEW ====================
  const stemMarkup = highlightedHtml[current.key] ?? current.questionHtml;
  const correctAns = current.answers.find((a) => a.isCorrect);
  const pickedLetter = selected[current.key];
  const answeredCorrectly = pickedLetter && correctAns && pickedLetter === correctAns.letter;
  const hasAnyPeerPct = current.answers.some((a) => (a.correctPercentage || 0) > 0);

  return (
    <div className={`flex-1 flex flex-col min-h-screen transition-colors ${darkMode ? 'exam-dark bg-[#0d1522] text-slate-100' : 'bg-white text-slate-900'}`}>
      {/* MCC Blue Top Toolbar */}
      <header className={`sticky top-0 z-30 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm ${darkMode ? 'bg-[#09121e] border-b border-slate-800' : 'bg-[#154c79]'}`}>
        <div className="flex items-center gap-3 text-xs">
          <span className="font-bold text-sm">
            Item {index + 1} of {questions.length}
          </span>
          <span className="hidden sm:inline text-sky-100/85">
            {mode === 'official' ? 'Section 1 of 2 • Official MCCQE' : activeBankName || current.qbankId}
          </span>
          <span className="hidden lg:inline font-mono text-[11px] bg-white/10 px-2 py-0.5 rounded">
            {current.key}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => {
              const next = !flagged[current.key];
              setFlagged((p) => ({ ...p, [current.key]: next }));
              if (pickedLetter) saveCurrentAttempt(current, pickedLetter, undefined, undefined, next);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11.5px] font-semibold transition ${
              flagged[current.key]
                ? 'bg-amber-400 border-amber-300 text-amber-950'
                : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
            }`}
          >
            <Flag className="w-3.5 h-3.5" />
            {flagged[current.key] ? 'Flagged' : 'Flag'}
          </button>

          <button
            onClick={() => {
              const next = !bookmarked[current.key];
              setBookmarked((p) => ({ ...p, [current.key]: next }));
              if (pickedLetter) saveCurrentAttempt(current, pickedLetter, undefined, undefined, undefined, next);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11.5px] font-semibold transition ${
              bookmarked[current.key]
                ? 'bg-sky-300 border-sky-200 text-sky-950'
                : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" />
            Save
          </button>

          <button
            onClick={() => setHlMode((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11.5px] font-semibold transition ${
              hlMode
                ? 'bg-yellow-300 border-yellow-200 text-yellow-950'
                : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
            }`}
            title="Select text in the question stem to highlight"
          >
            <Highlighter className="w-3.5 h-3.5" />
            Highlight
          </button>

          {highlightedHtml[current.key] && (
            <button
              onClick={() =>
                setHighlightedHtml((p) => {
                  const copy = { ...p };
                  delete copy[current.key];
                  return copy;
                })
              }
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border bg-white/10 border-white/25 text-white hover:bg-white/20 text-[11.5px]"
              title="Clear highlights on this item"
            >
              <Eraser className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={onOpenLabs}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border bg-white/10 border-white/25 text-white hover:bg-white/20 text-[11.5px] font-semibold"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Labs (SI)
          </button>

          <button
            onClick={() => setCalcOpen((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11.5px] font-semibold transition ${
              calcOpen
                ? 'bg-teal-300 border-teal-200 text-teal-950'
                : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
            }`}
          >
            <Calculator className="w-3.5 h-3.5" />
            Calc
          </button>

          <button
            onClick={() => onSendToTutor(current)}
            className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border bg-teal-500/25 border-teal-300/60 text-teal-50 hover:bg-teal-500/40 text-[11.5px] font-semibold"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Dr. ITZ
          </button>

          <button
            onClick={() => {
              const next = Math.max(13.5, fontSize - 1.5);
              setFontSize(next);
              try { localStorage.setItem('itz2_mccqe_exam_fontsize', String(next)); } catch {}
            }}
            className="px-2 py-1.5 rounded-md border bg-white/10 border-white/25 text-white hover:bg-white/20 text-[11px] font-bold"
            title="Decrease font size"
          >
            A-
          </button>
          <button
            onClick={() => {
              const next = Math.min(22, fontSize + 1.5);
              setFontSize(next);
              try { localStorage.setItem('itz2_mccqe_exam_fontsize', String(next)); } catch {}
            }}
            className="px-2 py-1.5 rounded-md border bg-white/10 border-white/25 text-white hover:bg-white/20 text-[11px] font-bold"
            title="Increase font size"
          >
            A+
          </button>

          <button
            onClick={() => {
              const next = !darkMode;
              setDarkMode(next);
              try { localStorage.setItem('itz2_mccqe_exam_dark', next ? '1' : '0'); } catch {}
            }}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-[11.5px] font-semibold transition ${
              darkMode
                ? 'bg-amber-300 border-amber-200 text-amber-950'
                : 'bg-white/10 border-white/25 text-white hover:bg-white/20'
            }`}
            title={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          {mode !== 'tutor' && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#3a0f3b] border border-white/20 font-mono text-xs font-bold">
              <Clock className="w-3.5 h-3.5 text-sky-200" />
              {formatClock(secondsLeft)}
            </span>
          )}
        </div>
      </header>

      {/* Subtle Hairline Progress Bar */}
      <div className="h-1 w-full bg-slate-200/80">
        <div
          className="h-full bg-gradient-to-r from-teal-400 via-sky-400 to-[#4A154B] transition-all duration-300"
          style={{ width: `${Math.round((Object.keys(selected).length / Math.max(questions.length, 1)) * 100)}%` }}
        />
      </div>

      {/* Main Body: Navigator Rail + Question / Split Review */}
      <div className="flex-1 flex min-h-0">
        {/* Left Vertical Question-Number Navigator Rail */}
        <aside className={`w-12 sm:w-14 shrink-0 border-r py-2 px-1 flex flex-col items-center gap-1 overflow-y-auto max-h-[calc(100vh-108px)] ${darkMode ? 'bg-[#0a1320] border-slate-800' : 'bg-[#eef2f6] border-slate-300'}`}>
          {questions.map((q, idx) => {
            const isCur = idx === index;
            const isAns = Boolean(selected[q.key]);
            const isFlg = Boolean(flagged[q.key]);
            let cls = darkMode
              ? 'bg-[#131f33] border-slate-700 text-slate-300 hover:bg-slate-800'
              : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100';
            if (isCur) cls = 'bg-[#154c79] border-sky-400 text-white';
            else if (isAns) cls = darkMode ? 'bg-sky-900/60 border-sky-600 text-sky-200' : 'bg-sky-100 border-sky-400 text-sky-900';
            return (
              <button
                key={q.key}
                onClick={() => setIndex(idx)}
                className={`relative w-9 h-7 rounded border text-[11px] font-bold transition ${cls}`}
                title={`Question ${idx + 1}${isFlg ? ' (Flagged)' : ''}`}
              >
                {idx + 1}
                {isFlg && (
                  <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-amber-500" />
                )}
              </button>
            );
          })}
        </aside>

        {/* Content Area: Split View when Revealed, Left-Aligned Exam Canvas when Unrevealed */}
        <div
          className={`flex-1 overflow-y-auto max-h-[calc(100vh-108px)] ${
            isRevealed ? 'grid grid-cols-1 lg:grid-cols-2' : ''
          }`}
        >
          {/* Question Stem & Choices — LEFT-ALIGNED, NO SPOILER TAGS */}
          <div
            className={
              isRevealed
                ? `p-6 lg:border-r ${darkMode ? 'bg-[#0d1522] lg:border-slate-800' : 'bg-white lg:border-slate-200'}`
                : 'px-6 py-5 sm:px-8 w-full max-w-[1140px]'
            }
          >
            {hlMode && (
              <div className="mb-3">
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-yellow-100 text-yellow-900">
                  Highlight mode ON — drag across text to highlight
                </span>
              </div>
            )}

            {isRevealed && pickedLetter && (
              <div
                className={`mb-4 px-3.5 py-2.5 rounded-lg border text-xs font-bold flex items-center justify-between ${
                  answeredCorrectly
                    ? darkMode ? 'bg-emerald-950/60 border-emerald-700 text-emerald-200' : 'bg-emerald-50 border-emerald-300 text-emerald-900'
                    : darkMode ? 'bg-rose-950/60 border-rose-700 text-rose-200' : 'bg-rose-50 border-rose-300 text-rose-900'
                }`}
              >
                <span>
                  {answeredCorrectly
                    ? `✓ Correct — Your Answer: ${pickedLetter}`
                    : `✕ Incorrect — Your Answer: ${pickedLetter} • Correct: ${correctAns?.letter || '—'}`}
                </span>
              </div>
            )}

            <div
              ref={stemRef}
              onMouseUp={handleStemMouseUp}
              style={{ fontSize: `${fontSize}px`, lineHeight: 1.7 }}
              className={`qbank-prose mb-6 ${hlMode ? 'cursor-text select-text' : ''}`}
              dangerouslySetInnerHTML={{ __html: stemMarkup }}
            />

            <div className="space-y-2.5">
              {current.answers.map((ans) => {
                const picked = pickedLetter === ans.letter;
                const isStruck = (struck[current.key] || []).includes(ans.letter);
                const pct = Math.max(0, Math.min(100, Number(ans.correctPercentage) || 0));

                let style = darkMode
                  ? 'bg-[#131f33] border-slate-700 hover:bg-[#1a2942] text-slate-100'
                  : 'bg-white border-slate-300 hover:bg-slate-50';
                if (isRevealed && ans.isCorrect) style = darkMode ? 'bg-emerald-950/50 border-emerald-500' : 'bg-emerald-50 border-emerald-500';
                else if (isRevealed && picked && !ans.isCorrect) style = darkMode ? 'bg-rose-950/50 border-rose-500' : 'bg-rose-50 border-rose-500';
                else if (picked) style = darkMode ? 'bg-sky-950/60 border-sky-400 shadow-[inset_3px_0_0_#38bdf8]' : 'bg-sky-50 border-[#154c79] shadow-[inset_3px_0_0_#154c79]';

                return (
                  <div
                    key={ans.id}
                    onClick={() => pickAnswer(current, ans.letter)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      toggleStrike(current, ans.letter);
                    }}
                    className={`rounded-lg border p-3 cursor-pointer transition ${style}`}
                    title="Click to select • Right-click or click S to strike out"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-1 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                          picked ? (darkMode ? 'border-sky-400' : 'border-[#154c79]') : 'border-slate-400'
                        }`}
                      >
                        {picked && <span className={`w-2 h-2 rounded-full ${darkMode ? 'bg-sky-400' : 'bg-[#154c79]'}`} />}
                      </span>
                      <span className={`font-bold shrink-0 ${darkMode ? 'text-slate-100' : 'text-slate-900'}`} style={{ fontSize: `${Math.max(13, fontSize - 0.5)}px` }}>
                        {ans.letter}.
                      </span>
                      <div
                        style={{ fontSize: `${Math.max(13, fontSize - 0.5)}px` }}
                        className={`flex-1 qbank-prose ${
                          isStruck ? 'line-through text-slate-400 opacity-60' : ''
                        }`}
                        dangerouslySetInnerHTML={{ __html: ans.text }}
                      />
                      <div className="flex items-center gap-1.5 shrink-0">
                        {isRevealed && hasAnyPeerPct && (
                          <span className={`text-[11px] font-bold font-mono ${darkMode ? 'text-slate-300' : 'text-slate-600'}`}>{pct}%</span>
                        )}
                        {isRevealed && ans.isCorrect && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                        {isRevealed && picked && !ans.isCorrect && <XCircle className="w-4 h-4 text-rose-500" />}
                        {!isRevealed && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleStrike(current, ans.letter);
                            }}
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                              isStruck
                                ? 'bg-slate-800 border-slate-600 text-white'
                                : darkMode
                                ? 'bg-slate-800/80 border-slate-600 text-slate-300 hover:bg-slate-700'
                                : 'bg-slate-50 border-slate-300 text-slate-600 hover:bg-slate-200'
                            }`}
                            title="Strike out choice"
                          >
                            S
                          </button>
                        )}
                      </div>
                    </div>

                    {isRevealed && hasAnyPeerPct && (
                      <div className={`mt-2 h-1.5 rounded-full overflow-hidden ${darkMode ? 'bg-slate-700' : 'bg-slate-200/90'}`}>
                        <div
                          className={`h-full rounded-full transition-all duration-500 ease-out ${
                            ans.isCorrect ? 'bg-emerald-500' : picked ? 'bg-rose-400' : 'bg-slate-400'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {mode !== 'tutor' && !isRevealed && (
              <button
                onClick={() => setRevealed((p) => ({ ...p, [current.key]: true }))}
                className={`mt-5 px-4 py-2 rounded-xl border text-xs font-bold transition ${
                  darkMode
                    ? 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                }`}
              >
                Reveal Explanation
              </button>
            )}

            {/* Subtle Keyboard Hint Bar */}
            <div className={`mt-6 pt-4 border-t hidden sm:flex flex-wrap items-center gap-3 text-[11px] ${darkMode ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-400'}`}>
              <span className="inline-flex items-center gap-1"><span className="itz-kbd">A–E</span> Select</span>
              <span className="inline-flex items-center gap-1"><span className="itz-kbd">←</span><span className="itz-kbd">→</span> Nav</span>
              <span className="inline-flex items-center gap-1"><span className="itz-kbd">F</span> Flag</span>
              <span className="inline-flex items-center gap-1"><span className="itz-kbd">H</span> Highlight</span>
              <span className="inline-flex items-center gap-1"><span className="itz-kbd">L</span> Labs</span>
              <span className="inline-flex items-center gap-1"><span className="itz-kbd">C</span> Calc</span>
              <span className="inline-flex items-center gap-1">Right-click to strike</span>
            </div>
          </div>

          {/* Split-Pane Review / Explanation & Tagging — Tags revealed ONLY here */}
          {isRevealed && (
            <div className={`p-6 space-y-5 ${darkMode ? 'bg-[#0a1320]' : 'bg-slate-50'}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`text-[10.5px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${darkMode ? 'bg-slate-800 text-slate-300' : 'bg-slate-200/80 text-slate-700'}`}>
                  {current.subject}
                </span>
                {current.system && current.system !== 'All Systems' && (
                  <span className={`text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full ${darkMode ? 'bg-sky-900/60 text-sky-200' : 'bg-sky-100 text-[#4A154B]'}`}>
                    {current.system}
                  </span>
                )}
              </div>

              <div className={`border border-l-4 rounded-lg p-4 ${darkMode ? 'bg-[#131f33] border-slate-700 border-l-teal-400' : 'bg-sky-50 border-sky-200 border-l-[#154c79]'}`}>
                <div className={`text-[11px] font-extrabold uppercase tracking-wider mb-1 ${darkMode ? 'text-teal-300' : 'text-[#154c79]'}`}>
                  Explanation &amp; MCCQE Objective
                </div>
                <div
                  style={{ fontSize: `${Math.max(13, fontSize - 1)}px` }}
                  className="qbank-prose leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: current.explanationHtml }}
                />
              </div>

              <div className={`border rounded-xl p-4 space-y-3 ${darkMode ? 'bg-[#131f33] border-slate-700' : 'bg-white border-slate-200'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    Tag Error &amp; Save Rule Note
                  </span>
                  <button
                    onClick={() => onCreateCard(current, ruleNotes[current.key] || '')}
                    className="text-[11.5px] font-bold px-3 py-1 rounded-full bg-teal-700 hover:bg-teal-800 text-white"
                  >
                    + Save Flashcard
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {ERROR_CODES.map((ec) => (
                    <button
                      key={ec.code}
                      onClick={() => {
                        setErrorCodes((p) => ({ ...p, [current.key]: ec.code }));
                        if (pickedLetter) saveCurrentAttempt(current, pickedLetter, ec.code);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11.5px] font-semibold border transition ${
                        errorCodes[current.key] === ec.code
                          ? 'bg-amber-100 border-amber-400 text-amber-900'
                          : 'bg-slate-50 border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {ec.code} · {ec.label}
                    </button>
                  ))}
                </div>
                <textarea
                  value={ruleNotes[current.key] || ''}
                  onChange={(e) => setRuleNotes((p) => ({ ...p, [current.key]: e.target.value }))}
                  onBlur={() => {
                    if (pickedLetter) {
                      saveCurrentAttempt(current, pickedLetter, undefined, ruleNotes[current.key] || '');
                    }
                  }}
                  rows={2}
                  placeholder="Write your 1-line Canadian guideline takeaway..."
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-[#154c79]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom MCC Blue Exam Dock */}
      <footer className="sticky bottom-0 z-30 bg-[#154c79] text-white px-4 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-white/15 border border-white/25 text-xs font-semibold disabled:opacity-40 hover:bg-white/25"
          >
            <ChevronLeft className="w-4 h-4" /> Previous
          </button>
          <button
            disabled={index >= questions.length - 1}
            onClick={() => setIndex((i) => Math.min(questions.length - 1, i + 1))}
            className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-md bg-white/15 border border-white/25 text-xs font-semibold disabled:opacity-40 hover:bg-white/25"
          >
            Next <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          {reviewMode && (
            <button
              onClick={() => setShowVerdict(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-400 hover:bg-teal-300 text-teal-950 text-xs font-extrabold"
            >
              <Award className="w-3.5 h-3.5" />
              Verdict
            </button>
          )}
          <button
            onClick={suspendBlock}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/15 border border-white/25 text-xs font-semibold hover:bg-white/25"
          >
            <PauseCircle className="w-3.5 h-3.5" />
            {reviewMode ? 'Back to Dashboard' : 'Suspend & Save'}
          </button>
          {!reviewMode && (
            <button
              onClick={submitAndReview}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-teal-400 hover:bg-teal-300 text-teal-950 text-xs font-extrabold"
            >
              <Send className="w-3.5 h-3.5" />
              Submit &amp; Verdict
            </button>
          )}
        </div>
      </footer>

      <CalculatorPopup open={calcOpen} onClose={() => setCalcOpen(false)} />
      <AiExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title={`${activeBankName || current.qbankId} — ${activeSubjectLabel}`}
        questions={questions}
        selected={selected}
        ruleNotes={ruleNotes}
        banks={banks}
      />
    </div>
  );
}
