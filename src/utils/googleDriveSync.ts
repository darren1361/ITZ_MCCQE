import type { SavedBlock } from '../types';
import { BLOCKS_KEY } from './offlineSync';

export interface GoogleUserProfile {
  name: string;
  email: string;
  picture?: string;
}

const PROFILE_KEY = 'itz2_mccqe_google_profile_v1';
const LAST_SYNC_KEY = 'itz2_mccqe_last_drive_sync_v1';
const TOKEN_KEY = 'itz2_mccqe_google_token_v1';
const DECK_OPTS_KEY = 'itz2_mccqe_anki_deck_opts_v1';

const SYNC_FOLDER_NAME = 'ITZ2_MCCQE_Sync';
const SYNC_FILE_NAME = 'progress.json';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file openid email profile';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; expires_in?: number; error?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

let runtimeGoogleClientId = '';
let runtimeConfigPromise: Promise<string> | null = null;

function getBuildTimeGoogleClientId(): string {
  return String((import.meta as any).env?.VITE_GOOGLE_CLIENT_ID || '').trim();
}

export function getGoogleClientId(): string {
  return getBuildTimeGoogleClientId() || runtimeGoogleClientId;
}

export async function loadRuntimeConfig(): Promise<string> {
  const buildTime = getBuildTimeGoogleClientId();
  if (buildTime) return buildTime;
  if (runtimeGoogleClientId) return runtimeGoogleClientId;
  if (!runtimeConfigPromise) {
    runtimeConfigPromise = fetch('/api/config')
      .then((res) => (res.ok ? res.json() : { googleClientId: '' }))
      .then((data: any) => {
        runtimeGoogleClientId = String(data?.googleClientId || '').trim();
        return runtimeGoogleClientId;
      })
      .catch(() => {
        runtimeConfigPromise = null;
        return '';
      });
  }
  return runtimeConfigPromise;
}

export function loadSavedGoogleProfile(): GoogleUserProfile | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as GoogleUserProfile) : null;
  } catch {
    return null;
  }
}

export function loadLastDriveSync(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_KEY);
  } catch {
    return null;
  }
}

export function getActiveToken(): string | null {
  try {
    const raw = sessionStorage.getItem(TOKEN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { token: string; expiresAt: number };
    if (!parsed.token || Date.now() > parsed.expiresAt - 60_000) return null;
    return parsed.token;
  } catch {
    return null;
  }
}

function saveToken(token: string, expiresInSec = 3600) {
  try {
    sessionStorage.setItem(
      TOKEN_KEY,
      JSON.stringify({ token, expiresAt: Date.now() + expiresInSec * 1000 })
    );
  } catch {}
}

export function signOutGoogle(): void {
  const token = getActiveToken();
  if (token && window.google?.accounts?.oauth2?.revoke) {
    try {
      window.google.accounts.oauth2.revoke(token);
    } catch {}
  }
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(PROFILE_KEY);
  } catch {}
}

export async function signInWithGoogle(): Promise<{ token: string; profile: GoogleUserProfile }> {
  const clientId = getGoogleClientId() || (await loadRuntimeConfig());
  if (!clientId) {
    throw new Error('Set GOOGLE_CLIENT_ID (runtime) or VITE_GOOGLE_CLIENT_ID (build-time) first.');
  }
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Sign-In script is still loading. Please try again in a second.');
  }

  const tokenResp = await new Promise<{ access_token: string; expires_in?: number }>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error || 'Google sign-in was cancelled.'));
        } else {
          resolve({ access_token: resp.access_token, expires_in: resp.expires_in });
        }
      },
    });
    client.requestAccessToken({ prompt: loadSavedGoogleProfile() ? '' : 'consent' });
  });

  saveToken(tokenResp.access_token, tokenResp.expires_in || 3600);

  const infoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenResp.access_token}` },
  });
  if (!infoRes.ok) throw new Error('Signed in, but could not load your Google profile.');
  const info = (await infoRes.json()) as { name?: string; email?: string; picture?: string };
  const profile: GoogleUserProfile = {
    name: info.name || info.email || 'Google User',
    email: info.email || '',
    picture: info.picture,
  };
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {}
  return { token: tokenResp.access_token, profile };
}

async function driveJson(url: string, token: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.headers || {}) },
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Drive API error (${res.status}): ${txt.slice(0, 140)}`);
  }
  return res.json();
}

async function ensureSyncFolder(token: string): Promise<string> {
  const q = encodeURIComponent(
    `name='${SYNC_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const found = await driveJson(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
    token
  );
  if (found.files?.[0]?.id) return found.files[0].id as string;

  const created = await driveJson('https://www.googleapis.com/drive/v3/files', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: SYNC_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  });
  return created.id as string;
}

async function findSyncFileId(token: string, folderId: string): Promise<string | null> {
  const q = encodeURIComponent(
    `name='${SYNC_FILE_NAME}' and '${folderId}' in parents and trashed=false`
  );
  const found = await driveJson(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&spaces=drive`,
    token
  );
  return (found.files?.[0]?.id as string) || null;
}

function recordSyncTime(): string {
  const iso = new Date().toISOString();
  try {
    localStorage.setItem(LAST_SYNC_KEY, iso);
  } catch {}
  return iso;
}

export async function pushProgressToDrive(
  token: string,
  savedBlocks: SavedBlock[]
): Promise<{ syncedAt: string }> {
  const serverData = await fetch('/api/backup/export').then((r) => r.json());
  let deckOpts = {};
  try {
    deckOpts = JSON.parse(localStorage.getItem(DECK_OPTS_KEY) || '{}');
  } catch {}

  const jsonText = JSON.stringify({
    app: 'ITZ2_MCCQE',
    syncedAt: new Date().toISOString(),
    server: serverData,
    local: { savedBlocks, deckOpts },
  });

  const folderId = await ensureSyncFolder(token);
  const fileId = await findSyncFileId(token, folderId);

  if (fileId) {
    const res = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: jsonText,
      }
    );
    if (!res.ok) throw new Error(`Could not update Drive backup (${res.status}).`);
  } else {
    const boundary = 'itz2_mccqe_sync_boundary';
    const meta = JSON.stringify({ name: SYNC_FILE_NAME, parents: [folderId], mimeType: 'application/json' });
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n${jsonText}\r\n--${boundary}--`;
    const res = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    });
    if (!res.ok) throw new Error(`Could not create Drive backup (${res.status}).`);
  }
  return { syncedAt: recordSyncTime() };
}

export async function pullProgressFromDrive(
  token: string
): Promise<{ found: boolean; syncedAt: string; restoredBlocks?: SavedBlock[] }> {
  const folderId = await ensureSyncFolder(token);
  const fileId = await findSyncFileId(token, folderId);
  if (!fileId) return { found: false, syncedAt: '' };

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) throw new Error(`Could not download Drive backup (${res.status}).`);
  const parsed = await res.json();

  const restoreRes = await fetch('/api/backup/restore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(parsed.server || parsed),
  });
  if (!restoreRes.ok) throw new Error('Downloaded backup could not be restored.');

  let restoredBlocks: SavedBlock[] | undefined;
  if (Array.isArray(parsed.local?.savedBlocks)) {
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
  return { found: true, syncedAt: recordSyncTime(), restoredBlocks };
}
