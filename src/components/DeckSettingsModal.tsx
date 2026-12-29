import React, { useState } from 'react';
import { Settings2, RotateCcw, X } from 'lucide-react';

export interface DeckOptions {
  newPerDay: number;
  maxReviewsPerDay: number;
  learningSteps: string;
  graduatingDays: number;
  easyDays: number;
  startingEasePct: number;
  intervalModifierPct: number;
  desiredRetentionPct: number;
  maxIntervalDays: number;
}

export const DEFAULT_DECK_OPTIONS: DeckOptions = {
  newPerDay: 20,
  maxReviewsPerDay: 200,
  learningSteps: '1, 10',
  graduatingDays: 1,
  easyDays: 4,
  startingEasePct: 250,
  intervalModifierPct: 100,
  desiredRetentionPct: 90,
  maxIntervalDays: 365,
};

const STORAGE_KEY = 'itz2_mccqe_anki_deck_opts_v1';

export function loadAllDeckOptions(): Record<string, DeckOptions> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, DeckOptions>) : {};
  } catch {
    return {};
  }
}

export function saveDeckOptions(deckKey: string, opts: DeckOptions): Record<string, DeckOptions> {
  const all = loadAllDeckOptions();
  all[deckKey] = opts;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {}
  return all;
}

export function getDeckOptionsFor(all: Record<string, DeckOptions>, deckName: string): DeckOptions {
  return { ...DEFAULT_DECK_OPTIONS, ...(all[deckName] || all.__default__ || {}) };
}

export function computeRatingHints(opts: DeckOptions): Record<'again' | 'hard' | 'good' | 'easy', string> {
  const firstStep = opts.learningSteps.split(',')[0]?.trim() || '1';
  const mod = Math.max(0.1, (opts.intervalModifierPct || 100) / 100);
  const retFactor =
    opts.desiredRetentionPct && opts.desiredRetentionPct !== 90
      ? Math.max(0.5, Math.min(1.6, Math.log(opts.desiredRetentionPct / 100) / Math.log(0.9)))
      : 1;
  const scale = (days: number) => Math.min(opts.maxIntervalDays, Math.max(1, Math.round(days * mod * retFactor)));
  const fmt = (d: number) => (d >= 365 ? `${(d / 365).toFixed(1)}y` : d >= 30 ? `${Math.round(d / 30)}mo` : `${d}d`);

  return {
    again: `${firstStep}m`,
    hard: fmt(scale(opts.graduatingDays)),
    good: fmt(scale(opts.graduatingDays * (opts.startingEasePct / 100))),
    easy: fmt(scale(opts.easyDays)),
  };
}

interface Props {
  open: boolean;
  deckName: string;
  initial: DeckOptions;
  onClose: () => void;
  onSave: (deckKey: string, opts: DeckOptions) => void;
}

export default function DeckSettingsModal({ open, deckName, initial, onClose, onSave }: Props) {
  const [opts, setOpts] = useState<DeckOptions>(initial);

  React.useEffect(() => {
    setOpts(initial);
  }, [initial, open, deckName]);

  if (!open) return null;

  const targetKey = deckName || '__default__';
  const hints = computeRatingHints(opts);

  function setNum(field: keyof DeckOptions, raw: string, min: number, max: number) {
    const val = Math.min(max, Math.max(min, Number(raw) || min));
    setOpts((prev) => ({ ...prev, [field]: val }));
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    onSave(targetKey, opts);
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#4A154B]/55 backdrop-blur-[1px]">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden itz-animate-in"
      >
        <div className="px-5 py-4 bg-indigo-50/70 border-b border-indigo-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Settings2 className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h3 className="font-display text-sm font-extrabold text-slate-900">Deck Settings &amp; Intervals</h3>
              <p className="text-[11px] text-indigo-700 font-medium truncate">
                {deckName ? `Deck: ${deckName}` : 'Default preset (all decks without custom options)'}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
          {/* Daily Limits */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">New cards / day</label>
              <input
                type="number"
                min={0}
                max={9999}
                value={opts.newPerDay}
                onChange={(e) => setNum('newPerDay', e.target.value, 0, 9999)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Max reviews / day</label>
              <input
                type="number"
                min={0}
                max={9999}
                value={opts.maxReviewsPerDay}
                onChange={(e) => setNum('maxReviewsPerDay', e.target.value, 0, 9999)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {/* Learning & Graduating Intervals */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Learning steps (m)</label>
              <input
                type="text"
                value={opts.learningSteps}
                onChange={(e) => setOpts((p) => ({ ...p, learningSteps: e.target.value }))}
                placeholder="1, 10"
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Graduating (d)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={opts.graduatingDays}
                onChange={(e) => setNum('graduatingDays', e.target.value, 1, 365)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Easy interval (d)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={opts.easyDays}
                onChange={(e) => setNum('easyDays', e.target.value, 1, 365)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {/* Retention & FSRS/SM-2 Multipliers */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Desired retention %</label>
              <input
                type="number"
                min={70}
                max={99}
                value={opts.desiredRetentionPct}
                onChange={(e) => setNum('desiredRetentionPct', e.target.value, 70, 99)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Starting ease %</label>
              <input
                type="number"
                min={130}
                max={400}
                value={opts.startingEasePct}
                onChange={(e) => setNum('startingEasePct', e.target.value, 130, 400)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Interval mod %</label>
              <input
                type="number"
                min={25}
                max={300}
                value={opts.intervalModifierPct}
                onChange={(e) => setNum('intervalModifierPct', e.target.value, 25, 300)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
            <div>
              <label className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">Max interval (d)</label>
              <input
                type="number"
                min={7}
                max={36500}
                value={opts.maxIntervalDays}
                onChange={(e) => setNum('maxIntervalDays', e.target.value, 7, 36500)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {/* Live Interval Preview */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Live Button Interval Preview</div>
            <div className="grid grid-cols-4 gap-2 text-center">
              <div className="py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                Again · <span className="font-mono">{hints.again}</span>
              </div>
              <div className="py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                Hard · <span className="font-mono">{hints.hard}</span>
              </div>
              <div className="py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
                Good · <span className="font-mono">{hints.good}</span>
              </div>
              <div className="py-1.5 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold">
                Easy · <span className="font-mono">{hints.easy}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpts(DEFAULT_DECK_OPTIONS)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
            >
              Save Settings
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
