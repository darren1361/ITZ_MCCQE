import React, { useEffect, useMemo, useState } from 'react';
import { X, Tag, Zap, CheckCircle2, SkipForward, Play } from 'lucide-react';
import type { AnalyticsSummary, AttemptRecord, ErrorCode } from '../types';
import { postWithOfflineQueue } from '../utils/offlineSync';

interface Props {
  open: boolean;
  initialTab?: 'sweep' | 'drill';
  attempts: AttemptRecord[];
  analytics: AnalyticsSummary | null;
  onClose: () => void;
  onUpdated: () => void;
  onLaunchDrill: (bankId: string, systemName: string, limit: number) => void;
}

const CODES: Array<{ code: ErrorCode; label: string; desc: string; cls: string }> = [
  { code: 'K', label: 'Knowledge gap', desc: 'Did not know the fact/rule', cls: 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100' },
  { code: 'N', label: 'Next step', desc: 'Picked wrong sequence/action', cls: 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100' },
  { code: 'M', label: 'Misread stem', desc: 'Missed key cue or lab unit', cls: 'border-sky-300 bg-sky-50 text-[#4A154B] hover:bg-sky-100' },
  { code: 'S', label: 'Second-guess', desc: 'Switched off right answer', cls: 'border-indigo-300 bg-indigo-50 text-indigo-800 hover:bg-indigo-100' },
  { code: 'T', label: 'Time pressure', desc: 'Rushed or ran out of time', cls: 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100' },
];

export default function TaggingSweepModal({
  open,
  initialTab = 'sweep',
  attempts,
  analytics,
  onClose,
  onUpdated,
  onLaunchDrill,
}: Props) {
  const [tab, setTab] = useState<'sweep' | 'drill'>(initialTab);
  const [idx, setIdx] = useState(0);
  const [note, setNote] = useState('');
  const [drillSize, setDrillSize] = useState(10);
  const [selectedSystem, setSelectedSystem] = useState('');

  useEffect(() => {
    setTab(initialTab);
    setIdx(0);
  }, [initialTab, open]);

  const untagged = useMemo(
    () => attempts.filter((a) => !a.isCorrect && !a.errorCode),
    [attempts]
  );

  const weakSystems = useMemo(
    () => (analytics?.bySystem || []).slice(0, 6),
    [analytics]
  );

  useEffect(() => {
    if (!selectedSystem && weakSystems[0]?.name) {
      setSelectedSystem(weakSystems[0].name);
    }
  }, [weakSystems, selectedSystem]);

  const current = untagged[idx];

  async function saveTag(code: ErrorCode) {
    if (!current) return;
    await postWithOfflineQueue('/api/attempts', {
      qbankId: current.qbankId,
      qid: current.qid,
      subject: current.subject,
      system: current.system,
      selectedLetter: current.selectedLetter,
      correctLetter: current.correctLetter,
      isCorrect: current.isCorrect,
      flagged: current.flagged,
      bookmarked: current.bookmarked,
      errorCode: code,
      ruleNote: note.trim() || current.ruleNote,
      timeSec: current.timeSec || 0,
    });
    setNote('');
    onUpdated();
    if (idx >= untagged.length - 1) setIdx(0);
  }

  useEffect(() => {
    if (!open || tab !== 'sweep' || !current) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      const k = e.key.toUpperCase();
      if (['K', 'N', 'M', 'S', 'T'].includes(k)) {
        e.preventDefault();
        saveTag(k as ErrorCode);
      } else if (k === 'ESCAPE') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, tab, current, note]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#4A154B]/50 backdrop-blur-[2px]">
      <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 bg-[#4A154B] text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setTab('sweep')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition ${
                tab === 'sweep' ? 'bg-teal-400 text-teal-950' : 'text-sky-100 hover:bg-white/10'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              Tagging Sweep ({untagged.length})
            </button>
            <button
              onClick={() => setTab('drill')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition ${
                tab === 'drill' ? 'bg-teal-400 text-teal-950' : 'text-sky-100 hover:bg-white/10'
              }`}
            >
              <Zap className="w-3.5 h-3.5" />
              Mini-Drill
            </button>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 text-white/80">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5">
          {tab === 'sweep' ? (
            !current ? (
              <div className="text-center py-8 space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div className="font-display text-base font-bold text-slate-900">All misses tagged</div>
                <p className="text-xs text-slate-500">Every incorrect attempt has an error tag. Jump to Mini-Drill to hit your weakest topic.</p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-bold text-[#4A154B]">{current.key}</span>
                  <span className="tabular-nums">{untagged.length} remaining</span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#f6f4f8] border border-slate-200/80 space-y-1">
                  <div className="text-xs font-bold text-slate-900">{current.system} · {current.subject}</div>
                  <div className="text-xs font-mono text-rose-700">
                    Picked {current.selectedLetter} → Correct {current.correctLetter}
                  </div>
                </div>
                <input
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional 1-line rule note before tagging..."
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm focus:outline-none focus:border-[#4A154B]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {CODES.map((c) => (
                    <button
                      key={c.code}
                      onClick={() => saveTag(c.code)}
                      className={`text-left p-2.5 rounded-xl border transition flex items-center gap-2.5 ${c.cls}`}
                    >
                      <span className="w-7 h-7 rounded-lg bg-white/80 font-mono font-extrabold text-xs flex items-center justify-center shrink-0">
                        {c.code}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold leading-tight">{c.label}</div>
                        <div className="text-[10.5px] opacity-80 truncate">{c.desc}</div>
                      </div>
                    </button>
                  ))}
                  <button
                    onClick={() => setIdx((i) => (i + 1) % untagged.length)}
                    className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                  >
                    <SkipForward className="w-3.5 h-3.5" /> Skip for now
                  </button>
                </div>
              </div>
            )
          ) : (
            <div className="space-y-4">
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400 mb-2">
                  Weakest Systems
                </div>
                {weakSystems.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">Answer a few blocks first to unlock weak-system drills.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {weakSystems.map((s) => (
                      <button
                        key={s.name}
                        onClick={() => setSelectedSystem(s.name)}
                        className={`text-left p-3 rounded-xl border transition ${
                          selectedSystem === s.name
                            ? 'bg-sky-50 border-[#4A154B] ring-2 ring-[#4A154B]/15'
                            : 'bg-white border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <div className="text-xs font-bold text-slate-900 truncate">{s.name}</div>
                        <div className="text-[11px] font-mono text-rose-600 mt-0.5 tabular-nums">
                          {s.correct}/{s.total} · {s.accuracy}%
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500">Questions:</span>
                  {[5, 10, 15].map((n) => (
                    <button
                      key={n}
                      onClick={() => setDrillSize(n)}
                      className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold border ${
                        drillSize === n
                          ? 'bg-[#4A154B] border-[#4A154B] text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => {
                    onLaunchDrill('amboss_mccqe1_2026', selectedSystem, drillSize);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-xs font-bold shadow-xs transition"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Launch Mini-Drill
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
