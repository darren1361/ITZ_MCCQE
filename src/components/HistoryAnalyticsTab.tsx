import React, { useMemo, useState } from 'react';
import { Clock, Shuffle, Target, CheckCircle2, Layers } from 'lucide-react';
import type { AnalyticsSummary, AttemptRecord, BankInfo, SavedBlock } from '../types';
import PostBlockVerdict from './PostBlockVerdict';

interface Props {
  analytics: AnalyticsSummary | null;
  attempts: AttemptRecord[];
  banks: BankInfo[];
  savedBlocks: SavedBlock[];
}

type Period = '7d' | '14d' | '30d' | 'all';

const ERROR_META: Array<{ code: string; label: string; color: string; bg: string }> = [
  { code: 'K', label: 'Knowledge', color: 'text-rose-700', bg: 'bg-rose-50 border-rose-200/70' },
  { code: 'N', label: 'Next Step', color: 'text-amber-800', bg: 'bg-amber-50 border-amber-200/70' },
  { code: 'M', label: 'Misread', color: 'text-sky-800', bg: 'bg-sky-50 border-sky-200/70' },
  { code: 'S', label: '2nd Guess', color: 'text-indigo-800', bg: 'bg-indigo-50 border-indigo-200/70' },
  { code: 'T', label: 'Time', color: 'text-teal-800', bg: 'bg-teal-50 border-teal-200/70' },
];

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

export default function HistoryAnalyticsTab({ analytics, attempts, banks, savedBlocks }: Props) {
  const [bankFilter, setBankFilter] = useState<string>('all');
  const [period, setPeriod] = useState<Period>('30d');
  const [selectedBlockId, setSelectedBlockId] = useState<string>('');

  const bankName = (id: string) => banks.find((b) => b.id === id)?.name || id;

  const filteredAttempts = useMemo(() => {
    const cutoff =
      period === 'all' ? 0 : Date.now() - (period === '7d' ? 7 : period === '14d' ? 14 : 30) * 86400000;
    return attempts.filter((a) => {
      if (bankFilter !== 'all' && a.qbankId !== bankFilter) return false;
      if (cutoff > 0 && new Date(a.attemptedAt).getTime() < cutoff) return false;
      return true;
    });
  }, [attempts, bankFilter, period]);

  const stats = useMemo(() => {
    const total = filteredAttempts.length;
    const correct = filteredAttempts.filter((a) => a.isCorrect).length;
    const accuracy = total ? Math.round((correct / total) * 100) : 0;

    const sysMap = new Map<string, { name: string; total: number; correct: number }>();
    const byError: Record<string, number> = { K: 0, M: 0, S: 0, T: 0, N: 0 };
    const dayMap = new Map<string, { date: string; total: number; correct: number }>();

    for (const a of filteredAttempts) {
      const sys = a.system || 'General';
      const sEntry = sysMap.get(sys) || { name: sys, total: 0, correct: 0 };
      sEntry.total += 1;
      if (a.isCorrect) sEntry.correct += 1;
      sysMap.set(sys, sEntry);

      if (a.errorCode && byError[a.errorCode] !== undefined) byError[a.errorCode] += 1;

      const day = (a.attemptedAt || '').slice(0, 10) || 'Today';
      const dEntry = dayMap.get(day) || { date: day, total: 0, correct: 0 };
      dEntry.total += 1;
      if (a.isCorrect) dEntry.correct += 1;
      dayMap.set(day, dEntry);
    }

    const bySystem = Array.from(sysMap.values())
      .map((s) => ({ ...s, accuracy: Math.round((s.correct / s.total) * 100) }))
      .sort((a, b) => a.accuracy - b.accuracy || b.total - a.total);

    const trend = Array.from(dayMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((d) => ({ ...d, accuracy: Math.round((d.correct / d.total) * 100) }));

    return { total, correct, accuracy, bySystem, byError, trend };
  }, [filteredAttempts]);

  const sortedBlocks = useMemo(
    () => [...savedBlocks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [savedBlocks]
  );
  const verdictBlock = useMemo(
    () => sortedBlocks.find((b) => b.id === selectedBlockId) || sortedBlocks[0] || null,
    [sortedBlocks, selectedBlockId]
  );

  const blockDiagnostics = useMemo(() => {
    const scope = bankFilter === 'all' ? savedBlocks : savedBlocks.filter((b) => b.bankId === bankFilter);
    let totalTimeSec = 0;
    let timedCount = 0;
    let switches = 0;
    for (const blk of scope) {
      for (const q of blk.questions) {
        const t = blk.timeSpentSec?.[q.key] || 0;
        if (t > 0) {
          totalTimeSec += t;
          timedCount += 1;
        }
        switches += blk.answerChanges?.[q.key] || 0;
      }
    }
    return { avgTimeSec: timedCount ? totalTimeSec / timedCount : 0, switches };
  }, [savedBlocks, bankFilter]);

  const barSeries = (stats.trend.length > 0 ? stats.trend : analytics?.trend || []).slice(-14);
  const totalTags = ERROR_META.reduce((acc, m) => acc + (stats.byError[m.code] || 0), 0);

  // Circular accuracy ring
  const R = 48;
  const C = 2 * Math.PI * R;
  const dashOffset = C * (1 - Math.max(0, Math.min(100, stats.accuracy)) / 100);

  return (
    <div className="space-y-4 itz-animate-in">
      {/* Clean Filter Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <select
            value={bankFilter}
            onChange={(e) => setBankFilter(e.target.value)}
            className="px-3.5 py-2 rounded-full bg-white shadow-xs border border-slate-200/70 text-xs font-bold text-slate-700"
          >
            <option value="all">All Banks</option>
            {banks.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <div className="inline-flex items-center gap-0.5 p-1 rounded-full bg-white shadow-xs border border-slate-200/70">
            {(['7d', '14d', '30d', 'all'] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition ${
                  period === p ? 'bg-emerald-500 text-white shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {p === 'all' ? 'All' : p}
              </button>
            ))}
          </div>
        </div>
        <span className="text-xs font-mono text-slate-400 tabular-nums">
          {savedBlocks.length} saved block{savedBlocks.length === 1 ? '' : 's'}
        </span>
      </div>

      {/* HabitNow-Inspired Score Ring + Rounded Capsule Daily Bars */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 bg-white rounded-3xl p-6 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)] flex flex-col items-center justify-center text-center">
          <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold mb-3">
            Accuracy Score
          </span>
          <div className="relative w-32 h-32">
            <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
              <circle cx="60" cy="60" r={R} fill="none" stroke="#e2e8f0" strokeWidth="12" />
              <circle
                cx="60"
                cy="60"
                r={R}
                fill="none"
                stroke="#10b981"
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-display text-3xl font-extrabold text-slate-900 tabular-nums">
                {stats.accuracy}
              </span>
              <span className="text-[10px] font-bold text-slate-400">of 100%</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 w-full mt-4 pt-4 border-t border-slate-100 text-center">
            <div>
              <div className="font-display text-base font-extrabold text-slate-900 tabular-nums">{stats.total}</div>
              <div className="text-[10px] text-slate-400 font-semibold">Done</div>
            </div>
            <div>
              <div className="font-display text-base font-extrabold text-slate-900 tabular-nums">
                {fmtTime(blockDiagnostics.avgTimeSec)}
              </div>
              <div className="text-[10px] text-slate-400 font-semibold">Avg/Q</div>
            </div>
            <div>
              <div className="font-display text-base font-extrabold text-slate-900 tabular-nums">
                {blockDiagnostics.switches}
              </div>
              <div className="text-[10px] text-slate-400 font-semibold">Switches</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-8 bg-white rounded-3xl p-6 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)] flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900">Daily Accuracy Bars</h3>
              <p className="text-[11px] text-slate-400">Emerald ≥ 70% goal · Rose &lt; 70%</p>
            </div>
            <span className="text-[11px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              Goal 70%
            </span>
          </div>

          {barSeries.length === 0 ? (
            <div className="h-40 flex items-center justify-center text-sm text-slate-400">
              Complete questions to populate your daily bars.
            </div>
          ) : (
            <div className="h-44 flex items-end justify-between gap-2 pt-4">
              {barSeries.map((pt) => {
                const isGoal = pt.accuracy >= 70;
                const hPct = Math.max(12, Math.min(100, pt.accuracy));
                return (
                  <div key={pt.date} className="flex-1 flex flex-col items-center justify-end h-full gap-1.5 min-w-0">
                    <span className="text-[10px] font-mono font-bold text-slate-500 tabular-nums">{pt.accuracy}</span>
                    <div className="w-full max-w-[26px] flex-1 flex items-end justify-center bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`w-full rounded-full transition-all duration-500 ${
                          isGoal
                            ? 'bg-gradient-to-t from-emerald-600 to-teal-400'
                            : 'bg-gradient-to-t from-rose-500 to-pink-400'
                        }`}
                        style={{ height: `${hPct}%` }}
                        title={`${pt.date}: ${pt.accuracy}% (${pt.correct}/${pt.total})`}
                      />
                    </div>
                    <span className="text-[9.5px] font-mono text-slate-400 truncate max-w-full">
                      {pt.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Per-Block Pacing & Verdict Diagnostics (Moved from Review into Performance) */}
      {verdictBlock && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <h3 className="font-display text-sm font-extrabold text-slate-900">Block Pacing &amp; Verdict</h3>
            <select
              value={verdictBlock.id}
              onChange={(e) => setSelectedBlockId(e.target.value)}
              className="px-3 py-1.5 rounded-full bg-white shadow-xs border border-slate-200/70 text-xs font-semibold text-slate-700 max-w-[300px]"
            >
              {sortedBlocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bankName} · {b.score.correct}/{b.score.total} ({b.score.percent}%)
                </option>
              ))}
            </select>
          </div>
          <PostBlockVerdict
            bankName={verdictBlock.bankName}
            subjectLabel={verdictBlock.subjectLabel || 'All Subjects'}
            questions={verdictBlock.questions}
            selected={verdictBlock.selected}
            flagged={verdictBlock.flagged}
            errorCodes={verdictBlock.errorCodes || {}}
            timeSpentSec={verdictBlock.timeSpentSec || {}}
            answerChanges={verdictBlock.answerChanges || {}}
            onJumpToQuestion={() => {}}
            onReviewAll={() => {}}
            onReviewMisses={() => {}}
            onExportAi={() => {}}
            onBackToDashboard={() => {}}
          />
        </div>
      )}

      {/* Weakest Systems + Bank Breakdown + Miss Tags */}
      <div className="bg-white rounded-3xl p-5 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)]">
        <h3 className="font-display text-sm font-extrabold text-slate-900 mb-3">Systems, Weakest First</h3>
        {stats.bySystem.length === 0 ? (
          <p className="text-sm text-slate-400">No system data for this filter yet.</p>
        ) : (
          <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
            {stats.bySystem.map((s) => (
              <div key={s.name} className="grid grid-cols-12 items-center gap-3">
                <div className="col-span-4 sm:col-span-3 text-xs font-semibold text-slate-700 truncate">{s.name}</div>
                <div className="col-span-7 sm:col-span-8 h-6 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full flex items-center px-2.5 ${
                      s.accuracy < 60
                        ? 'bg-gradient-to-r from-rose-500 to-pink-500'
                        : s.accuracy < 75
                        ? 'bg-gradient-to-r from-amber-500 to-orange-400'
                        : 'bg-gradient-to-r from-emerald-500 to-teal-500'
                    }`}
                    style={{ width: `${Math.max(s.accuracy, 12)}%` }}
                  >
                    <span className="text-[10.5px] font-mono font-bold text-white tabular-nums">{s.accuracy}%</span>
                  </div>
                </div>
                <div className="col-span-1 text-right text-[11px] font-mono text-slate-400 tabular-nums">{s.total}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl p-5 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)]">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-3 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5" /> Accuracy by Bank
          </h3>
          {!analytics || analytics.byBank.length === 0 ? (
            <p className="text-sm text-slate-400">No attempts yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.byBank.map((b) => (
                <div key={b.id} className="space-y-1">
                  <div className="flex justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-800 truncate">{bankName(b.id)}</span>
                    <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                      {b.correct}/{b.total} ({b.accuracy}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${b.accuracy}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-3xl p-5 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)]">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">Error Tags</h3>
            <span className="text-[11px] font-mono text-slate-400">{totalTags} tagged</span>
          </div>
          <div className="grid grid-cols-5 gap-2">
            {ERROR_META.map((m) => (
              <div key={m.code} className={`rounded-2xl border p-2.5 text-center ${m.bg}`}>
                <div className={`text-xs font-extrabold ${m.color}`}>{m.code}</div>
                <div className="font-display text-xl font-extrabold text-slate-900 mt-0.5 tabular-nums">
                  {stats.byError[m.code] || 0}
                </div>
                <div className="text-[9.5px] text-slate-600 leading-tight mt-0.5 truncate">{m.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
