import React, { useMemo, useState } from 'react';
import { Database, Download, Search, Tag, Zap } from 'lucide-react';
import type { AnalyticsSummary, AttemptRecord, BankInfo } from '../types';
import AiExportModal from './AiExportModal';
import TaggingSweepModal from './TaggingSweepModal';

interface Props {
  attempts: AttemptRecord[];
  banks: BankInfo[];
  analytics: AnalyticsSummary | null;
  onUpdated: () => void;
  onLaunchDrill: (bankId: string, systemName: string, limit: number) => void;
}

export default function DatabaseTab({ attempts, banks, analytics, onUpdated, onLaunchDrill }: Props) {
  const [query, setQuery] = useState('');
  const [filterResult, setFilterResult] = useState<'all' | 'incorrect' | 'flagged'>('all');
  const [exportOpen, setExportOpen] = useState(false);
  const [sweepOpen, setSweepOpen] = useState(false);
  const [sweepTab, setSweepTab] = useState<'sweep' | 'drill'>('sweep');

  const bankName = (id: string) => banks.find((b) => b.id === id)?.name || id;
  const untaggedCount = useMemo(
    () => attempts.filter((a) => !a.isCorrect && !a.errorCode).length,
    [attempts]
  );

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return attempts
      .filter((a) => {
        if (filterResult === 'incorrect' && a.isCorrect) return false;
        if (filterResult === 'flagged' && !a.flagged) return false;
        if (!q) return true;
        return (
          a.key.toLowerCase().includes(q) ||
          a.subject.toLowerCase().includes(q) ||
          a.system.toLowerCase().includes(q) ||
          a.ruleNote.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt));
  }, [attempts, query, filterResult]);

  return (
    <div className="space-y-4 itz-animate-in">
      {/* Power Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => {
              setSweepTab('sweep');
              setSweepOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4A154B] hover:bg-[#4A154B] text-white text-xs font-bold shadow-xs transition"
          >
            <Tag className="w-3.5 h-3.5 text-teal-300" />
            Tagging Sweep
            {untaggedCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-amber-950 font-mono text-[10px]">
                {untaggedCount}
              </span>
            )}
          </button>
          <button
            onClick={() => {
              setSweepTab('drill');
              setSweepOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-[#4A154B] text-xs font-bold shadow-2xs transition"
          >
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            Targeted Mini-Drill
          </button>
        </div>

        <button
          onClick={() => setExportOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold shadow-xs transition"
        >
          <Download className="w-3.5 h-3.5" />
          Export AI / Anki / PDF
        </button>
      </div>

      {/* Filter & Search Card */}
      <div className="itz-card rounded-2xl p-3.5 flex flex-wrap gap-3 items-center justify-between">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by QID, bank, system, or rule note..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl bg-[#f6f4f8]/80 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
          />
        </div>
        <div className="flex items-center gap-2">
          <div className="flex p-1 rounded-xl bg-[#f1f0eb] border border-slate-200/80">
            {[
              { id: 'all', label: 'All' },
              { id: 'incorrect', label: 'Incorrect' },
              { id: 'flagged', label: 'Flagged' },
            ].map((f) => (
              <button
                key={f.id}
                onClick={() => setFilterResult(f.id as any)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  filterResult === f.id ? 'bg-white text-[#4A154B] shadow-xs' : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-100 text-[11px] font-mono font-semibold text-slate-600 tabular-nums">
            <Database className="w-3.5 h-3.5" />
            {rows.length}
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="itz-card rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-[#f6f4f8] border-b border-slate-200/80 text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-500">
            <tr>
              <th className="px-4 py-3">Key (Bank::QID)</th>
              <th className="px-4 py-3">Bank</th>
              <th className="px-4 py-3">System / Subject</th>
              <th className="px-4 py-3">Result</th>
              <th className="px-4 py-3">Tag</th>
              <th className="px-4 py-3">Rule Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-12 text-center text-sm text-slate-500">
                  No matching attempts yet. Start a block to populate your mistake log.
                </td>
              </tr>
            ) : (
              rows.map((r) => (
                <tr key={r.key} className="hover:bg-[#f6f4f8]/60 transition">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700 whitespace-nowrap">{r.key}</td>
                  <td className="px-4 py-3 text-xs text-slate-800 whitespace-nowrap font-semibold">{bankName(r.qbankId)}</td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    <div className="font-semibold text-slate-900">{r.system}</div>
                    <div className="text-slate-500">{r.subject}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono tabular-nums ${
                        r.isCorrect
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                          : 'bg-rose-50 text-rose-700 border border-rose-200/80'
                      }`}
                    >
                      {r.isCorrect ? 'Correct' : 'Miss'} ({r.selectedLetter}→{r.correctLetter})
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {r.errorCode ? (
                      <span className="inline-flex px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 font-mono text-[11px] font-bold text-amber-800">
                        {r.errorCode}
                      </span>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700 max-w-xs leading-relaxed">{r.ruleNote || '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <AiExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="MCCQE Mistake Log"
        attempts={rows}
        banks={banks}
      />

      <TaggingSweepModal
        open={sweepOpen}
        initialTab={sweepTab}
        attempts={attempts}
        analytics={analytics}
        onClose={() => setSweepOpen(false)}
        onUpdated={onUpdated}
        onLaunchDrill={onLaunchDrill}
      />
    </div>
  );
}
