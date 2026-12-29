import React, { useMemo, useState } from 'react';
import { X, Copy, Check, Download, Printer, Sparkles, Layers, FileText } from 'lucide-react';
import type { AttemptRecord, BankInfo, QuestionItem } from '../types';
import { cleanTextFromHtml } from '../utils/offlineSync';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  attempts?: AttemptRecord[];
  questions?: QuestionItem[];
  selected?: Record<string, string>;
  ruleNotes?: Record<string, string>;
  banks?: BankInfo[];
}

export default function AiExportModal({
  open,
  onClose,
  title,
  attempts = [],
  questions = [],
  selected = {},
  ruleNotes = {},
  banks = [],
}: Props) {
  const [tab, setTab] = useState<'prompt' | 'anki' | 'print'>('prompt');
  const [onlyMisses, setOnlyMisses] = useState(true);
  const [copied, setCopied] = useState(false);

  const bankName = (id: string) => banks.find((b) => b.id === id)?.name || id;

  const items = useMemo(() => {
    if (questions.length > 0) {
      return questions
        .map((q) => {
          const pick = selected[q.key] || '';
          const correct = q.answers.find((a) => a.isCorrect);
          const isCorrect = Boolean(pick && correct && pick === correct.letter);
          return {
            key: q.key,
            bank: bankName(q.qbankId),
            subject: q.subject,
            system: q.system,
            stem: cleanTextFromHtml(q.questionHtml).slice(0, 320),
            picked: pick || '—',
            correct: correct?.letter || '—',
            isCorrect,
            note: ruleNotes[q.key] || cleanTextFromHtml(q.explanationHtml).slice(0, 220),
          };
        })
        .filter((it) => (onlyMisses ? !it.isCorrect : true));
    }

    return attempts
      .filter((a) => (onlyMisses ? !a.isCorrect : true))
      .map((a) => ({
        key: a.key,
        bank: bankName(a.qbankId),
        subject: a.subject,
        system: a.system,
        stem: `${a.subject} — ${a.system} (${a.key})`,
        picked: a.selectedLetter,
        correct: a.correctLetter,
        isCorrect: a.isCorrect,
        note: a.ruleNote || (a.errorCode ? `Error tag: ${a.errorCode}` : 'Review concept & Canadian guideline.'),
      }));
  }, [questions, attempts, selected, ruleNotes, onlyMisses, banks]);

  const aiPromptText = useMemo(() => {
    const lines = [
      `You are a Canadian MCCQE Part I tutor (2025–2026 format, SI units, CTFPHC/SOGC/CPS/CLEO guidelines).`,
      `Review these ${items.length} ${onlyMisses ? 'missed ' : ''}items from "${title}". For each item, give:`,
      `1) The core Canadian rule or next best step`,
      `2) Why the tempting distractor fails`,
      `3) One high-yield flashcard line (Q → A)\n`,
    ];
    items.slice(0, 40).forEach((it, idx) => {
      lines.push(
        `### Item ${idx + 1}: ${it.key} (${it.subject} · ${it.system})\n` +
          `Picked: ${it.picked} | Correct: ${it.correct}\n` +
          `Stem: ${it.stem}\n` +
          `Note: ${it.note}\n`
      );
    });
    return lines.join('\n');
  }, [items, title, onlyMisses]);

  const ankiTsvText = useMemo(() => {
    const esc = (s: string) => s.replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
    return items
      .map(
        (it) =>
          `${esc(`[${it.subject}] ${it.stem}`)}\t${esc(`Correct: ${it.correct} (Picked: ${it.picked}) — ${it.note}`)}\tmccqe ${it.system.replace(/\s+/g, '_')}`
      )
      .join('\n');
  }, [items]);

  if (!open) return null;

  async function copyPrompt() {
    await navigator.clipboard.writeText(tab === 'prompt' ? aiPromptText : ankiTsvText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function downloadTsv() {
    const blob = new Blob([ankiTsvText], { type: 'text/tab-separated-values;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mccqe-export-${Date.now()}.tsv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openPrintSheet() {
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const rows = items
      .map(
        (it, idx) => `
        <div style="border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;margin-bottom:10px;page-break-inside:avoid;">
          <div style="font-size:11px;color:#4A154B;font-weight:700;text-transform:uppercase;margin-bottom:4px;">
            #${idx + 1} · ${it.key} · ${it.subject} · Picked ${it.picked} → Correct ${it.correct}
          </div>
          <div style="font-size:13px;color:#0f172a;margin-bottom:6px;line-height:1.5;">${it.stem}</div>
          <div style="font-size:12px;color:#334155;background:#f8fafc;padding:8px 10px;border-radius:6px;border-left:3px solid #0d9488;">
            <strong>Takeaway:</strong> ${it.note}
          </div>
        </div>`
      )
      .join('');
    win.document.write(`<!doctype html><html><head><title>MCCQE Study Sheet</title></head>
      <body style="font-family:system-ui,-apple-system,sans-serif;max-width:780px;margin:24px auto;padding:0 16px;">
        <h1 style="font-size:20px;color:#4A154B;margin:0 0 4px;">${title}</h1>
        <p style="font-size:12px;color:#64748b;margin:0 0 18px;">${items.length} items · Generated from In The Zone MCCQE</p>
        ${rows}
      </body></html>`);
    win.document.close();
    win.focus();
    win.print();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#4A154B]/50 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-3.5 bg-[#4A154B] text-white flex items-center justify-between">
          <div>
            <h2 className="font-display text-sm font-bold">Export Study Set</h2>
            <p className="text-[11px] text-sky-200/80">{title} · {items.length} items ready</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/15 text-white/80">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-[#f6f4f8] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div className="flex p-1 rounded-xl bg-white border border-slate-200/80">
            {[
              { id: 'prompt', label: 'AI Prompt', icon: Sparkles },
              { id: 'anki', label: 'Anki TSV', icon: Layers },
              { id: 'print', label: 'PDF Sheet', icon: FileText },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id as any)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    tab === t.id ? 'bg-[#4A154B] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyMisses}
              onChange={(e) => setOnlyMisses(e.target.checked)}
              className="rounded accent-[#4A154B]"
            />
            Missed items only
          </label>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {items.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500">
              No items match this filter. Uncheck “Missed items only” to export everything.
            </div>
          ) : tab === 'print' ? (
            <div className="space-y-3 text-center py-8">
              <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 text-[#4A154B] flex items-center justify-center mx-auto">
                <Printer className="w-6 h-6" />
              </div>
              <div className="font-display text-base font-bold text-slate-900">
                Print-Ready Study Sheet ({items.length} items)
              </div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Opens a clean clinical layout formatted for printing or “Save as PDF”.
              </p>
              <button
                onClick={openPrintSheet}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-xs font-bold shadow-sm transition"
              >
                <Printer className="w-4 h-4" />
                Open Print / Save PDF
              </button>
            </div>
          ) : (
            <textarea
              readOnly
              value={tab === 'prompt' ? aiPromptText : ankiTsvText}
              rows={12}
              className="w-full p-3.5 rounded-xl bg-[#f6f4f8] border border-slate-200 font-mono text-[11.5px] text-slate-800 leading-relaxed focus:outline-none"
            />
          )}
        </div>

        {tab !== 'print' && items.length > 0 && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            {tab === 'anki' && (
              <button
                onClick={downloadTsv}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold transition"
              >
                <Download className="w-3.5 h-3.5" />
                Download .tsv
              </button>
            )}
            <button
              onClick={copyPrompt}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-xs font-bold transition"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy to Clipboard'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
