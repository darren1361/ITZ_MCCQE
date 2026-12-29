import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BarChart2,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  FolderPlus,
  Layers,
  Loader2,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import type { FlashcardRecord } from '../types';
import { cleanTextFromHtml, postWithOfflineQueue } from '../utils/offlineSync';
import DeckSettingsModal, {
  computeRatingHints,
  getDeckOptionsFor,
  loadAllDeckOptions,
  saveDeckOptions,
  type DeckOptions,
} from './DeckSettingsModal';

interface Props {
  cards: FlashcardRecord[];
  onRefresh: () => void;
}

type Section = 'decks' | 'browser' | 'stats';

interface DeckStats {
  fullName: string;
  label: string;
  depth: number;
  parent: string | null;
  hasChildren: boolean;
  newCount: number;
  learningCount: number;
  dueCount: number;
  learnedCount: number;
  total: number;
  ownTotal: number;
}

const UUID_DISPLAY_RE = /\s*\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b\s*/gi;

function sanitizeDisplayHtml(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/Pause audio by hitting\s*["'“”]?[0-9a-zA-Z]+["'“”]?\s*/gi, '')
    .replace(UUID_DISPLAY_RE, ' ')
    .trim();
}

const RATINGS: Array<{
  val: 'again' | 'hard' | 'good' | 'easy';
  label: string;
  hint: string;
  keyHint: string;
  cls: string;
}> = [
  { val: 'again', label: 'Again', hint: '10m', keyHint: '1', cls: 'bg-rose-600 hover:bg-rose-700' },
  { val: 'hard', label: 'Hard', hint: '1d', keyHint: '2', cls: 'bg-amber-500 hover:bg-amber-600' },
  { val: 'good', label: 'Good', hint: '3d', keyHint: '3', cls: 'bg-emerald-600 hover:bg-emerald-700' },
  { val: 'easy', label: 'Easy', hint: '7d', keyHint: '4', cls: 'bg-indigo-600 hover:bg-indigo-700' },
];

const EMPTY_DECKS_KEY = 'itz2_mccqe_empty_decks_v2';

function loadEmptyDecks(): string[] {
  try {
    const raw = localStorage.getItem(EMPTY_DECKS_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function isNew(c: FlashcardRecord): boolean {
  return (c.reps || 0) === 0;
}

function isLearning(c: FlashcardRecord): boolean {
  return (c.reps || 0) > 0 && (c.intervalDays || 0) === 0;
}

function isDueNow(c: FlashcardRecord, now: number): boolean {
  return new Date(c.dueAt).getTime() <= now;
}

export default function FlashcardsTab({ cards, onRefresh }: Props) {
  const [section, setSection] = useState<Section>('decks');
  const [studying, setStudying] = useState(false);
  const [activeDeck, setActiveDeck] = useState<string>('');
  const [emptyDecks, setEmptyDecks] = useState<string[]>(loadEmptyDecks);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [browserDeckFilter, setBrowserDeckFilter] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');

  // Study state
  const [showBack, setShowBack] = useState(false);
  const [reviewedInSession, setReviewedInSession] = useState(0);
  const [lastUndoId, setLastUndoId] = useState<string | null>(null);

  // Import / Busy / Notice state
  const [importing, setImporting] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  // Deck options & settings modal
  const [deckOptsMap, setDeckOptsMap] = useState<Record<string, DeckOptions>>(loadAllDeckOptions);
  const [settingsDeck, setSettingsDeck] = useState<string | null>(null);

  // Modals
  const [showNewDeck, setShowNewDeck] = useState(false);
  const [newDeckName, setNewDeckName] = useState('');
  const [showCardModal, setShowCardModal] = useState(false);
  const [editingCard, setEditingCard] = useState<FlashcardRecord | null>(null);
  const [formDeck, setFormDeck] = useState('MCCQE Part I');
  const [formFront, setFormFront] = useState('');
  const [formBack, setFormBack] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(EMPTY_DECKS_KEY, JSON.stringify(emptyDecks));
    } catch {}
  }, [emptyDecks]);

  function flash(text: string, tone: 'ok' | 'err' = 'ok') {
    setNotice({ text, tone });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, tone === 'err' ? 5500 : 3200);
  }

  // Global KPI counts
  const now = Date.now();
  const totalNew = useMemo(() => cards.filter(isNew).length, [cards]);
  const totalLearning = useMemo(() => cards.filter(isLearning).length, [cards]);
  const totalDue = useMemo(
    () => cards.filter((c) => isDueNow(c, now) && !isNew(c)).length + totalNew,
    [cards, now, totalNew]
  );

  // Build hierarchical Parent::Child deck list with rolled-up counts
  const { allDeckNames, visibleRows } = useMemo(() => {
    const namesSet = new Set<string>();
    for (const d of emptyDecks) if (d.trim()) namesSet.add(d.trim());
    for (const c of cards) {
      const full = (c.deck || 'MCCQE Part I').trim();
      const parts = full.split('::').filter(Boolean);
      let acc = '';
      for (const p of parts) {
        acc = acc ? `${acc}::${p}` : p;
        namesSet.add(acc);
      }
    }
    if (namesSet.size === 0) namesSet.add('MCCQE Part I');

    const sortedNames = Array.from(namesSet).sort((a, b) => a.localeCompare(b));
    const statsMap = new Map<string, DeckStats>();

    for (const fullName of sortedNames) {
      const parts = fullName.split('::');
      const depth = parts.length - 1;
      const parent = depth > 0 ? parts.slice(0, -1).join('::') : null;
      const hasChildren = sortedNames.some((other) => other.startsWith(`${fullName}::`));

      const scoped = cards.filter((c) => {
        const d = (c.deck || 'MCCQE Part I').trim();
        return d === fullName || d.startsWith(`${fullName}::`);
      });
      const own = cards.filter((c) => (c.deck || 'MCCQE Part I').trim() === fullName);

      const newCount = scoped.filter(isNew).length;
      const learningCount = scoped.filter(isLearning).length;
      const dueCount = scoped.filter((c) => isDueNow(c, now)).length;
      const learnedCount = scoped.filter((c) => (c.reps || 0) > 0 && !isDueNow(c, now)).length;

      statsMap.set(fullName, {
        fullName,
        label: parts[parts.length - 1],
        depth,
        parent,
        hasChildren,
        newCount,
        learningCount,
        dueCount,
        learnedCount,
        total: scoped.length,
        ownTotal: own.length,
      });
    }

    const rows: DeckStats[] = [];
    for (const name of sortedNames) {
      const stat = statsMap.get(name)!;
      if (!stat.parent) {
        rows.push(stat);
      } else {
        // Only show if all ancestors are expanded (default collapsed for clean hierarchy)
        const parts = name.split('::');
        let show = true;
        let acc = '';
        for (let i = 0; i < parts.length - 1; i++) {
          acc = acc ? `${acc}::${parts[i]}` : parts[i];
          if (!expanded[acc]) {
            show = false;
            break;
          }
        }
        if (show) rows.push(stat);
      }
    }

    return { allDeckNames: sortedNames, visibleRows: rows };
  }, [cards, emptyDecks, expanded, now]);

  const activeDeckOpts = useMemo(
    () => getDeckOptionsFor(deckOptsMap, activeDeck),
    [deckOptsMap, activeDeck]
  );
  const ratingHints = useMemo(() => computeRatingHints(activeDeckOpts), [activeDeckOpts]);

  // Cards scoped to active study deck (includes sub-decks) with daily New / Review caps
  const studyQueue = useMemo(() => {
    const scoped = cards.filter((c) => {
      if (!activeDeck) return true;
      const d = (c.deck || 'MCCQE Part I').trim();
      return d === activeDeck || d.startsWith(`${activeDeck}::`);
    });
    const nowTs = Date.now();
    const due = scoped
      .filter((c) => isDueNow(c, nowTs))
      .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
    const newCap = activeDeckOpts.newPerDay;
    const revCap = activeDeckOpts.maxReviewsPerDay;
    let newTaken = 0;
    let revTaken = 0;
    return due.filter((c) => {
      if (isNew(c)) {
        if (newTaken >= newCap) return false;
        newTaken++;
        return true;
      }
      if (revTaken >= revCap) return false;
      revTaken++;
      return true;
    });
  }, [cards, activeDeck, activeDeckOpts]);

  const currentCard = studyQueue[0];

  const browsedCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cards.filter((c) => {
      const d = (c.deck || 'MCCQE Part I').trim();
      if (browserDeckFilter && d !== browserDeckFilter && !d.startsWith(`${browserDeckFilter}::`)) {
        return false;
      }
      if (!q) return true;
      return (
        cleanTextFromHtml(c.front).toLowerCase().includes(q) ||
        cleanTextFromHtml(c.back).toLowerCase().includes(q) ||
        d.toLowerCase().includes(q)
      );
    });
  }, [cards, browserDeckFilter, searchQuery]);

  async function saveCard(e: React.FormEvent) {
    e.preventDefault();
    const front = formFront.trim();
    const back = formBack.trim();
    const deck = formDeck.trim() || 'MCCQE Part I';
    if (!front || !back) return;

    try {
      if (editingCard) {
        const res = await fetch(`/api/flashcards/${encodeURIComponent(editingCard.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ front, back, deck }),
        });
        if (!res.ok) throw new Error('Update failed');
        flash('Card updated.');
      } else {
        await postWithOfflineQueue('/api/flashcards', { front, back, deck });
        flash(`Added card to "${deck}".`);
      }
      setEditingCard(null);
      setFormFront('');
      setFormBack('');
      setShowCardModal(false);
      onRefresh();
    } catch (err: any) {
      flash(err?.message || 'Could not save card.', 'err');
    }
  }

  function createDeck(e: React.FormEvent) {
    e.preventDefault();
    const name = newDeckName.trim();
    if (!name) return;
    if (!emptyDecks.includes(name)) setEmptyDecks((prev) => [name, ...prev]);
    setNewDeckName('');
    setShowNewDeck(false);
    setFormDeck(name);
    flash(`Created deck "${name}".`);
  }

  async function deleteCard(id: string) {
    try {
      const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      flash('Card deleted.');
      onRefresh();
    } catch {
      flash('Could not delete card.', 'err');
    }
  }

  async function deleteDeck(fullName: string) {
    if (!window.confirm(`Delete deck "${fullName}" and all its cards?`)) return;
    try {
      const res = await fetch(`/api/flashcards/deck?name=${encodeURIComponent(fullName)}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete deck');
      setEmptyDecks((prev) => prev.filter((d) => d !== fullName && !d.startsWith(`${fullName}::`)));
      if (activeDeck === fullName) {
        setActiveDeck('');
        setStudying(false);
      }
      flash(`Deleted deck "${fullName}".`);
      onRefresh();
    } catch {
      flash('Could not delete deck.', 'err');
    }
  }

  async function resetCard(id: string) {
    try {
      const res = await fetch(`/api/flashcards/${encodeURIComponent(id)}/reset`, { method: 'POST' });
      if (!res.ok) throw new Error('Reset failed');
      flash('Card reset to New.');
      onRefresh();
    } catch {
      flash('Could not reset card.', 'err');
    }
  }

  async function rateCard(card: FlashcardRecord, rating: 'again' | 'hard' | 'good' | 'easy') {
    setLastUndoId(card.id);
    setShowBack(false);
    setReviewedInSession((n) => n + 1);
    try {
      await postWithOfflineQueue(`/api/flashcards/${encodeURIComponent(card.id)}/review`, { rating });
      onRefresh();
    } catch {
      flash('Review queued offline.', 'ok');
    }
  }

  async function undoLastReview() {
    if (!lastUndoId) return;
    await resetCard(lastUndoId);
    setReviewedInSession((n) => Math.max(0, n - 1));
    setLastUndoId(null);
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.apkg')) {
        const res = await fetch('/api/flashcards/import-apkg', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/octet-stream',
            'X-Deck-Name': encodeURIComponent(file.name.replace(/\.apkg$/i, '')),
          },
          body: file,
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not import .apkg file.');
        }
        flash(
          `Imported ${data.imported} card${data.imported === 1 ? '' : 's'} across ${data.decks?.length || 1} deck(s).`
        );
        onRefresh();
      } else {
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith('#'));
        const deckName = file.name.replace(/\.(tsv|csv|txt)$/i, '').trim() || 'Imported Deck';
        const batch: Array<{ deck: string; front: string; back: string }> = [];
        for (const line of lines.slice(0, 1000)) {
          const delim = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
          const parts = line.split(delim);
          const f = cleanTextFromHtml(parts[0] || '').trim();
          const b = cleanTextFromHtml(parts[1] || '').trim();
          if (f && b) batch.push({ deck: deckName, front: f, back: b });
        }
        if (batch.length === 0) throw new Error('No valid Front/Back rows found in file.');
        const res = await fetch('/api/flashcards/bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cards: batch }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || 'Bulk import failed.');
        flash(`Imported ${data.imported} card${data.imported === 1 ? '' : 's'} into "${deckName}".`);
        onRefresh();
      }
    } catch (err: any) {
      flash(err?.message || 'Import failed — check file format.', 'err');
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  }

  function exportAnkiTsv() {
    const esc = (s: string) => s.replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
    const src = browserDeckFilter
      ? cards.filter((c) => c.deck === browserDeckFilter || c.deck.startsWith(`${browserDeckFilter}::`))
      : cards;
    const body = src
      .map((c) => `${esc(cleanTextFromHtml(c.front))}\t${esc(cleanTextFromHtml(c.back))}\t${esc(c.deck || 'MCCQE')}`)
      .join('\n');
    const blob = new Blob([body], { type: 'text/tab-separated-values;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(browserDeckFilter || 'itz2-mccqe-cards').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.tsv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    if (!studying || !currentCard) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space' && !showBack) {
        e.preventDefault();
        setShowBack(true);
      } else if (showBack) {
        const match = RATINGS.find((r) => r.keyHint === e.key);
        if (match) {
          e.preventDefault();
          rateCard(currentCard, match.val);
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && lastUndoId) {
        e.preventDefault();
        undoLastReview();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [studying, currentCard, showBack, lastUndoId]);

  const topDecksStats = useMemo(() => {
    const roots = new Map<string, { name: string; total: number; learned: number; due: number; newCount: number }>();
    for (const c of cards) {
      const root = (c.deck || 'MCCQE Part I').split('::')[0];
      const cur = roots.get(root) || { name: root, total: 0, learned: 0, due: 0, newCount: 0 };
      cur.total += 1;
      if (isNew(c)) cur.newCount += 1;
      else if (isDueNow(c, now)) cur.due += 1;
      else cur.learned += 1;
      roots.set(root, cur);
    }
    return Array.from(roots.values()).sort((a, b) => b.total - a.total);
  }, [cards, now]);

  return (
    <div className="space-y-5 itz-animate-in">
      {/* Top 3 Anki KPI Cards */}
      {!studying && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="itz-card rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-sky-700">New Cards</div>
              <div className="font-display text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">{totalNew}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Ready for first pass</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-[#4A154B] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>

          <div className="itz-card rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-amber-700">In Learning</div>
              <div className="font-display text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">{totalLearning}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Short-term interval steps</div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
              <RotateCcw className="w-5 h-5" />
            </div>
          </div>

          <div className="itz-card rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-emerald-700">Due for Review</div>
              <div className="font-display text-3xl font-extrabold text-slate-900 mt-1 tabular-nums">{totalDue}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Active recall queue</div>
            </div>
            <button
              onClick={() => {
                setActiveDeck('');
                setShowBack(false);
                setReviewedInSession(0);
                setStudying(true);
              }}
              disabled={totalDue === 0}
              className="w-10 h-10 rounded-xl bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 border border-emerald-200 text-emerald-700 flex items-center justify-center transition"
              title="Study all due cards"
            >
              <Play className="w-4 h-4 fill-current ml-0.5" />
            </button>
          </div>
        </div>
      )}

      {/* Navigation Switcher & Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {studying ? (
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => {
                setStudying(false);
                setShowBack(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-indigo-200 hover:border-indigo-300 text-xs font-bold text-indigo-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Decks
            </button>
            <span className="text-xs font-bold text-indigo-900">{activeDeck || 'All Due Cards'}</span>
          </div>
        ) : (
          <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-indigo-100/70 border border-indigo-200/70">
            {[
              { id: 'decks' as Section, label: 'Decks', icon: Layers },
              { id: 'browser' as Section, label: 'Card Browser', icon: Search },
              { id: 'stats' as Section, label: 'Stats', icon: BarChart2 },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition ${
                    active ? 'bg-indigo-600 text-white shadow-sm' : 'text-indigo-800/75 hover:text-indigo-950'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!studying && (
            <>
              <button
                onClick={() => setSettingsDeck(activeDeck || '')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 text-xs font-bold text-slate-700"
                title="Deck settings, daily limits, learning steps, and retention"
              >
                <Settings2 className="w-3.5 h-3.5 text-indigo-600" />
                Settings
              </button>
              <button
                onClick={() => setShowNewDeck(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[#4A154B]" />
                New Deck
              </button>
              <label
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-sky-50 border border-slate-200 text-xs font-bold text-slate-700 cursor-pointer ${
                  importing ? 'opacity-60 pointer-events-none' : ''
                }`}
                title="Supports native Anki .apkg decks and .tsv/.csv/.txt exports"
              >
                {importing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4A154B]" />
                ) : (
                  <Upload className="w-3.5 h-3.5 text-[#4A154B]" />
                )}
                {importing ? 'Importing...' : 'Import .apkg / .tsv'}
                <input type="file" accept=".apkg,.tsv,.csv,.txt" className="hidden" onChange={handleImport} />
              </label>
              <button
                onClick={exportAnkiTsv}
                disabled={cards.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-teal-50 border border-slate-200 disabled:opacity-40 text-xs font-bold text-slate-700"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                Export
              </button>
              <button
                onClick={() => {
                  setEditingCard(null);
                  setFormDeck(activeDeck || browserDeckFilter || allDeckNames[0] || 'MCCQE Part I');
                  setFormFront('');
                  setFormBack('');
                  setShowCardModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-xs font-bold shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Card
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`px-3.5 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            notice.tone === 'err'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : 'bg-teal-50 border-teal-200 text-teal-800'
          }`}
        >
          <span>{notice.text}</span>
          <button onClick={() => setNotice(null)} className="opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ACTIVE STUDY SESSION */}
      {studying && (
        <div className="max-w-3xl mx-auto space-y-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-mono tabular-nums">
              {studyQueue.length} remaining · {reviewedInSession} reviewed
            </span>
            <div className="flex items-center gap-3">
              {lastUndoId && (
                <button
                  onClick={undoLastReview}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#4A154B] hover:underline"
                >
                  <Undo2 className="w-3.5 h-3.5" /> Undo
                </button>
              )}
              <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-slate-400">
                <span className="itz-kbd">Space</span> Flip <span className="itz-kbd">1–4</span> Rate
              </span>
            </div>
          </div>

          {!currentCard ? (
            <div className="itz-card rounded-2xl p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="font-display text-lg font-bold text-slate-900">All caught up!</div>
              <p className="text-sm text-slate-500">
                You reviewed {reviewedInSession} card{reviewedInSession === 1 ? '' : 's'}
                {activeDeck ? ` in ${activeDeck}` : ''}.
              </p>
              <button
                onClick={() => setStudying(false)}
                className="px-5 py-2.5 rounded-xl bg-[#4A154B] text-white text-xs font-bold"
              >
                Return to Decks
              </button>
            </div>
          ) : (
            <div className="itz-card rounded-2xl p-7 sm:p-9 space-y-6">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-sky-50 border border-sky-200/80 text-[11px] font-semibold text-[#4A154B] truncate max-w-[75%]">
                  {currentCard.deck}
                </span>
                <span className="text-[11px] font-mono text-slate-400 shrink-0">
                  {isNew(currentCard)
                    ? 'NEW'
                    : isLearning(currentCard)
                    ? 'LEARNING'
                    : `Interval ${currentCard.intervalDays}d`}
                </span>
              </div>

              <div
                className="anki-card-html font-display text-lg sm:text-xl font-semibold text-slate-900 min-h-[90px]"
                dangerouslySetInnerHTML={{ __html: sanitizeDisplayHtml(currentCard.front) }}
              />

              {showBack ? (
                <div className="space-y-5 pt-5 border-t border-slate-100">
                  <div
                    className="anki-card-html p-5 rounded-xl bg-indigo-50/40 border border-indigo-100 text-sm sm:text-base text-slate-800"
                    dangerouslySetInnerHTML={{ __html: sanitizeDisplayHtml(currentCard.back) }}
                  />
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {RATINGS.map((r) => (
                      <button
                        key={r.val}
                        onClick={() => rateCard(currentCard, r.val)}
                        className={`py-3 px-2 rounded-xl text-white transition flex flex-col items-center shadow-xs hover:-translate-y-0.5 ${r.cls}`}
                      >
                        <span className="text-sm font-bold">{r.label}</span>
                        <span className="text-[10.5px] opacity-85 font-mono">
                          {ratingHints[r.val]} [{r.keyHint}]
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowBack(true)}
                  className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-display font-bold text-sm transition inline-flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  Show Answer
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 1: HIERARCHICAL DECK TREE */}
      {!studying && section === 'decks' && (
        <div className="bg-white rounded-3xl border border-indigo-200/70 shadow-[0_10px_30px_-18px_rgba(79,70,229,0.2)] overflow-hidden">
          <div className="grid grid-cols-12 px-5 py-3 bg-indigo-50/80 border-b border-indigo-100 text-[10.5px] font-bold uppercase tracking-[0.08em] text-indigo-700">
            <div className="col-span-5">Deck Hierarchy</div>
            <div className="col-span-1 text-right text-sky-700">New</div>
            <div className="col-span-1 text-right text-amber-700">Lrn</div>
            <div className="col-span-1 text-right text-emerald-700">Due</div>
            <div className="col-span-4 text-right">Actions</div>
          </div>

          <div className="divide-y divide-slate-100">
            {visibleRows.map((d) => {
              const isOpen = !!expanded[d.fullName];
              const pct = d.total > 0 ? Math.round((d.learnedCount / d.total) * 100) : 0;
              return (
                <div
                  key={d.fullName}
                  className="grid grid-cols-12 items-center gap-2 px-5 py-3 hover:bg-[#f6f4f8]/60 transition"
                >
                  <div
                    className="col-span-12 sm:col-span-5 flex items-center gap-2 min-w-0"
                    style={{ paddingLeft: `${d.depth * 20}px` }}
                  >
                    {d.hasChildren ? (
                      <button
                        onClick={() => setExpanded((prev) => ({ ...prev, [d.fullName]: !prev[d.fullName] }))}
                        className="p-0.5 rounded hover:bg-slate-200/70 text-slate-500 shrink-0"
                      >
                        {isOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      </button>
                    ) : (
                      <span className="w-5 shrink-0" />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-display text-sm font-bold text-slate-900 truncate" title={d.fullName}>
                        {d.label}
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 max-w-[200px]">
                        <div className="flex-1 h-1 rounded-full bg-slate-100 overflow-hidden">
                          <div className="h-full bg-teal-500 rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                          {d.total} · {pct}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="col-span-2 sm:col-span-1 text-right">
                    <span className="inline-block min-w-[28px] text-center px-1.5 py-0.5 rounded bg-sky-50 font-mono text-[11px] font-bold text-sky-700 tabular-nums">
                      {d.newCount}
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1 text-right">
                    <span className="inline-block min-w-[28px] text-center px-1.5 py-0.5 rounded bg-amber-50 font-mono text-[11px] font-bold text-amber-700 tabular-nums">
                      {d.learningCount}
                    </span>
                  </div>
                  <div className="col-span-2 sm:col-span-1 text-right">
                    <span className="inline-block min-w-[28px] text-center px-1.5 py-0.5 rounded bg-emerald-50 font-mono text-[11px] font-bold text-emerald-700 tabular-nums">
                      {d.dueCount}
                    </span>
                  </div>

                  <div className="col-span-12 sm:col-span-4 flex items-center justify-end gap-1.5">
                    <button
                      onClick={() => {
                        setBrowserDeckFilter(d.fullName);
                        setSection('browser');
                      }}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-slate-700"
                    >
                      Browse
                    </button>
                    <button
                      onClick={() => {
                        setActiveDeck(d.fullName);
                        setShowBack(false);
                        setReviewedInSession(0);
                        setStudying(true);
                      }}
                      disabled={d.dueCount === 0}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#4A154B] hover:bg-[#3a0f3b] disabled:opacity-35 text-white text-[11px] font-bold shadow-xs"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      Study
                    </button>
                    <button
                      onClick={() => setSettingsDeck(d.fullName)}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-indigo-600 hover:border-indigo-200"
                      title="Deck settings & intervals"
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteDeck(d.fullName)}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white text-slate-400 hover:text-rose-600"
                      title="Delete deck"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 2: CARD BROWSER */}
      {!studying && section === 'browser' && (
        <div className="space-y-3">
          <div className="itz-card rounded-2xl p-3 flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search fronts, backs, or deck names..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#f6f4f8] border border-slate-200 text-sm focus:bg-white focus:outline-none focus:border-[#4A154B]"
              />
            </div>
            <select
              value={browserDeckFilter}
              onChange={(e) => setBrowserDeckFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 max-w-[240px]"
            >
              <option value="">All Decks ({cards.length})</option>
              {allDeckNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            <span className="text-xs font-mono text-slate-500 px-1 tabular-nums">{browsedCards.length} shown</span>
          </div>

          <div className="itz-card rounded-2xl divide-y divide-slate-100 overflow-hidden max-h-[540px] overflow-y-auto">
            {browsedCards.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No cards match your filter. Import an Anki <code>.apkg</code> or click <strong>Add Card</strong>.
              </div>
            ) : (
              browsedCards.slice(0, 200).map((c) => (
                <div key={c.id} className="p-4 flex items-start justify-between gap-4 hover:bg-[#f6f4f8]/50">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-[10px] font-semibold text-[#4A154B] truncate max-w-[260px]">
                        {c.deck}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {isNew(c) ? 'NEW' : isLearning(c) ? 'LEARNING' : `${c.intervalDays}d · Ease ${c.ease.toFixed(1)}`}
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-900 line-clamp-2">{cleanTextFromHtml(c.front)}</div>
                    <div className="text-xs text-slate-500 line-clamp-2">{cleanTextFromHtml(c.back)}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => resetCard(c.id)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#4A154B]"
                      title="Reset to New"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => {
                        setEditingCard(c);
                        setFormDeck(c.deck);
                        setFormFront(cleanTextFromHtml(c.front));
                        setFormBack(cleanTextFromHtml(c.back));
                        setShowCardModal(true);
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-[#4A154B]"
                      title="Edit card"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => deleteCard(c.id)}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600"
                      title="Delete card"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: DECK STATS */}
      {!studying && section === 'stats' && (
        <div className="itz-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#4A154B]">Mastery by Top Deck</h3>
            <span className="text-xs font-mono text-slate-400 tabular-nums">{cards.length} total cards</span>
          </div>
          {topDecksStats.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">Import an Anki deck or create cards to see retention stats.</p>
          ) : (
            <div className="space-y-3">
              {topDecksStats.map((d) => {
                const learnedPct = d.total > 0 ? Math.round((d.learned / d.total) * 100) : 0;
                const duePct = d.total > 0 ? Math.round((d.due / d.total) * 100) : 0;
                return (
                  <div key={d.name} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="font-semibold text-slate-800 truncate">{d.name}</span>
                      <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                        {d.learned} mastered · {d.due} due · {d.newCount} new
                      </span>
                    </div>
                    <div className="h-2.5 rounded-full bg-sky-100 overflow-hidden flex">
                      <div className="h-full bg-teal-500" style={{ width: `${learnedPct}%` }} />
                      <div className="h-full bg-amber-400" style={{ width: `${duePct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* New Deck Modal */}
      {showNewDeck && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#4A154B]/50">
          <form onSubmit={createDeck} className="w-full max-w-sm rounded-2xl bg-white p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">Create New Deck</h3>
              <button type="button" onClick={() => setShowNewDeck(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <input
              autoFocus
              value={newDeckName}
              onChange={(e) => setNewDeckName(e.target.value)}
              placeholder="e.g. MCCQE::Cardiology"
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#4A154B]"
            />
            <p className="text-[11px] text-slate-400">Tip: use <code>Parent::Child</code> for nested sub-decks.</p>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#4A154B] text-white text-xs font-bold">
              Create Deck
            </button>
          </form>
        </div>
      )}

      {/* Add / Edit Card Modal */}
      {showCardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#4A154B]/50">
          <form onSubmit={saveCard} className="w-full max-w-lg rounded-2xl bg-white p-5 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {editingCard ? 'Edit Flashcard' : 'Add Flashcard'}
              </h3>
              <button type="button" onClick={() => setShowCardModal(false)}>
                <X className="w-4 h-4 text-slate-400" />
              </button>
            </div>
            <div>
              <label className="text-[10.5px] font-bold uppercase text-slate-400">Deck</label>
              <input
                list="itz-deck-options"
                value={formDeck}
                onChange={(e) => setFormDeck(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <datalist id="itz-deck-options">
                {allDeckNames.map((name) => (
                  <option key={name} value={name} />
                ))}
              </datalist>
            </div>
            <textarea
              value={formFront}
              onChange={(e) => setFormFront(e.target.value)}
              rows={3}
              placeholder="Front (question / vignette cue)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#4A154B]"
            />
            <textarea
              value={formBack}
              onChange={(e) => setFormBack(e.target.value)}
              rows={3}
              placeholder="Back (answer + 1-line Canadian guideline rule)..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-[#4A154B]"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] text-white text-sm font-bold"
            >
              {editingCard ? 'Save Changes' : 'Add Card'}
            </button>
          </form>
        </div>
      )}

      <DeckSettingsModal
        open={settingsDeck !== null}
        deckName={settingsDeck || ''}
        initial={getDeckOptionsFor(deckOptsMap, settingsDeck || '')}
        onClose={() => setSettingsDeck(null)}
        onSave={(key, opts) => {
          setDeckOptsMap(saveDeckOptions(key, opts));
          flash('Deck settings saved.');
        }}
      />
    </div>
  );
}
