import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Plus,
  Search,
  Pin,
  Trash2,
  Eye,
  Edit3,
  BookOpen,
  ExternalLink,
  Upload,
  X,
} from 'lucide-react';
import type { LibraryLink, NoteItem } from '../types';

const NOTES_KEY = 'itz2_mccqe_notes_v1';
const LINKS_KEY = 'itz2_mccqe_library_links_v1';

const SYSTEMS = [
  'General',
  'Internal Medicine',
  'Family Medicine',
  'Surgery',
  'Pediatrics',
  'OB/GYN',
  'Psychiatry',
  'PHELO / Ethics',
];

function renderLightMarkdown(md: string) {
  const esc = md
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return esc
    .split('\n')
    .map((line) => {
      if (line.startsWith('### ')) return `<h3 class="font-display font-bold text-sm text-[#4A154B] mt-3 mb-1">${line.slice(4)}</h3>`;
      if (line.startsWith('## ')) return `<h2 class="font-display font-bold text-base text-slate-900 mt-4 mb-1.5">${line.slice(3)}</h2>`;
      if (line.startsWith('# ')) return `<h1 class="font-display font-extrabold text-lg text-slate-900 mt-2 mb-2">${line.slice(2)}</h1>`;
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return `<li class="ml-4 list-disc text-sm text-slate-700 leading-relaxed">${line.slice(2).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')}</li>`;
      }
      if (!line.trim()) return '<div class="h-2"></div>';
      return `<p class="text-sm text-slate-700 leading-relaxed">${line
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/`(.+?)`/g, '<code class="px-1 py-0.5 rounded bg-slate-100 font-mono text-xs text-[#4A154B]">$1</code>')}</p>`;
    })
    .join('');
}

export default function NotesLibraryTab() {
  const [section, setSection] = useState<'notes' | 'library'>('notes');
  const [notes, setNotes] = useState<NoteItem[]>(() => {
    try {
      const raw = localStorage.getItem(NOTES_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [
      {
        id: 'n_welcome',
        title: 'Canadian Screening Cutoffs (CTFPHC)',
        system: 'Family Medicine',
        pinned: true,
        updatedAt: new Date().toISOString(),
        content:
          '# Quick Screening Pearls\n\n- **Breast**: Ages 50–74 every 2–3 years (shared decision 40–49)\n- **Cervical**: Pap every 3 years starting at age 25 (or 21 depending on province)\n- **Colorectal**: FIT every 2 years ages 50–74\n- **AAA**: One-time ultrasound men 65–80 who ever smoked',
      },
    ];
  });
  const [links, setLinks] = useState<LibraryLink[]>(() => {
    try {
      const raw = localStorage.getItem(LINKS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {}
    return [];
  });

  const [activeId, setActiveId] = useState<string>(notes[0]?.id || '');
  const [query, setQuery] = useState('');
  const [preview, setPreview] = useState(false);

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfName, setPdfName] = useState('');
  const [newLinkTitle, setNewLinkTitle] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkCat, setNewLinkCat] = useState('Guideline');

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_KEY, JSON.stringify(notes));
    } catch {}
  }, [notes]);

  useEffect(() => {
    try {
      localStorage.setItem(LINKS_KEY, JSON.stringify(links));
    } catch {}
  }, [links]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.content.toLowerCase().includes(q) || n.system.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, query]);

  const active = notes.find((n) => n.id === activeId) || filteredNotes[0];

  function createNote() {
    const n: NoteItem = {
      id: `n_${Date.now()}`,
      title: 'Untitled Clinical Note',
      system: 'General',
      content: '## Key Rule\n\n- ',
      pinned: false,
      updatedAt: new Date().toISOString(),
    };
    setNotes((prev) => [n, ...prev]);
    setActiveId(n.id);
    setPreview(false);
  }

  function updateNote(id: string, patch: Partial<NoteItem>) {
    setNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n))
    );
  }

  function removeNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (activeId === id) setActiveId('');
  }

  function handlePdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    setPdfUrl(URL.createObjectURL(file));
    setPdfName(file.name);
  }

  function addLink(e: React.FormEvent) {
    e.preventDefault();
    if (!newLinkTitle.trim() || !newLinkUrl.trim()) return;
    const raw = newLinkUrl.trim();
    const url = raw.startsWith('http://') || raw.startsWith('https://') ? raw : `https://${raw}`;
    setLinks((prev) => [{ id: `l_${Date.now()}`, title: newLinkTitle.trim(), category: newLinkCat, url }, ...prev]);
    setNewLinkTitle('');
    setNewLinkUrl('');
  }

  function removeLink(id: string) {
    setLinks((prev) => prev.filter((l) => l.id !== id));
  }

  return (
    <div className="space-y-4 itz-animate-in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex p-1 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
          <button
            onClick={() => setSection('notes')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition ${
              section === 'notes' ? 'bg-[#4A154B] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Markdown Notes ({notes.length})
          </button>
          <button
            onClick={() => setSection('library')}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold transition ${
              section === 'library' ? 'bg-[#4A154B] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            PDF &amp; Reference Library
          </button>
        </div>

        {section === 'notes' && (
          <button
            onClick={createNote}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-xs font-bold shadow-xs transition"
          >
            <Plus className="w-4 h-4" />
            New Note
          </button>
        )}
      </div>

      {section === 'notes' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 itz-card rounded-2xl p-3.5 space-y-3 h-fit max-h-[68vh] flex flex-col">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search notes..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-[#f6f4f8] border border-slate-200 text-xs focus:bg-white focus:outline-none focus:border-[#4A154B]"
              />
            </div>

            <div className="space-y-1.5 overflow-y-auto pr-1">
              {filteredNotes.map((n) => (
                <button
                  key={n.id}
                  onClick={() => setActiveId(n.id)}
                  className={`w-full text-left p-3 rounded-xl border transition ${
                    active?.id === n.id
                      ? 'bg-sky-50 border-[#4A154B] text-[#4A154B]'
                      : 'bg-white border-transparent hover:bg-[#f6f4f8] text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold truncate">{n.title || 'Untitled'}</span>
                    {n.pinned && <Pin className="w-3 h-3 text-teal-600 shrink-0 fill-teal-600" />}
                  </div>
                  <div className="text-[10.5px] text-slate-400 mt-0.5 flex items-center justify-between">
                    <span>{n.system}</span>
                    <span className="font-mono">{new Date(n.updatedAt).toLocaleDateString()}</span>
                  </div>
                </button>
              ))}
              {filteredNotes.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-6">No matching notes.</p>
              )}
            </div>
          </div>

          <div className="lg:col-span-8 itz-card rounded-2xl p-5 flex flex-col min-h-[420px]">
            {!active ? (
              <div className="flex-1 flex items-center justify-center text-sm text-slate-400">
                Select a note or click New Note.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <input
                    value={active.title}
                    onChange={(e) => updateNote(active.id, { title: e.target.value })}
                    className="font-display text-base font-bold text-slate-900 bg-transparent focus:outline-none flex-1 min-w-[200px]"
                    placeholder="Note title..."
                  />
                  <div className="flex items-center gap-1.5">
                    <select
                      value={active.system}
                      onChange={(e) => updateNote(active.id, { system: e.target.value })}
                      className="px-2.5 py-1 rounded-lg bg-[#f6f4f8] border border-slate-200 text-[11px] font-semibold text-slate-700"
                    >
                      {SYSTEMS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => updateNote(active.id, { pinned: !active.pinned })}
                      className={`p-1.5 rounded-lg border transition ${
                        active.pinned ? 'bg-teal-50 border-teal-300 text-teal-700' : 'border-slate-200 text-slate-400 hover:text-slate-700'
                      }`}
                      title="Pin note"
                    >
                      <Pin className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setPreview((v) => !v)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700"
                    >
                      {preview ? <Edit3 className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {preview ? 'Edit' : 'Preview'}
                    </button>
                    <button
                      onClick={() => removeNote(active.id)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 hover:border-rose-200"
                      title="Delete note"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {preview ? (
                  <div
                    className="flex-1 pt-4 overflow-y-auto"
                    dangerouslySetInnerHTML={{ __html: renderLightMarkdown(active.content) }}
                  />
                ) : (
                  <textarea
                    value={active.content}
                    onChange={(e) => updateNote(active.id, { content: e.target.value })}
                    placeholder="Write markdown notes (# Heading, **bold**, - bullets, `code`)..."
                    className="flex-1 w-full pt-4 bg-transparent text-sm font-mono text-slate-800 leading-relaxed resize-none focus:outline-none min-h-[300px]"
                  />
                )}
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-4">
            <div className="itz-card rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A154B]">
                  Saved Reference Links
                </h3>
                <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-[11px] font-bold cursor-pointer transition">
                  <Upload className="w-3 h-3" />
                  Open PDF
                  <input type="file" accept="application/pdf" className="hidden" onChange={handlePdfUpload} />
                </label>
              </div>

              {links.length === 0 ? (
                <p className="text-xs text-slate-500 py-2">
                  Bookmark your favorite Canadian guideline pages (MCC, CTFPHC, SOGC, CPS, Health Canada) below.
                </p>
              ) : (
                <div className="space-y-2">
                  {links.map((lk) => (
                    <div
                      key={lk.id}
                      className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#f6f4f8]/80 hover:bg-sky-50 border border-slate-200/80 transition"
                    >
                      <a href={lk.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 group">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 group-hover:text-[#4A154B] truncate">
                          <span className="truncate">{lk.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 text-slate-400" />
                        </div>
                        <div className="text-[10.5px] font-semibold text-teal-700 mt-0.5">{lk.category}</div>
                      </a>
                      <button
                        onClick={() => removeLink(lk.id)}
                        className="p-1 text-slate-300 hover:text-rose-600"
                        title="Remove bookmark"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={addLink} className="pt-3 border-t border-slate-100 space-y-2">
                <input
                  value={newLinkTitle}
                  onChange={(e) => setNewLinkTitle(e.target.value)}
                  placeholder="Bookmark title (e.g. SOGC Preeclampsia)..."
                  className="w-full px-3 py-1.5 rounded-lg bg-[#f6f4f8] border border-slate-200 text-xs focus:bg-white focus:outline-none focus:border-[#4A154B]"
                />
                <div className="flex gap-2">
                  <select
                    value={newLinkCat}
                    onChange={(e) => setNewLinkCat(e.target.value)}
                    className="px-2 py-1.5 rounded-lg bg-[#f6f4f8] border border-slate-200 text-xs text-slate-700"
                  >
                    <option>Guideline</option>
                    <option>Official</option>
                    <option>OB/GYN</option>
                    <option>Pediatrics</option>
                    <option>Ethics</option>
                  </select>
                  <input
                    value={newLinkUrl}
                    onChange={(e) => setNewLinkUrl(e.target.value)}
                    placeholder="Paste URL..."
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-[#f6f4f8] border border-slate-200 text-xs focus:bg-white focus:outline-none focus:border-[#4A154B]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-[#4A154B] text-white text-xs font-bold shrink-0"
                  >
                    Add
                  </button>
                </div>
              </form>
            </div>
          </div>

          <div className="lg:col-span-7 itz-card rounded-2xl overflow-hidden flex flex-col min-h-[480px]">
            <div className="px-4 py-2.5 bg-[#4A154B] text-white flex items-center justify-between text-xs">
              <span className="font-display font-bold truncate">{pdfName || 'PDF Viewer (Local & Private)'}</span>
              {pdfUrl && (
                <button
                  onClick={() => {
                    URL.revokeObjectURL(pdfUrl);
                    setPdfUrl(null);
                    setPdfName('');
                  }}
                  className="p-1 rounded hover:bg-white/15"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {pdfUrl ? (
              <iframe src={pdfUrl} title={pdfName} className="flex-1 w-full min-h-[440px] border-0" />
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-2">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-100 text-[#4A154B] flex items-center justify-center">
                  <BookOpen className="w-6 h-6" />
                </div>
                <div className="font-display text-sm font-bold text-slate-900">Read guidelines side-by-side</div>
                <p className="text-xs text-slate-500 max-w-xs">
                  Click <strong>Open PDF</strong> to inspect Toronto Notes, guidelines, or your own study PDFs right inside the app without uploading them anywhere.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
