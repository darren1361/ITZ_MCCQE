import React, { useMemo } from 'react';
import {
  Award,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Download,
  Eye,
  ArrowLeft,
  Target,
  TrendingUp,
  Flag,
} from 'lucide-react';
import type { ErrorCode, QuestionItem } from '../types';

interface Props {
  bankName: string;
  subjectLabel: string;
  questions: QuestionItem[];
  selected: Record<string, string>;
  flagged: Record<string, boolean>;
  errorCodes: Record<string, ErrorCode>;
  timeSpentSec: Record<string, number>;
  answerChanges: Record<string, number>;
  onJumpToQuestion: (idx: number) => void;
  onReviewAll: () => void;
  onReviewMisses: () => void;
  onExportAi: () => void;
  onBackToDashboard: () => void;
}

const TARGET_SEC_PER_Q = 83.5; // 160 min / 115 MCQs

export default function PostBlockVerdict({
  bankName,
  subjectLabel,
  questions,
  selected,
  flagged,
  errorCodes,
  timeSpentSec,
  answerChanges,
  onJumpToQuestion,
  onReviewAll,
  onReviewMisses,
  onExportAi,
  onBackToDashboard,
}: Props) {
  const stats = useMemo(() => {
    let correct = 0;
    let wrong = 0;
    let skipped = 0;
    let totalSec = 0;
    let slowestIdx = 0;
    let slowestSec = -1;
    let flagCount = 0;
    let changedCount = 0;
    let changedToWrong = 0;
    const bySys = new Map<string, { name: string; total: number; correct: number }>();

    questions.forEach((q, idx) => {
      const pick = selected[q.key];
      const ans = q.answers.find((a) => a.isCorrect)?.letter;
      const isRight = Boolean(pick && ans && pick === ans);
      const t = timeSpentSec[q.key] || 0;
      totalSec += t;
      if (t > slowestSec) {
        slowestSec = t;
        slowestIdx = idx;
      }
      if (flagged[q.key]) flagCount += 1;
      const ch = answerChanges[q.key] || 0;
      if (ch > 0) {
        changedCount += 1;
        if (pick && !isRight) changedToWrong += 1;
      }
      if (!pick) skipped += 1;
      else if (isRight) correct += 1;
      else wrong += 1;

      const sysName = q.system || q.subject || 'General';
      const cur = bySys.get(sysName) || { name: sysName, total: 0, correct: 0 };
      cur.total += 1;
      if (isRight) cur.correct += 1;
      bySys.set(sysName, cur);
    });

    const total = questions.length || 1;
    const pct = Math.round((correct / total) * 100);
    const avgSec = totalSec > 0 ? Math.round(totalSec / total) : 0;
    const systems = Array.from(bySys.values())
      .map((s) => ({ ...s, pct: Math.round((s.correct / s.total) * 100) }))
      .sort((a, b) => a.pct - b.pct);

    const maxSec = Math.max(
      TARGET_SEC_PER_Q,
      ...questions.map((q) => timeSpentSec[q.key] || 0),
      1
    );

    let verdict = {
      title: 'Exam-Ready Pace',
      desc: 'Strong accuracy paired with disciplined MCCQE timing.',
      cls: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    };
    if (pct < 55) {
      verdict = {
        title: 'Targeted Review Needed',
        desc: 'Prioritize misses in your weakest system below and tag root causes.',
        cls: 'bg-rose-50 border-rose-200 text-rose-800',
      };
    } else if (avgSec > TARGET_SEC_PER_Q + 15) {
      verdict = {
        title: 'Solid Accuracy · Time Drift',
        desc: `Average ${avgSec}s/Q exceeded the 84s MCCQE target. Trim second-guessing.`,
        cls: 'bg-amber-50 border-amber-200 text-amber-800',
      };
    } else if (pct < 70) {
      verdict = {
        title: 'Building Momentum',
        desc: 'Close to the passing pace — turn 2–3 misses into rules before next block.',
        cls: 'bg-sky-50 border-sky-200 text-[#4A154B]',
      };
    }

    return {
      correct,
      wrong,
      skipped,
      pct,
      totalSec,
      avgSec,
      slowestIdx,
      slowestSec: Math.max(0, slowestSec),
      flagCount,
      changedCount,
      changedToWrong,
      systems,
      maxSec,
      verdict,
    };
  }, [questions, selected, flagged, timeSpentSec, answerChanges]);

  const r = 34;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - stats.pct / 100);

  return (
    <div className="space-y-4 itz-animate-in">
      {/* Compact Airy Emerald-Matched Verdict Card */}
      <div className="rounded-3xl bg-white border border-emerald-200/70 shadow-[0_8px_28px_-16px_rgba(5,150,105,0.18)] p-4 sm:p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="relative w-20 h-20 shrink-0">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 88 88">
                <circle cx="44" cy="44" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
                <circle
                  cx="44"
                  cy="44"
                  r={r}
                  fill="none"
                  stroke={stats.pct >= 70 ? '#10b981' : stats.pct >= 55 ? '#f59e0b' : '#f43f5e'}
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={offset}
                  className="transition-all duration-700 ease-out"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="font-display text-lg font-extrabold text-slate-900 tabular-nums">{stats.pct}%</span>
                <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                  {stats.correct}/{questions.length}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                <Award className="w-3 h-3" />
                Post-Block Verdict
              </div>
              <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                {stats.verdict.title}
              </h2>
              <p className="text-xs text-slate-500 max-w-md">{stats.verdict.desc}</p>
              <div className="text-[10.5px] font-mono text-slate-400">
                {bankName} · {subjectLabel}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {stats.wrong > 0 && (
              <button
                onClick={onReviewMisses}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-display text-xs font-bold transition shadow-xs"
              >
                <XCircle className="w-3.5 h-3.5" />
                Misses ({stats.wrong})
              </button>
            )}
            <button
              onClick={onReviewAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-xs font-bold transition"
            >
              <Eye className="w-3.5 h-3.5" />
              Review All
            </button>
            <button
              onClick={onExportAi}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export
            </button>
          </div>
        </div>
      </div>

      {/* Key Pacing & Pattern KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="itz-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
            <span>Avg Pace</span>
            <Clock className="w-3.5 h-3.5 text-[#4A154B]" />
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {stats.avgSec > 0 ? `${stats.avgSec}s` : '—'}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Target: 84s/Q (160m/115)</div>
        </div>

        <div className="itz-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
            <span>Correct / Miss</span>
            <Target className="w-3.5 h-3.5 text-teal-600" />
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            <span className="text-emerald-600">{stats.correct}</span>
            <span className="text-slate-300 mx-1">/</span>
            <span className="text-rose-600">{stats.wrong}</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">{stats.skipped} skipped</div>
        </div>

        <div className="itz-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
            <span>Answer Switches</span>
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {stats.changedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            {stats.changedToWrong} ended incorrect
          </div>
        </div>

        <div className="itz-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">
            <span>Flagged / Slowest</span>
            <Flag className="w-3.5 h-3.5 text-amber-500" />
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {stats.flagCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
            Slowest: Q{stats.slowestIdx + 1} ({stats.slowestSec}s)
          </div>
        </div>
      </div>

      {/* Per-Question Pacing Bar Chart + Weakest Systems */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 itz-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A154B] inline-flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" />
              Per-Question Pacing (click bar to jump)
            </h3>
            <div className="flex items-center gap-3 text-[10.5px] text-slate-500">
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500" /> Right</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-rose-500" /> Miss</span>
              <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-slate-300" /> Skip</span>
            </div>
          </div>

          <div className="relative h-36 flex items-end gap-1.5 pt-4 border-b border-slate-200 overflow-x-auto pb-1">
            {/* MCCQE 84s target line */}
            <div
              className="absolute inset-x-0 border-t border-dashed border-amber-500/60 pointer-events-none"
              style={{ bottom: `${Math.min(95, Math.round((TARGET_SEC_PER_Q / stats.maxSec) * 100))}%` }}
            >
              <span className="absolute right-0 -top-4 text-[9px] font-mono font-bold text-amber-700 bg-amber-50 px-1 rounded">
                84s target
              </span>
            </div>

            {questions.map((q, idx) => {
              const pick = selected[q.key];
              const ans = q.answers.find((a) => a.isCorrect)?.letter;
              const isRight = Boolean(pick && ans && pick === ans);
              const t = timeSpentSec[q.key] || 0;
              const hPct = Math.max(12, Math.round((t / stats.maxSec) * 100));
              const color = !pick ? 'bg-slate-300 hover:bg-slate-400' : isRight ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-rose-500 hover:bg-rose-600';
              return (
                <button
                  key={q.key}
                  onClick={() => onJumpToQuestion(idx)}
                  className="group relative flex-1 min-w-[14px] flex flex-col items-center justify-end h-full"
                  title={`Q${idx + 1} · ${t}s · ${!pick ? 'Skipped' : isRight ? 'Correct' : 'Incorrect'}${errorCodes[q.key] ? ` · Tag: ${errorCodes[q.key]}` : ''}`}
                >
                  <div className={`w-full rounded-t-md transition-all ${color}`} style={{ height: `${hPct}%` }} />
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400">
            <span>Q1</span>
            <span>Q{Math.ceil(questions.length / 2)}</span>
            <span>Q{questions.length}</span>
          </div>
        </div>

        <div className="lg:col-span-5 itz-card rounded-2xl p-5 space-y-3">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A154B]">
            Systems in This Block
          </h3>
          <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1">
            {stats.systems.map((s) => (
              <div key={s.name} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-slate-800 truncate">{s.name}</span>
                  <span className="font-mono text-slate-600 shrink-0 tabular-nums">
                    {s.correct}/{s.total} ({s.pct}%)
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      s.pct < 60 ? 'bg-rose-500' : s.pct < 75 ? 'bg-amber-500' : 'bg-teal-500'
                    }`}
                    style={{ width: `${s.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer Back Button */}
      <div className="flex items-center justify-between pt-2">
        <button
          onClick={onBackToDashboard}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-xs font-bold transition shadow-xs"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Create Test
        </button>
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <CheckCircle2 className="w-4 h-4 text-teal-600" />
          Block saved permanently to Previous Blocks
        </div>
      </div>
    </div>
  );
}
