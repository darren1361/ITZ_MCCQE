import React, { useMemo, useState } from 'react';
import { X, Search, FlaskConical } from 'lucide-react';
import { LAB_VALUE_CATEGORIES } from '../data/labValues';

interface Props {
  open: boolean;
  onClose: () => void;
}

export default function LabValuesDrawer({ open, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [isSI, setIsSI] = useState(true);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LAB_VALUE_CATEGORIES;
    return LAB_VALUE_CATEGORIES.map((cat) => ({
      ...cat,
      items: cat.items.filter(
        (it) =>
          it.test.toLowerCase().includes(q) ||
          it.range.toLowerCase().includes(q) ||
          it.siRange.toLowerCase().includes(q)
      ),
    })).filter((cat) => cat.items.length > 0);
  }, [query]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#4A154B]/40 backdrop-blur-[2px]">
      <div className="w-full max-w-md h-full bg-[#f6f4f8] border-l border-slate-300/80 flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3.5 bg-[#4A154B] text-white">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-teal-300" />
            <h2 className="font-display font-bold text-xs tracking-wider uppercase">
              Lab Reference Values ({isSI ? 'SI · Canada' : 'US Units'})
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/15 transition"
            aria-label="Close lab values"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 bg-white border-b border-slate-200/80 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search labs (e.g. creatinine, ferritin, TSH)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#f6f4f8] border border-slate-200 text-sm text-slate-900 focus:bg-white focus:outline-none focus:border-[#4A154B]"
            />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-slate-500">Reference unit system</span>
            <div className="flex p-0.5 rounded-lg bg-slate-100 border border-slate-200">
              <button
                onClick={() => setIsSI(true)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  isSI ? 'bg-[#4A154B] text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                SI (Canada)
              </button>
              <button
                onClick={() => setIsSI(false)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition ${
                  !isSI ? 'bg-[#4A154B] text-white shadow-xs' : 'text-slate-600'
                }`}
              >
                US
              </button>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-4">
          {filtered.map((cat) => (
            <div key={cat.category}>
              <h3 className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#4A154B] mb-1.5 px-1">
                {cat.category}
              </h3>
              <div className="itz-card rounded-xl overflow-hidden">
                {cat.items.map((it, idx) => (
                  <div
                    key={it.test}
                    className={`flex items-baseline justify-between gap-3 px-3 py-2 text-xs ${
                      idx % 2 === 0 ? 'bg-slate-50/70' : 'bg-white'
                    }`}
                  >
                    <span className="text-slate-800 font-medium">{it.test}</span>
                    <span className="font-mono text-slate-600 text-right shrink-0 tabular-nums">
                      {isSI ? it.siRange : it.range}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
