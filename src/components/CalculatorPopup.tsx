import React, { useState } from 'react';
import { X, Delete } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function CalculatorPopup({ open, onClose }: Props) {
  const [display, setDisplay] = useState('0');
  const [acc, setAcc] = useState<number | null>(null);
  const [op, setOp] = useState<string | null>(null);
  const [fresh, setFresh] = useState(true);

  if (!open) return null;

  const inputDigit = (d: string) => {
    if (fresh) {
      setDisplay(d === '.' ? '0.' : d);
      setFresh(false);
    } else if (d === '.' && display.includes('.')) {
      return;
    } else {
      setDisplay(display === '0' && d !== '.' ? d : display + d);
    }
  };

  const applyOp = (a: number, b: number, operator: string) => {
    if (operator === '+') return a + b;
    if (operator === '-') return a - b;
    if (operator === '*') return a * b;
    if (operator === '/') return b === 0 ? NaN : a / b;
    return b;
  };

  const handleOp = (nextOp: string) => {
    const val = parseFloat(display);
    if (acc === null) {
      setAcc(val);
    } else if (op && !fresh) {
      const result = applyOp(acc, val, op);
      setAcc(result);
      setDisplay(Number.isFinite(result) ? String(Number(result.toPrecision(10))) : 'Error');
    }
    setOp(nextOp);
    setFresh(true);
  };

  const handleEquals = () => {
    if (acc === null || !op) return;
    const val = parseFloat(display);
    const result = applyOp(acc, val, op);
    setDisplay(Number.isFinite(result) ? String(Number(result.toPrecision(10))) : 'Error');
    setAcc(null);
    setOp(null);
    setFresh(true);
  };

  const handleClear = () => {
    setDisplay('0');
    setAcc(null);
    setOp(null);
    setFresh(true);
  };

  const handleBackspace = () => {
    if (fresh) return;
    const next = display.slice(0, -1);
    setDisplay(next || '0');
  };

  const keys = [
    ['7', '8', '9', '/'],
    ['4', '5', '6', '*'],
    ['1', '2', '3', '-'],
    ['0', '.', '=', '+'],
  ];

  const label = (k: string) => (k === '*' ? '×' : k === '/' ? '÷' : k);

  return (
    <div className="fixed bottom-16 right-5 z-50 w-64 rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
      <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#4A154B] text-white">
        <span className="font-display text-xs font-bold tracking-wide">Calculator</span>
        <button onClick={onClose} className="p-0.5 rounded-md hover:bg-white/20 transition" aria-label="Close calculator">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-3 bg-[#f6f4f8] space-y-2">
        <div className="bg-white border border-slate-200 rounded-xl px-3 py-2.5 text-right font-mono text-xl font-bold text-slate-900 truncate tabular-nums">
          {display}
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <button
            onClick={handleClear}
            className="col-span-2 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200/80 text-rose-700 text-xs font-bold transition"
          >
            Clear
          </button>
          <button
            onClick={handleBackspace}
            className="col-span-2 py-2 rounded-xl bg-slate-200/80 hover:bg-slate-300 text-slate-800 text-xs font-bold inline-flex items-center justify-center gap-1 transition"
          >
            <Delete className="w-3.5 h-3.5" /> Back
          </button>
          {keys.flat().map((k) => {
            const isOp = ['/', '*', '-', '+'].includes(k);
            const isEq = k === '=';
            return (
              <button
                key={k}
                onClick={() => {
                  if (isEq) handleEquals();
                  else if (isOp) handleOp(k);
                  else inputDigit(k);
                }}
                className={`py-2.5 rounded-xl text-sm font-bold border transition tabular-nums ${
                  isEq
                    ? 'bg-[#4A154B] hover:bg-[#3a0f3b] border-[#3a0f3b] text-white shadow-xs'
                    : isOp
                    ? 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-[#4A154B]'
                    : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-900'
                }`}
              >
                {label(k)}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
