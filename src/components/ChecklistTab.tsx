import React, { useState } from 'react';
import { Award, Calendar, CheckCircle2, Circle } from 'lucide-react';
import { MCCQE_CHECKLIST } from '../data/mccqeChecklist';
import type { PracticeExamLog } from '../types';

interface Props {
  examDate: string;
  doneMap: Record<string, boolean>;
  practiceExams: PracticeExamLog[];
  onRefresh: () => void;
}

export default function ChecklistTab({ examDate, doneMap, practiceExams, onRefresh }: Props) {
  const [name, setName] = useState('MCC MCQ 425C 2026');
  const [correct, setCorrect] = useState(80);
  const [total, setTotal] = useState(115);
  const [notes, setNotes] = useState('');

  const daysLeft = Math.max(
    0,
    Math.ceil((new Date(`${examDate}T00:00:00`).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
  );
  const doneCount = MCCQE_CHECKLIST.filter((i) => doneMap[i.id]).length;
  const pct = Math.round((doneCount / Math.max(MCCQE_CHECKLIST.length, 1)) * 100);
  const phases = Array.from(new Set(MCCQE_CHECKLIST.map((i) => i.phase)));

  async function toggle(itemId: string) {
    await fetch('/api/checklist/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ itemId, done: !doneMap[itemId] }),
    });
    onRefresh();
  }

  async function updateDate(nextDate: string) {
    await fetch('/api/checklist/exam-date', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ examDate: nextDate }),
    });
    onRefresh();
  }

  async function logExam(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/checklist/practice-exam', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, correct, total, notes }),
    });
    setNotes('');
    onRefresh();
  }

  return (
    <div className="space-y-5 itz-animate-in">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div className="itz-card rounded-2xl p-4 flex items-center justify-between">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">MCCQE Countdown</div>
            <div className="font-display text-2xl font-extrabold text-[#4A154B] mt-1 tabular-nums">{daysLeft} days</div>
          </div>
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 flex items-center justify-center text-[#4A154B]">
            <Calendar className="w-5 h-5" />
          </div>
        </div>
        <div className="itz-card rounded-2xl p-4">
          <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400 mb-1.5">Target Exam Date</div>
          <input
            type="date"
            value={examDate}
            onChange={(e) => updateDate(e.target.value)}
            className="w-full px-3 py-1.5 rounded-xl bg-[#f6f4f8] border border-slate-200 text-sm font-mono font-semibold text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
          />
        </div>
        <div className="itz-card rounded-2xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-slate-400">Checklist Progress</span>
            <span className="text-xs font-mono font-bold text-teal-700 tabular-nums">{pct}%</span>
          </div>
          <div className="font-display text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
            {doneCount} / {MCCQE_CHECKLIST.length}
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full rounded-full bg-gradient-to-r from-[#4A154B] to-teal-500 transition-all duration-500" style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          {phases.map((phase) => {
            const items = MCCQE_CHECKLIST.filter((i) => i.phase === phase);
            const pDone = items.filter((i) => doneMap[i.id]).length;
            return (
              <div key={phase} className="itz-card rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between mb-1">
                  <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A154B]">{phase}</h3>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">{pDone}/{items.length}</span>
                </div>
                {items.map((item) => {
                  const isDone = Boolean(doneMap[item.id]);
                  return (
                    <button
                      key={item.id}
                      onClick={() => toggle(item.id)}
                      className="w-full text-left flex items-start gap-3 p-2.5 rounded-xl hover:bg-[#f6f4f8] transition"
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 mt-0.5 shrink-0" />
                      )}
                      <div>
                        <div className={`text-sm font-semibold ${isDone ? 'line-through text-slate-400' : 'text-slate-900'}`}>
                          {item.title}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">{item.detail}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div className="space-y-4">
          <form onSubmit={logExam} className="itz-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A154B]">
              <Award className="w-4 h-4" /> Log MCC Practice Score
            </div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#f6f4f8]/70 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                value={correct}
                onChange={(e) => setCorrect(Number(e.target.value))}
                placeholder="Correct"
                className="px-3 py-2 rounded-xl bg-[#f6f4f8]/70 border border-slate-200 text-sm font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
              />
              <input
                type="number"
                value={total}
                onChange={(e) => setTotal(Number(e.target.value))}
                placeholder="Total"
                className="px-3 py-2 rounded-xl bg-[#f6f4f8]/70 border border-slate-200 text-sm font-mono text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
              />
            </div>
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Takeaway / pacing note..."
              className="w-full px-3.5 py-2 rounded-xl bg-[#f6f4f8]/70 border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-sm font-bold shadow-xs transition"
            >
              Save Score
            </button>
          </form>

          <div className="itz-card rounded-2xl p-5 space-y-2.5">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400">Logged Practice Exams</h3>
            {practiceExams.length === 0 ? (
              <p className="text-xs text-slate-500">No practice exams logged yet.</p>
            ) : (
              practiceExams.map((ex) => (
                <div key={ex.id} className="p-3 rounded-xl bg-[#f6f4f8] border border-slate-200/80 text-xs space-y-1">
                  <div className="flex justify-between font-bold text-slate-900">
                    <span>{ex.name}</span>
                    <span className="font-mono text-teal-700 tabular-nums">{ex.percent}%</span>
                  </div>
                  <div className="text-slate-500 font-mono tabular-nums">
                    {ex.correct}/{ex.total} · {ex.date}
                  </div>
                  {ex.notes && <div className="text-slate-700 leading-snug">{ex.notes}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
