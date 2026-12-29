import React, { useMemo, useState } from 'react';
import { Eye, Play, RotateCcw, Sparkles, Trash2, Database } from 'lucide-react';
import type { AnalyticsSummary, AttemptRecord, BankInfo, SavedBlock } from '../types';
import { deleteSavedBlock } from '../utils/offlineSync';
import DatabaseTab from './DatabaseTab';
import TutorTab from './TutorTab';

interface Props {
  savedBlocks: SavedBlock[];
  onBlocksChanged: (blocks: SavedBlock[]) => void;
  onOpenBlock: (block: SavedBlock, review: boolean) => void;
  attempts: AttemptRecord[];
  banks: BankInfo[];
  analytics: AnalyticsSummary | null;
  tutorContext: string;
  onRefresh: () => void;
  onLaunchDrill: (bankId: string, systemName?: string, limit?: number) => void;
  initialView?: 'blocks' | 'log' | 'voice';
  onDeleteBlock?: (blk: SavedBlock) => void;
}

type View = 'blocks' | 'log' | 'voice';

export default function ReviewBlocksTab({
  savedBlocks,
  onBlocksChanged,
  onOpenBlock,
  attempts,
  banks,
  analytics,
  tutorContext,
  onRefresh,
  onLaunchDrill,
  initialView = 'blocks',
  onDeleteBlock,
}: Props) {
  const [view, setView] = useState<View>(initialView);

  const sortedBlocks = useMemo(
    () => [...savedBlocks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    [savedBlocks]
  );

  const inProgressCount = sortedBlocks.filter((b) => b.status === 'in_progress').length;
  const completedCount = sortedBlocks.filter((b) => b.status === 'completed').length;

  function handleDelete(blk: SavedBlock) {
    const answered = blk.score?.answered || Object.keys(blk.selected || {}).length;
    const msg =
      answered > 0
        ? `Remove this block and its ${answered} recorded answer(s) from your overall performance?`
        : 'Remove this unused block?';
    if (!window.confirm(msg)) return;
    if (onDeleteBlock) {
      onDeleteBlock(blk);
    } else {
      onBlocksChanged(deleteSavedBlock(blk.id));
    }
  }

  return (
    <div className="space-y-4 itz-animate-in">
      {/* Clean Amber-Accented Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200/80">
          <button
            onClick={() => setView('blocks')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              view === 'blocks' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Blocks ({sortedBlocks.length})
          </button>
          <button
            onClick={() => setView('log')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              view === 'log' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            Mistake Log
          </button>
          <button
            onClick={() => setView('voice')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
              view === 'voice' ? 'bg-amber-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Dr. ITZ Voice AI
          </button>
        </div>

        {view === 'blocks' && (
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {inProgressCount} in progress · {completedCount} completed
          </span>
        )}
      </div>

      {/* SAVED & COMPLETED BLOCKS (Opens straight into Question Review Mode) */}
      {view === 'blocks' && (
        <div className="itz-card rounded-2xl overflow-hidden">
          {sortedBlocks.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No saved or completed blocks yet. Launch a block in <strong>Create Test</strong> to review or resume it here.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {sortedBlocks.map((blk) => {
                const isCompleted = blk.status === 'completed';
                const total = blk.score?.total || blk.questions.length || 1;
                const answered = blk.score?.answered || Object.keys(blk.selected || {}).length;
                const pctAnswered = Math.min(100, Math.round((answered / total) * 100));
                const scorePct = blk.score?.percent ?? 0;

                return (
                  <div
                    key={blk.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#f6f4f8]/60 transition"
                  >
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            isCompleted
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-amber-50 text-amber-800 border-amber-200'
                          }`}
                        >
                          {isCompleted ? 'Completed' : 'Suspended'}
                        </span>
                        <span className="font-display text-sm font-bold text-slate-900 truncate">
                          {blk.bankName}
                        </span>
                        <span className="text-xs text-slate-400">· {blk.subjectLabel}</span>
                      </div>

                      <div className="flex items-center gap-3 max-w-md">
                        <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isCompleted ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            style={{ width: `${pctAnswered}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-mono text-slate-500 shrink-0 tabular-nums">
                          {answered}/{total} answered · {scorePct}%
                        </span>
                      </div>

                      <div className="text-[11px] text-slate-400 font-mono">
                        Q {Math.min(blk.index + 1, total)}/{total} · Updated{' '}
                        {new Date(blk.updatedAt).toLocaleString()}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => onOpenBlock(blk, isCompleted)}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white shadow-xs transition ${
                          isCompleted
                            ? 'bg-emerald-700 hover:bg-emerald-800'
                            : 'bg-[#4A154B] hover:bg-[#3a0f3b]'
                        }`}
                      >
                        {isCompleted ? <Eye className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {isCompleted ? 'Review' : 'Resume'}
                      </button>
                      <button
                        onClick={() => handleDelete(blk)}
                        className="p-2 rounded-xl border border-amber-200/80 bg-white text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition"
                        title="Delete block and remove from performance"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {view === 'log' && (
        <DatabaseTab
          attempts={attempts}
          banks={banks}
          analytics={analytics}
          onUpdated={onRefresh}
          onLaunchDrill={onLaunchDrill}
        />
      )}

      {view === 'voice' && <TutorTab initialContext={tutorContext} />}
    </div>
  );
}
