import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Download,
  HardDrive,
  LogOut,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { SavedBlock } from '../types';
import { BLOCKS_KEY } from '../utils/offlineSync';
import {
  getActiveToken,
  getGoogleClientId,
  loadLastDriveSync,
  loadRuntimeConfig,
  loadSavedGoogleProfile,
  pullProgressFromDrive,
  pushProgressToDrive,
  signInWithGoogle,
  signOutGoogle,
  type GoogleUserProfile,
} from '../utils/googleDriveSync';

interface Props {
  open: boolean;
  onClose: () => void;
  attemptCount: number;
  flashcardCount: number;
  savedBlocks: SavedBlock[];
  pendingSyncCount: number;
  onRestored: (blocks?: SavedBlock[]) => void;
  onProfileChanged?: (profile: GoogleUserProfile | null) => void;
}

const DECK_OPTS_KEY = 'itz2_mccqe_anki_deck_opts_v1';

export default function ProfileSyncModal({
  open,
  onClose,
  attemptCount,
  flashcardCount,
  savedBlocks,
  pendingSyncCount,
  onRestored,
  onProfileChanged,
}: Props) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [profile, setProfile] = useState<GoogleUserProfile | null>(() => loadSavedGoogleProfile());
  const [lastSync, setLastSync] = useState<string | null>(() => loadLastDriveSync());
  const [clientId, setClientId] = useState(() => getGoogleClientId());
  const [configLoaded, setConfigLoaded] = useState(() => Boolean(getGoogleClientId()));
  const hasClientId = Boolean(clientId);

  useEffect(() => {
    if (!open || hasClientId) return;
    let active = true;
    loadRuntimeConfig().then((id) => {
      if (!active) return;
      if (id) setClientId(id);
      setConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [open, hasClientId]);

  if (!open) return null;

  async function ensureToken(): Promise<string> {
    const existing = getActiveToken();
    if (existing) return existing;
    const { token, profile: nextProfile } = await signInWithGoogle();
    setProfile(nextProfile);
    onProfileChanged?.(nextProfile);
    return token;
  }

  async function handleGoogleSignIn() {
    setBusy(true);
    setStatus(null);
    try {
      const { profile: nextProfile } = await signInWithGoogle();
      setProfile(nextProfile);
      onProfileChanged?.(nextProfile);
      setStatus({ text: `Signed in as ${nextProfile.email}.`, tone: 'ok' });
    } catch (e: any) {
      setStatus({ text: e?.message || 'Google Sign-In failed.', tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDrivePush() {
    setBusy(true);
    setStatus(null);
    try {
      const token = await ensureToken();
      const { syncedAt } = await pushProgressToDrive(token, savedBlocks);
      setLastSync(syncedAt);
      setStatus({ text: 'Progress saved to your Google Drive (ITZ2_MCCQE_Sync/progress.json).', tone: 'ok' });
    } catch (e: any) {
      setStatus({ text: e?.message || 'Could not save to Google Drive.', tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  async function handleDrivePull() {
    setBusy(true);
    setStatus(null);
    try {
      const token = await ensureToken();
      const res = await pullProgressFromDrive(token);
      if (!res.found) {
        setStatus({ text: 'No backup found in Google Drive yet. Click Save to Drive first.', tone: 'err' });
        return;
      }
      setLastSync(res.syncedAt);
      onRestored(res.restoredBlocks);
      setStatus({ text: 'Loaded latest progress from your Google Drive.', tone: 'ok' });
    } catch (e: any) {
      setStatus({ text: e?.message || 'Could not load from Google Drive.', tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  function handleSignOut() {
    signOutGoogle();
    setProfile(null);
    onProfileChanged?.(null);
    setStatus({ text: 'Signed out. Your local progress is still saved on this device.', tone: 'ok' });
  }

  async function handleExportBackup() {
    setBusy(true);
    setStatus(null);
    try {
      const serverData = await fetch('/api/backup/export').then((r) => r.json());
      let deckOpts = {};
      try {
        deckOpts = JSON.parse(localStorage.getItem(DECK_OPTS_KEY) || '{}');
      } catch {}
      const payload = {
        app: 'ITZ2_MCCQE',
        exportedAt: new Date().toISOString(),
        server: serverData,
        local: { savedBlocks, deckOpts },
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `itz2-mccqe-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatus({ text: 'Backup downloaded cleanly.', tone: 'ok' });
    } catch {
      setStatus({ text: 'Could not export backup right now.', tone: 'err' });
    } finally {
      setBusy(false);
    }
  }

  async function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const parsed = JSON.parse(await file.text());
      const serverPart = parsed.server || parsed;
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(serverPart),
      });
      if (!res.ok) throw new Error('Restore failed');

      let restoredBlocks: SavedBlock[] | undefined;
      if (parsed.local?.savedBlocks && Array.isArray(parsed.local.savedBlocks)) {
        try {
          localStorage.setItem(BLOCKS_KEY, JSON.stringify(parsed.local.savedBlocks));
        } catch {}
        restoredBlocks = parsed.local.savedBlocks;
      }
      if (parsed.local?.deckOpts && typeof parsed.local.deckOpts === 'object') {
        try {
          localStorage.setItem(DECK_OPTS_KEY, JSON.stringify(parsed.local.deckOpts));
        } catch {}
      }
      onRestored(restoredBlocks);
      setStatus({ text: 'Backup restored and synced.', tone: 'ok' });
    } catch {
      setStatus({ text: 'Invalid backup file. Please select a JSON export from this app.', tone: 'err' });
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-3xl bg-white shadow-2xl border border-slate-200/80 overflow-hidden itz-animate-in">
        <div className="px-6 py-4 bg-gradient-to-r from-teal-50 to-sky-50 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            {profile?.picture ? (
              <img
                src={profile.picture}
                alt={profile.name}
                className="w-10 h-10 rounded-2xl object-cover shadow-sm shrink-0"
              />
            ) : (
              <span className="w-10 h-10 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <User className="w-5 h-5" />
              </span>
            )}
            <div className="min-w-0">
              <h3 className="font-display text-sm font-extrabold text-slate-900 truncate">
                {profile ? profile.name : 'Dhiren · Study Profile'}
              </h3>
              <p className="text-[11px] font-medium text-teal-700 inline-flex items-center gap-1 truncate">
                <HardDrive className="w-3 h-3 shrink-0" />
                {profile ? profile.email : 'Free Google Drive Sync + Local'}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl text-slate-400 hover:bg-white hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Stats */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-2xl bg-emerald-50/80 border border-emerald-100 p-3">
              <div className="font-display text-lg font-extrabold text-emerald-800 tabular-nums">{attemptCount}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">Attempts</div>
            </div>
            <div className="rounded-2xl bg-indigo-50/80 border border-indigo-100 p-3">
              <div className="font-display text-lg font-extrabold text-indigo-800 tabular-nums">{flashcardCount}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-600">Flashcards</div>
            </div>
            <div className="rounded-2xl bg-amber-50/80 border border-amber-100 p-3">
              <div className="font-display text-lg font-extrabold text-amber-800 tabular-nums">{savedBlocks.length}</div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-600">Blocks</div>
            </div>
          </div>

          {/* Google Drive Universal Sync Card */}
          <div className="rounded-2xl bg-sky-50/60 border border-sky-200/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-extrabold text-[#4A154B]">Google Drive Sync ($0)</div>
              {lastSync && (
                <span className="text-[10px] font-mono text-slate-500">
                  Last: {new Date(lastSync).toLocaleString()}
                </span>
              )}
            </div>

            {configLoaded && !hasClientId && (
              <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/70 rounded-xl p-2.5">
                Add <code>GOOGLE_CLIENT_ID</code> at runtime (or <code>VITE_GOOGLE_CLIENT_ID</code> at build time) to enable Google Sign-In.
              </p>
            )}

            {profile ? (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={handleDrivePush}
                    disabled={busy || !hasClientId}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#4A154B] hover:bg-[#3a0f3b] disabled:opacity-50 text-white text-xs font-bold transition"
                  >
                    <CloudUpload className="w-3.5 h-3.5" />
                    Save to Drive
                  </button>
                  <button
                    onClick={handleDrivePull}
                    disabled={busy || !hasClientId}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-sky-50 border border-sky-200 disabled:opacity-50 text-[#4A154B] text-xs font-bold transition"
                  >
                    <CloudDownload className="w-3.5 h-3.5" />
                    Load from Drive
                  </button>
                </div>
                <button
                  onClick={handleSignOut}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-[11px] font-semibold text-slate-500 hover:text-rose-600 transition"
                >
                  <LogOut className="w-3 h-3" />
                  Sign out of Google
                </button>
              </div>
            ) : (
              <button
                onClick={handleGoogleSignIn}
                disabled={busy || !hasClientId}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 disabled:opacity-50 text-slate-800 text-xs font-bold shadow-xs transition"
              >
                <span className="w-4 h-4 rounded-full bg-gradient-to-tr from-sky-500 via-emerald-400 to-amber-400 inline-block" />
                Sign in with Google
              </button>
            )}
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-100 p-3 text-[11px] text-slate-500 leading-relaxed flex items-start gap-2">
            {pendingSyncCount > 0 ? (
              <CloudOff className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
            )}
            <span>
              {pendingSyncCount > 0
                ? `${pendingSyncCount} offline item(s) queued to sync.`
                : 'Uses your own free Google Drive folder (ITZ2_MCCQE_Sync). Nothing else in your Drive is accessed.'}
            </span>
          </div>

          {status && (
            <div
              className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold border ${
                status.tone === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              {status.text}
            </div>
          )}

          {/* Offline Manual Backup Fallback */}
          <div className="grid grid-cols-2 gap-2.5 pt-1 border-t border-slate-100">
            <button
              onClick={handleExportBackup}
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200/70 disabled:opacity-50 text-slate-700 text-xs font-bold transition"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
            <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold cursor-pointer transition">
              <Upload className="w-3.5 h-3.5 text-teal-600" />
              Restore JSON
              <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={handleImportBackup} />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
