import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  CheckCircle2,
  Layers,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import type { AnalyticsSummary, AttemptRecord } from '../types';

interface Props {
  examDate: string;
  onUpdateExamDate: (nextDate: string) => void;
  attempts: AttemptRecord[];
  analytics: AnalyticsSummary | null;
  onOpenFlashcards: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function toLocalISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function CalendarHomeTab({
  examDate,
  onUpdateExamDate,
  attempts,
  analytics,
  onOpenFlashcards,
}: Props) {
  const today = useMemo(() => new Date(), []);
  const todayISO = useMemo(() => toLocalISO(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedISO, setSelectedISO] = useState(todayISO);
  const [editingDate, setEditingDate] = useState(false);
  const [draftDate, setDraftDate] = useState(examDate);

  const [dailyGoal, setDailyGoal] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('itz2_mccqe_daily_goal'));
      return saved > 0 ? saved : 40;
    } catch {
      return 40;
    }
  });

  function updateDailyGoal(next: number) {
    setDailyGoal(next);
    try {
      localStorage.setItem('itz2_mccqe_daily_goal', String(next));
    } catch {}
  }

  function saveExamDate() {
    if (/^\d{4}-\d{2}-\d{2}$/.test(draftDate)) {
      onUpdateExamDate(draftDate);
    }
    setEditingDate(false);
  }

  const attemptsByDate = useMemo(() => {
    const map: Record<string, AttemptRecord[]> = {};
    for (const a of attempts) {
      const dt = new Date(a.attemptedAt);
      if (Number.isNaN(dt.getTime())) continue;
      const iso = toLocalISO(dt);
      if (!map[iso]) map[iso] = [];
      map[iso].push(a);
    }
    return map;
  }, [attempts]);

  const daysToExam = Math.max(
    0,
    Math.ceil(
      (new Date(`${examDate}T00:00:00`).getTime() - new Date(`${todayISO}T00:00:00`).getTime()) /
        (1000 * 60 * 60 * 24)
    )
  );

  const streak = useMemo(() => {
    let count = 0;
    const cursor = new Date();
    if (!attemptsByDate[toLocalISO(cursor)]?.length) {
      cursor.setDate(cursor.getDate() - 1);
    }
    for (let i = 0; i < 365; i++) {
      const iso = toLocalISO(cursor);
      if (attemptsByDate[iso]?.length) {
        count += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return count;
  }, [attemptsByDate]);

  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate();
    const totalSlots = startWeekday + daysInMonth > 35 ? 42 : 35;

    const cells: Array<{
      iso: string;
      dayNum: number;
      inMonth: boolean;
      isToday: boolean;
      isExamDay: boolean;
      done: number;
      accuracy: number | null;
      status: 'met' | 'partial' | 'empty' | 'outside';
    }> = [];

    for (let i = 0; i < totalSlots; i++) {
      let cellDate: Date;
      let inMonth = true;
      if (i < startWeekday) {
        inMonth = false;
        cellDate = new Date(viewYear, viewMonth - 1, prevMonthDays - (startWeekday - 1 - i));
      } else if (i >= startWeekday + daysInMonth) {
        inMonth = false;
        cellDate = new Date(viewYear, viewMonth + 1, i - (startWeekday + daysInMonth) + 1);
      } else {
        cellDate = new Date(viewYear, viewMonth, i - startWeekday + 1);
      }
      const iso = toLocalISO(cellDate);
      const list = attemptsByDate[iso] || [];
      const done = list.length;
      const correct = list.filter((a) => a.isCorrect).length;
      const accuracy = done > 0 ? Math.round((correct / done) * 100) : null;

      let status: 'met' | 'partial' | 'empty' | 'outside' = inMonth ? 'empty' : 'outside';
      if (done >= dailyGoal) status = 'met';
      else if (done > 0) status = 'partial';

      cells.push({
        iso,
        dayNum: cellDate.getDate(),
        inMonth,
        isToday: iso === todayISO,
        isExamDay: iso === examDate,
        done,
        accuracy,
        status,
      });
    }
    return cells;
  }, [viewYear, viewMonth, attemptsByDate, dailyGoal, todayISO, examDate]);

  const monthLabel = new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });

  function prevMonth() {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else setViewMonth((m) => m - 1);
  }

  function nextMonth() {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else setViewMonth((m) => m + 1);
  }

  const selectedList = attemptsByDate[selectedISO] || [];
  const selectedCorrect = selectedList.filter((a) => a.isCorrect).length;
  const selectedAcc = selectedList.length ? Math.round((selectedCorrect / selectedList.length) * 100) : null;

  return (
    <div className="space-y-4 itz-animate-in">
      {/* Airy Tactile KPI Strip with Jewel Squircle Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-3xl p-4 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-rose-500 to-pink-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-rose-500/25">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Countdown</span>
              {!editingDate && (
                <button
                  onClick={() => {
                    setDraftDate(examDate);
                    setEditingDate(true);
                  }}
                  className="p-1 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-rose-600 transition"
                  title="Edit exam date"
                >
                  <Pencil className="w-3 h-3" />
                </button>
              )}
            </div>
            {editingDate ? (
              <div className="flex items-center gap-1 mt-1">
                <input
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="w-full min-w-0 px-1.5 py-0.5 rounded-lg border border-slate-200 text-[11px] font-mono"
                />
                <button onClick={saveExamDate} className="p-1 rounded-lg bg-emerald-500 text-white">
                  <Check className="w-3 h-3" />
                </button>
                <button onClick={() => setEditingDate(false)} className="p-1 rounded-lg bg-slate-100 text-slate-500">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <>
                <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums leading-tight">
                  {daysToExam} <span className="text-xs font-semibold text-slate-400">days</span>
                </div>
                <span className="inline-block mt-0.5 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-rose-50 text-rose-600">
                  {examDate}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-md shadow-amber-500/25">
            <Flame className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Streak</div>
            <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums leading-tight">
              {streak} <span className="text-xs font-semibold text-slate-400">{streak === 1 ? 'day' : 'days'}</span>
            </div>
            <span className="inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700">
              Goal {dailyGoal}/day
            </span>
          </div>
        </div>

        <div className="bg-white rounded-3xl p-4 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)] flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-500/25">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Accuracy</div>
            <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums leading-tight">
              {analytics?.accuracy ?? 0}
              <span className="text-sm font-bold text-slate-400">%</span>
            </div>
            <span className="inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 tabular-nums">
              {analytics?.total ?? 0} done
            </span>
          </div>
        </div>

        <button
          onClick={onOpenFlashcards}
          className="bg-white rounded-3xl p-4 shadow-[0_8px_28px_-16px_rgba(15,23,42,0.12)] hover:-translate-y-0.5 transition text-left flex items-center gap-3.5"
        >
          <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-indigo-500/25">
            <Layers className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">Due Cards</div>
            <div className="font-display text-2xl font-extrabold text-slate-900 tabular-nums leading-tight">
              {analytics?.dueFlashcards ?? 0} <span className="text-xs font-semibold text-slate-400">due</span>
            </div>
            <span className="inline-block mt-0.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
              Study now →
            </span>
          </div>
        </button>
      </div>

      {/* HabitNow-Inspired Outlined Pill Monthly Calendar */}
      <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_10px_34px_-18px_rgba(15,23,42,0.12)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={prevMonth}
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center transition"
              aria-label="Previous month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-center min-w-[140px]">
              <h2 className="font-display text-base font-extrabold text-slate-900 leading-tight">{monthLabel}</h2>
              <div className="text-[11px] font-medium text-slate-400 tabular-nums">
                {selectedList.length > 0
                  ? `${selectedISO}: ${selectedList.length} Qs · ${selectedAcc}%`
                  : selectedISO === examDate
                  ? `${selectedISO}: Exam Day`
                  : `${selectedISO}: 0 Qs`}
              </div>
            </div>
            <button
              onClick={nextMonth}
              className="w-8 h-8 rounded-full hover:bg-slate-100 text-slate-500 flex items-center justify-center transition"
              aria-label="Next month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden sm:flex items-center gap-0.5 bg-slate-100/80 rounded-full p-1">
              {[20, 40, 60, 80].map((g) => (
                <button
                  key={g}
                  onClick={() => updateDailyGoal(g)}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold font-mono transition ${
                    dailyGoal === g
                      ? 'bg-white text-teal-700 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
                setSelectedISO(todayISO);
              }}
              className="px-3 py-1 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-700 text-[11px] font-bold transition"
            >
              Today
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center text-[11px] font-bold text-slate-400">
          {WEEKDAYS.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-2 sm:gap-2.5">
          {calendarCells.map((c) => {
            const isSelected = c.iso === selectedISO;
            let pillCls = 'bg-slate-50/90 text-slate-700 border-2 border-transparent hover:bg-slate-100';
            if (!c.inMonth) pillCls = 'bg-transparent text-slate-300 border-2 border-transparent';
            if (c.status === 'met') pillCls = 'bg-emerald-100/85 text-emerald-950 border-2 border-emerald-500';
            else if (c.status === 'partial') pillCls = 'bg-rose-50 text-rose-900 border-2 border-rose-400';
            if (c.isExamDay) pillCls = 'bg-gradient-to-br from-rose-500 to-pink-600 text-white border-2 border-rose-600 shadow-md shadow-rose-500/25';

            return (
              <button
                key={c.iso}
                onClick={() => setSelectedISO(c.iso)}
                className={`h-[52px] sm:h-[58px] rounded-[18px] flex flex-col items-center justify-center transition-all duration-150 hover:scale-[1.03] ${pillCls} ${
                  isSelected ? 'ring-2 ring-slate-900/20 ring-offset-2' : ''
                } ${c.isToday && !c.isExamDay && c.status === 'empty' ? 'border-slate-800 bg-white' : ''}`}
              >
                <span className="font-display text-sm font-extrabold tabular-nums leading-none">{c.dayNum}</span>
                {c.done > 0 ? (
                  <span
                    className={`text-[9.5px] font-mono font-bold mt-1 leading-none tabular-nums ${
                      c.isExamDay ? 'text-white/95' : c.status === 'met' ? 'text-emerald-700' : 'text-rose-600'
                    }`}
                  >
                    {c.done}Q
                  </span>
                ) : c.isExamDay ? (
                  <span className="text-[8.5px] font-bold uppercase tracking-wider mt-0.5 leading-none text-white/90">
                    Exam
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
