import React, { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import {
  getGoogleClientId,
  loadRuntimeConfig,
  pullProgressFromDrive,
  signInWithGoogle,
  type GoogleUserProfile,
} from '../utils/googleDriveSync';
import type { SavedBlock } from '../types';

interface Props {
  onSignedIn: (profile: GoogleUserProfile, restoredBlocks?: SavedBlock[]) => void;
  onContinueLocal: () => void;
}

export default function LoginLanding({ onSignedIn, onContinueLocal }: Props) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [clientId, setClientId] = useState(() => getGoogleClientId());
  const [configLoaded, setConfigLoaded] = useState(() => Boolean(getGoogleClientId()));
  const hasClientId = Boolean(clientId);

  useEffect(() => {
    if (hasClientId) return;
    let active = true;
    loadRuntimeConfig().then((id) => {
      if (!active) return;
      if (id) setClientId(id);
      setConfigLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [hasClientId]);

  async function handleGoogleLogin() {
    setBusy(true);
    setError('');
    setStatus('Opening Google Sign-In...');
    try {
      const { token, profile } = await signInWithGoogle();
      setStatus('Checking your Google Drive backup...');
      let restoredBlocks: SavedBlock[] | undefined;
      try {
        const pull = await pullProgressFromDrive(token);
        if (pull.found) {
          restoredBlocks = pull.restoredBlocks;
          setStatus('Synced! Launching your workspace...');
        }
      } catch {
        // Non-fatal: still let user enter with local data
      }
      onSignedIn(profile, restoredBlocks);
    } catch (e: any) {
      setError(e?.message || 'Google Sign-In failed. You can also continue locally.');
      setStatus('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="min-h-screen w-full relative overflow-hidden flex items-center justify-center px-6 py-12"
      style={{
        background:
          'radial-gradient(circle at 50% 38%, #632066 0%, #4A154B 48%, #2E0C30 100%)',
      }}
    >
      {/* Subtle whisper-faint gold ECG line across background */}
      <svg
        className="absolute inset-x-0 top-1/2 -translate-y-1/2 w-full h-40 opacity-[0.14] pointer-events-none"
        viewBox="0 0 1200 160"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d="M0 82 L410 82 L435 82 L452 52 L470 112 L492 22 L514 134 L532 70 L550 82 L760 82 L782 64 L802 98 L822 82 L1200 82"
          stroke="#F5A623"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>

      {/* Soft ambient teal & gold glow behind card */}
      <div
        className="absolute w-[480px] h-[480px] rounded-full blur-[120px] opacity-20 pointer-events-none"
        style={{ backgroundColor: '#14B8A6', top: '12%', left: '18%' }}
      />
      <div
        className="absolute w-[380px] h-[380px] rounded-full blur-[110px] opacity-15 pointer-events-none"
        style={{ backgroundColor: '#F5A623', bottom: '10%', right: '18%' }}
      />

      {/* Single centered premium sign-in card */}
      <main className="relative z-10 w-full max-w-[390px] rounded-[24px] bg-white px-8 py-10 sm:px-10 sm:py-11 shadow-[0_28px_70px_-18px_rgba(18,4,20,0.55)] ring-1 ring-white/20">
        <div className="flex flex-col items-center text-center">
          <div className="w-[76px] h-[76px] mb-5 drop-shadow-[0_10px_22px_rgba(74,21,75,0.28)]">
            <img
              src="/logo.png"
              alt="In The Zone"
              className="w-full h-full object-contain"
            />
          </div>

          <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#14B8A6] mb-1.5">
            MCCQE Part I
          </span>

          <h1 className="font-display text-[28px] font-extrabold tracking-tight text-[#4A154B] leading-tight">
            In The Zone
          </h1>

          <p className="mt-2.5 text-[13.5px] leading-relaxed text-slate-500 max-w-[260px]">
            Focused exam prep, synced privately to your Google Drive.
          </p>
        </div>

        <div className="mt-8 space-y-3">
          {configLoaded && !hasClientId && (
            <div className="rounded-xl bg-[#FBBF24]/15 border border-[#F5A623]/35 px-3.5 py-2.5 text-[11.5px] leading-snug text-[#6b4400] text-center">
              Google Sign-In isn&apos;t configured yet. Continue locally or add{' '}
              <code>GOOGLE_CLIENT_ID</code> (or <code>VITE_GOOGLE_CLIENT_ID</code>).
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-[#EF4444]/10 border border-[#EF4444]/25 px-3.5 py-2.5 text-xs font-medium text-[#b91c1c] text-center">
              {error}
            </div>
          )}

          {status && !error && (
            <div className="rounded-xl bg-[#14B8A6]/10 border border-[#14B8A6]/25 px-3.5 py-2.5 text-xs font-semibold text-[#0f766e] flex items-center justify-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              <span>{status}</span>
            </div>
          )}

          <button
            onClick={handleGoogleLogin}
            disabled={busy || !hasClientId}
            className="w-full h-12 rounded-[12px] bg-[#14B8A6] hover:bg-[#0d9488] active:scale-[0.99] disabled:opacity-45 text-white font-display text-[14px] font-bold shadow-[0_6px_18px_-6px_rgba(20,184,166,0.55)] transition inline-flex items-center justify-center gap-2.5 cursor-pointer disabled:cursor-not-allowed"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.5 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.56-5.17 3.56-8.83z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
                  />
                </svg>
              </span>
            )}
            Continue with Google
          </button>

          <button
            onClick={onContinueLocal}
            disabled={busy}
            className="w-full h-11 rounded-[12px] border border-[#4A154B]/20 text-[#4A154B] hover:bg-[#4A154B]/[0.04] active:scale-[0.99] text-[13px] font-semibold transition cursor-pointer"
          >
            Continue Locally
          </button>
        </div>

        <div className="mt-7 pt-5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
          <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
          <span>Private Drive folder only · Free</span>
        </div>
      </main>
    </div>
  );
}
