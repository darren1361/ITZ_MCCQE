import type { SavedBlock } from '../types';

export const BLOCKS_KEY = 'itz2_mccqe_blocks_v1';
const PENDING_KEY = 'itz2_mccqe_pending_sync_v1';
const MAX_BLOCKS = 25;

export function cleanTextFromHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|tr|h[1-6])>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function loadSavedBlocks(): SavedBlock[] {
  try {
    const raw = localStorage.getItem(BLOCKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function upsertSavedBlock(block: SavedBlock): SavedBlock[] {
  const existing = loadSavedBlocks().filter((b) => b.id !== block.id);
  const next = [block, ...existing].slice(0, MAX_BLOCKS);
  try {
    localStorage.setItem(BLOCKS_KEY, JSON.stringify(next));
  } catch {
    // If localStorage is near quota (e.g., very large blocks), keep fewer recent blocks
    try {
      localStorage.setItem(BLOCKS_KEY, JSON.stringify(next.slice(0, 6)));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
  return next;
}

export function deleteSavedBlock(id: string): SavedBlock[] {
  const next = loadSavedBlocks().filter((b) => b.id !== id);
  try {
    localStorage.setItem(BLOCKS_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

interface PendingRequest {
  id: string;
  url: string;
  method: string;
  body: string;
  createdAt: string;
}

export function loadPendingSync(): PendingRequest[] {
  try {
    const raw = localStorage.getItem(PENDING_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingSync(list: PendingRequest[]) {
  try {
    localStorage.setItem(PENDING_KEY, JSON.stringify(list));
  } catch {}
}

export async function postWithOfflineQueue(url: string, payload: unknown): Promise<{ synced: boolean }> {
  const body = JSON.stringify(payload);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { synced: true };
  } catch {
    const queue = loadPendingSync();
    queue.push({
      id: `sync_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      url,
      method: 'POST',
      body,
      createdAt: new Date().toISOString(),
    });
    savePendingSync(queue);
    return { synced: false };
  }
}

export async function flushPendingSync(): Promise<{ flushed: number; remaining: number }> {
  const queue = loadPendingSync();
  if (!queue.length) return { flushed: 0, remaining: 0 };
  const remaining: PendingRequest[] = [];
  let flushed = 0;
  for (const item of queue) {
    try {
      const res = await fetch(item.url, {
        method: item.method,
        headers: { 'Content-Type': 'application/json' },
        body: item.body,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      flushed += 1;
    } catch {
      remaining.push(item);
    }
  }
  savePendingSync(remaining);
  return { flushed, remaining: remaining.length };
}
