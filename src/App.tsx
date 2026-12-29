import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  ClipboardPlus,
  BarChart3,
  Layers,
  BookOpen,
  FlaskConical,
  Menu,
  X,
  WifiOff,
  CheckCircle2,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  User,
} from 'lucide-react';
import type {
  AnalyticsSummary,
  AttemptRecord,
  BankInfo,
  FlashcardRecord,
  QuestionItem,
  SavedBlock,
} from './types';
import {
  cleanTextFromHtml,
  deleteSavedBlock,
  flushPendingSync,
  loadPendingSync,
  loadSavedBlocks,
  postWithOfflineQueue,
} from './utils/offlineSync';
import CalendarHomeTab from './components/CalendarHomeTab';
import QBankTab from './components/QBankTab';
import HistoryAnalyticsTab from './components/HistoryAnalyticsTab';
import ReviewBlocksTab from './components/ReviewBlocksTab';
import FlashcardsTab from './components/FlashcardsTab';
import NotesLibraryTab from './components/NotesLibraryTab';
import LabValuesDrawer from './components/LabValuesDrawer';
import ProfileSyncModal from './components/ProfileSyncModal';
import LoginLanding from './components/LoginLanding';
import { loadSavedGoogleProfile, type GoogleUserProfile } from './utils/googleDriveSync';

type Tab = 'home' | 'qbank' | 'flashcards' | 'analytics' | 'review' | 'notes';

interface NavItem {
  id: Tab;
  label: string;
  shortcut: string;
  badge?: string;
  tileBg: string;
  activeBg: string;
  headerTint: string;
  pageBg: string;
  headerBg: string;
  dotColor: string;
  icon: React.ReactNode;
}

export default function App() {
  const [tab, setTab] = useState<Tab>('home');
  const [reviewInitialView, setReviewInitialView] = useState<'blocks' | 'log' | 'voice'>('blocks');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('itz2_mccqe_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [labsOpen, setLabsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [examActive, setExamActive] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [banks, setBanks] = useState<BankInfo[]>([]);
  const [attempts, setAttempts] = useState<AttemptRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [flashcards, setFlashcards] = useState<FlashcardRecord[]>([]);
  const [examDate, setExamDate] = useState('2027-04-20');
  const [savedBlocks, setSavedBlocks] = useState<SavedBlock[]>(() => loadSavedBlocks());
  const [launchBankId, setLaunchBankId] = useState<string | undefined>(undefined);
  const [blockToLaunch, setBlockToLaunch] = useState<{ block: SavedBlock; review: boolean; nonce: number } | null>(null);
  const [tutorContext, setTutorContext] = useState('');
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pendingCount, setPendingCount] = useState(() => loadPendingSync().length);
  const [toast, setToast] = useState('');
  const [googleProfile, setGoogleProfile] = useState<GoogleUserProfile | null>(() => loadSavedGoogleProfile());
  const [enteredLocal, setEnteredLocal] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('itz2_mccqe_local_entered') === '1';
    } catch {
      return false;
    }
  });

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(''), 2800);
  }

  function toggleSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('itz2_mccqe_sidebar_collapsed', next ? '1' : '0');
      } catch {}
      return next;
    });
  }

  async function refreshAll() {
    try {
      const [bRes, aRes, anRes, fRes, cRes] = await Promise.all([
        fetch('/api/qbank/banks').then((r) => r.json()),
        fetch('/api/attempts').then((r) => r.json()),
        fetch('/api/analytics').then((r) => r.json()),
        fetch('/api/flashcards').then((r) => r.json()),
        fetch('/api/checklist').then((r) => r.json()),
      ]);
      setBanks(bRes.banks || []);
      setAttempts(aRes.attempts || []);
      setAnalytics(anRes || null);
      setFlashcards(fRes.flashcards || []);
      setExamDate(cRes.examDate || '2027-04-20');
    } catch {}
  }

  async function handleUpdateExamDate(nextDate: string) {
    setExamDate(nextDate);
    try {
      await fetch('/api/checklist/exam-date', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ examDate: nextDate }),
      });
      showToast(`Exam date saved: ${nextDate}`);
    } catch {
      showToast('Saved locally — will sync when online.');
    }
  }

  async function handleDeleteBlockWithHistory(blk: SavedBlock) {
    const keysToRemove = Object.keys(blk.selected || {});
    const updatedBlocks = deleteSavedBlock(blk.id);
    setSavedBlocks(updatedBlocks);
    if (keysToRemove.length > 0) {
      try {
        const res = await fetch('/api/attempts/delete-bulk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keys: keysToRemove }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.analytics) setAnalytics(data.analytics);
          await refreshAll();
          showToast(`Block removed (${data.removed || 0} answer(s) cleared from performance).`);
          return;
        }
      } catch {}
    }
    showToast('Block removed.');
  }

  useEffect(() => {
    refreshAll();
    const handleOnline = async () => {
      setIsOnline(true);
      const { flushed, remaining } = await flushPendingSync();
      setPendingCount(remaining);
      if (flushed > 0) {
        showToast(`Back online — synced ${flushed} saved item${flushed === 1 ? '' : 's'}.`);
        refreshAll();
      }
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const order: Tab[] = ['home', 'qbank', 'flashcards', 'analytics', 'review', 'notes'];
    const onKey = (e: KeyboardEvent) => {
      if (examActive) return;
      if (e.altKey && e.key >= '1' && e.key <= '6') {
        e.preventDefault();
        setTab(order[Number(e.key) - 1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [examActive]);

  function handleSendToTutor(q: QuestionItem) {
    const snippet = `QID: ${q.key}\nSubject: ${q.subject}\nStem: ${cleanTextFromHtml(q.questionHtml).slice(0, 1200)}`;
    setTutorContext(snippet);
    setExamActive(false);
    setReviewInitialView('voice');
    setTab('review');
    showToast('Block auto-saved — opened Dr. ITZ in Review Block.');
  }

  async function handleCreateCard(q: QuestionItem, ruleNote: string) {
    const correct = q.answers.find((a) => a.isCorrect);
    const result = await postWithOfflineQueue('/api/flashcards', {
      key: q.key,
      deck: `MCCQE — ${q.subject}`,
      front: cleanTextFromHtml(q.questionHtml).slice(0, 220),
      back:
        ruleNote.trim() ||
        (correct ? `${correct.letter}: ${cleanTextFromHtml(correct.text).slice(0, 220)}` : 'Review explanation'),
    });
    setPendingCount(loadPendingSync().length);
    if (result.synced) {
      refreshAll();
      showToast('Flashcard saved — staying right in your block.');
    } else {
      showToast('Offline — flashcard queued locally.');
    }
  }

  function handleOpenBlock(block: SavedBlock, review: boolean) {
    setBlockToLaunch({ block, review, nonce: Date.now() });
    setTab('qbank');
  }

  const dueCount = analytics?.dueFlashcards || 0;
  const suspendedCount = savedBlocks.filter((b) => b.status === 'in_progress').length;

  const primaryNav: NavItem[] = [
    {
      id: 'home',
      label: 'Home',
      shortcut: '1',
      tileBg: 'bg-[#14B8A6] text-white shadow-[#14B8A6]/35',
      activeBg: 'bg-[#14B8A6]/12 text-[#0f766e] ring-1 ring-[#14B8A6]/30',
      headerTint: 'text-[#4A154B]',
      pageBg: 'bg-[#f6f4f8]',
      headerBg: 'bg-white/90 border-b border-[#4A154B]/10',
      dotColor: 'bg-[#14B8A6]',
      icon: <CalendarDays className="w-[16px] h-[16px]" />,
    },
    {
      id: 'qbank',
      label: 'Create Test',
      shortcut: '2',
      badge: suspendedCount > 0 ? `${suspendedCount} live` : undefined,
      tileBg: 'bg-[#2563EB] text-white shadow-[#2563EB]/35',
      activeBg: 'bg-[#2563EB]/12 text-[#1d4ed8] ring-1 ring-[#2563EB]/25',
      headerTint: 'text-[#4A154B]',
      pageBg: 'bg-[#f6f4f8]',
      headerBg: 'bg-white/90 border-b border-[#4A154B]/10',
      dotColor: 'bg-[#2563EB]',
      icon: <ClipboardPlus className="w-[16px] h-[16px]" />,
    },
    {
      id: 'flashcards',
      label: 'Flashcards',
      shortcut: '3',
      badge: dueCount > 0 ? `${dueCount}` : undefined,
      tileBg: 'bg-[#4A154B] text-white shadow-[#4A154B]/35',
      activeBg: 'bg-[#4A154B]/10 text-[#4A154B] ring-1 ring-[#4A154B]/20',
      headerTint: 'text-[#4A154B]',
      pageBg: 'bg-[#f6f4f8]',
      headerBg: 'bg-white/90 border-b border-[#4A154B]/10',
      dotColor: 'bg-[#4A154B]',
      icon: <Layers className="w-[16px] h-[16px]" />,
    },
    {
      id: 'analytics',
      label: 'Performance',
      shortcut: '4',
      badge: analytics && analytics.total > 0 ? `${analytics.accuracy}%` : undefined,
      tileBg: 'bg-[#10B981] text-white shadow-[#10B981]/35',
      activeBg: 'bg-[#10B981]/12 text-[#047857] ring-1 ring-[#10B981]/25',
      headerTint: 'text-[#4A154B]',
      pageBg: 'bg-[#f6f4f8]',
      headerBg: 'bg-white/90 border-b border-[#4A154B]/10',
      dotColor: 'bg-[#10B981]',
      icon: <BarChart3 className="w-[16px] h-[16px]" />,
    },
  ];

  // Standalone full-width tabs below divider
  const performanceSubNav: NavItem[] = [
    {
      id: 'review',
      label: 'Review Block',
      shortcut: '5',
      badge: savedBlocks.length > 0 ? String(savedBlocks.length) : undefined,
      tileBg: 'bg-[#F97316] text-white shadow-[#F97316]/35',
      activeBg: 'bg-[#F97316]/12 text-[#c2410c] ring-1 ring-[#F97316]/25',
      headerTint: 'text-[#4A154B]',
      pageBg: 'bg-[#f6f4f8]',
      headerBg: 'bg-white/90 border-b border-[#4A154B]/10',
      dotColor: 'bg-[#F97316]',
      icon: <RotateCcw className="w-[15px] h-[15px]" />,
    },
    {
      id: 'notes',
      label: 'Notes & Library',
      shortcut: '6',
      tileBg: 'bg-[#475569] text-white shadow-slate-600/25',
      activeBg: 'bg-slate-200/80 text-slate-900 ring-1 ring-slate-300/70',
      headerTint: 'text-[#4A154B]',
      pageBg: 'bg-[#f6f4f8]',
      headerBg: 'bg-white/90 border-b border-[#4A154B]/10',
      dotColor: 'bg-[#475569]',
      icon: <BookOpen className="w-[15px] h-[15px]" />,
    },
  ];

  const allNav = [...primaryNav, ...performanceSubNav];
  const activeMeta = allNav.find((n) => n.id === tab) || primaryNav[0];

  const renderNavBtn = (n: NavItem, indented = false) => {
    const active = tab === n.id;
    return (
      <button
        key={n.id}
        onClick={() => {
          if (n.id === 'review') setReviewInitialView('blocks');
          setTab(n.id);
        }}
        title={sidebarCollapsed ? `${n.label} (Alt+${n.shortcut})` : `Alt+${n.shortcut}`}
        className={`group w-full flex items-center rounded-2xl transition-all duration-150 ${
          sidebarCollapsed
            ? 'justify-center p-2'
            : indented
            ? 'justify-between gap-2 pl-5 pr-2.5 py-1.5 text-[12.5px]'
            : 'justify-between gap-2.5 px-2.5 py-2 text-[13px]'
        } ${
          active
            ? `${n.activeBg} font-bold shadow-[0_2px_10px_-4px_rgba(15,23,42,0.12)]`
            : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 font-medium'
        }`}
      >
        <span className="inline-flex items-center gap-2.5 min-w-0">
          <span
            className={`${indented && !sidebarCollapsed ? 'w-7 h-7 rounded-[10px]' : 'w-8 h-8 rounded-[11px]'} flex items-center justify-center shrink-0 transition-transform duration-150 ${
              active
                ? `${n.tileBg} shadow-md scale-[1.03]`
                : 'bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-800'
            }`}
          >
            {n.icon}
          </span>
          {!sidebarCollapsed && <span className="truncate">{n.label}</span>}
        </span>
        {!sidebarCollapsed && n.badge && (
          <span
            className={`text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0 ${
              active ? 'bg-white/95 text-slate-900 shadow-xs' : 'bg-slate-100 text-slate-500'
            }`}
          >
            {n.badge}
          </span>
        )}
      </button>
    );
  };

  if (!googleProfile && !enteredLocal) {
    return (
      <LoginLanding
        onSignedIn={(profile, restoredBlocks) => {
          setGoogleProfile(profile);
          if (restoredBlocks) setSavedBlocks(restoredBlocks);
          refreshAll();
          showToast(`Welcome back, ${profile.name}!`);
        }}
        onContinueLocal={() => {
          try {
            sessionStorage.setItem('itz2_mccqe_local_entered', '1');
          } catch {}
          setEnteredLocal(true);
        }}
      />
    );
  }

  return (
    <div className={`min-h-screen flex transition-colors duration-200 text-slate-900 ${examActive ? 'bg-white' : activeMeta.pageBg}`}>
      {/* Crisp Airy Tactile Left Sidebar */}
      {!examActive && (
        <aside
          className={`hidden md:flex shrink-0 flex-col bg-white border-r border-slate-200/70 select-none transition-all duration-200 sticky top-0 h-screen ${
            sidebarCollapsed ? 'w-[74px]' : 'w-[244px]'
          }`}
        >
          <div
            className={`border-b border-slate-100 flex items-center ${
              sidebarCollapsed ? 'flex-col gap-2.5 py-4 px-2' : 'justify-between py-4 px-4'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-[11px] overflow-hidden shrink-0">
                <img src="/logo.png" alt="In The Zone" className="w-full h-full object-contain" />
              </div>
              {!sidebarCollapsed && (
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-[14.5px] text-[#4A154B] leading-tight truncate">
                    In The Zone
                  </div>
                  <div className="text-[10.5px] font-semibold text-[#14B8A6] truncate">MCCQE Part I</div>
                </div>
              )}
            </div>

            <button
              onClick={toggleSidebar}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition"
              title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {sidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 flex flex-col justify-between">
            <div className="space-y-1.5">
              {primaryNav.map((n) => renderNavBtn(n, false))}
              <div className="pt-2.5 mt-2 border-t border-slate-100 space-y-1.5">
                {performanceSubNav.map((n) => renderNavBtn(n, false))}
              </div>
            </div>

            {/* Profile & Progress Sync Footer */}
            <div className="pt-3 border-t border-slate-100">
              <button
                onClick={() => setProfileOpen(true)}
                className={`w-full flex items-center rounded-2xl hover:bg-slate-100/80 transition ${
                  sidebarCollapsed ? 'justify-center p-2' : 'gap-2.5 px-2.5 py-2'
                }`}
                title="Profile & Backup Sync"
              >
                {googleProfile?.picture ? (
                  <img
                    src={googleProfile.picture}
                    alt={googleProfile.name}
                    className="w-8 h-8 rounded-[11px] object-cover shrink-0 shadow-xs"
                  />
                ) : (
                  <span className="w-8 h-8 rounded-[11px] bg-gradient-to-br from-[#4A154B] to-[#14B8A6] text-white flex items-center justify-center shrink-0 shadow-xs">
                    <User className="w-4 h-4" />
                  </span>
                )}
                {!sidebarCollapsed && (
                  <div className="text-left min-w-0 flex-1">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {googleProfile ? googleProfile.name : 'Dhiren'}
                    </div>
                    <div className="text-[10px] font-medium text-emerald-600 truncate">
                      {pendingCount > 0
                        ? `${pendingCount} pending sync`
                        : googleProfile
                        ? 'Google Drive synced'
                        : 'Local mode · Sign in'}
                    </div>
                  </div>
                )}
              </button>
            </div>
          </nav>
        </aside>
      )}

      {mobileNavOpen && !examActive && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div className="w-64 bg-white p-4 flex flex-col justify-between shadow-2xl">
            <div className="space-y-2">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <span className="inline-flex items-center gap-2 font-display font-extrabold text-[#4A154B] text-sm">
                  <img src="/logo.png" alt="In The Zone" className="w-7 h-7 object-contain" />
                  In The Zone
                </span>
                <button onClick={() => setMobileNavOpen(false)} className="text-slate-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {allNav.map((n) => (
                <button
                  key={n.id}
                  onClick={() => {
                    if (n.id === 'review') setReviewInitialView('blocks');
                    setTab(n.id);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-2xl text-sm ${
                    tab === n.id ? `${n.activeBg} font-bold` : 'text-slate-600'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <span className={`w-7 h-7 rounded-[10px] flex items-center justify-center ${n.tileBg}`}>{n.icon}</span>
                    {n.label}
                  </span>
                  {n.badge && <span className="text-[10.5px] font-mono px-2 py-0.5 rounded-full bg-white text-slate-700">{n.badge}</span>}
                </button>
              ))}
            </div>
            <button
              onClick={() => {
                setMobileNavOpen(false);
                setProfileOpen(true);
              }}
              className="flex items-center gap-2.5 px-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 text-xs font-bold text-slate-800"
            >
              <User className="w-4 h-4 text-teal-600" />
              Profile &amp; Backup Sync
            </button>
          </div>
          <div className="flex-1 bg-slate-900/30 backdrop-blur-[2px]" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        {!examActive && (
          <header className={`sticky top-0 z-20 backdrop-blur-md px-5 sm:px-7 py-3.5 flex items-center justify-between gap-3 transition-colors duration-200 ${activeMeta.headerBg}`}>
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileNavOpen(true)}
                className="md:hidden p-2 rounded-xl bg-white shadow-xs text-slate-700"
              >
                <Menu className="w-4 h-4" />
              </button>
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${activeMeta.dotColor}`} />
              <h1 className={`font-display text-xl font-extrabold tracking-tight truncate ${activeMeta.headerTint}`}>
                {activeMeta.label}
              </h1>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {(!isOnline || pendingCount > 0) && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-bold shadow-xs">
                  <WifiOff className="w-3.5 h-3.5" />
                  {isOnline ? `${pendingCount} pending` : 'Offline'}
                </span>
              )}
              <button
                onClick={() => setLabsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white hover:bg-slate-50 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.12)] text-[#4A154B] text-xs font-bold transition"
              >
                <FlaskConical className="w-3.5 h-3.5 text-teal-600" />
                <span>Labs</span>
                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700">
                  SI
                </span>
              </button>
            </div>
          </header>
        )}

        <main
          key={tab}
          className={
            examActive
              ? 'flex-1 flex flex-col min-h-screen'
              : 'flex-1 px-5 sm:px-7 pb-6 pt-4 max-w-[1260px] w-full mx-auto itz-animate-in'
          }
        >
          {tab === 'home' && (
            <CalendarHomeTab
              examDate={examDate}
              onUpdateExamDate={handleUpdateExamDate}
              attempts={attempts}
              analytics={analytics}
              onOpenFlashcards={() => setTab('flashcards')}
            />
          )}
          {tab === 'qbank' && (
            <QBankTab
              banks={banks}
              analytics={analytics}
              initialBankId={launchBankId}
              blockToLaunch={blockToLaunch}
              onAttemptSaved={() => {
                setPendingCount(loadPendingSync().length);
                refreshAll();
              }}
              onBlocksChanged={setSavedBlocks}
              onSendToTutor={handleSendToTutor}
              onCreateCard={handleCreateCard}
              onOpenLabs={() => setLabsOpen(true)}
              onExamActiveChange={setExamActive}
            />
          )}
          {tab === 'flashcards' && <FlashcardsTab cards={flashcards} onRefresh={refreshAll} />}
          {tab === 'analytics' && (
            <HistoryAnalyticsTab
              analytics={analytics}
              attempts={attempts}
              banks={banks}
              savedBlocks={savedBlocks}
            />
          )}
          {tab === 'review' && (
            <ReviewBlocksTab
              key={reviewInitialView}
              initialView={reviewInitialView}
              savedBlocks={savedBlocks}
              onBlocksChanged={setSavedBlocks}
              onDeleteBlock={handleDeleteBlockWithHistory}
              onOpenBlock={handleOpenBlock}
              attempts={attempts}
              banks={banks}
              analytics={analytics}
              tutorContext={tutorContext}
              onRefresh={refreshAll}
              onLaunchDrill={(bId, _sysName, _lim) => {
                setLaunchBankId(bId);
                setBlockToLaunch(null);
                setTab('qbank');
                showToast(`Opened ${bId} — pick your weak system & launch.`);
              }}
            />
          )}
          {tab === 'notes' && <NotesLibraryTab />}
        </main>
      </div>

      {toast && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-full bg-slate-900 text-white text-xs font-semibold shadow-xl flex items-center gap-2 itz-animate-in">
          <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
          {toast}
        </div>
      )}

      <LabValuesDrawer open={labsOpen} onClose={() => setLabsOpen(false)} />
      <ProfileSyncModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        attemptCount={attempts.length}
        flashcardCount={flashcards.length}
        savedBlocks={savedBlocks}
        pendingSyncCount={pendingCount}
        onRestored={(restoredBlocks) => {
          if (restoredBlocks) setSavedBlocks(restoredBlocks);
          refreshAll();
          showToast('Backup restored.');
        }}
        onProfileChanged={(nextProfile) => {
          setGoogleProfile(nextProfile);
          if (!nextProfile) {
            setProfileOpen(false);
            try {
              sessionStorage.removeItem('itz2_mccqe_local_entered');
            } catch {}
            setEnteredLocal(false);
          }
        }}
      />
    </div>
  );
}
