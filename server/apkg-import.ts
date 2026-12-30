/**
 * Real Anki `.apkg` importer modeled after Anki / AnkiDroid format:
 *  - Supports `collection.anki21` & `collection.anki2`
 *  - Detects `collection.anki21b` (zstd) with clear export guidance
 *  - Reads real field names from `col.models` JSON (legacy) or `notetypes` + `fields` tables (modern)
 *  - Filters out UUID / Note ID / metadata fields so garbage never leaks into card text
 *  - Extracts embedded media (images + audio) via the `.apkg` `media` manifest into `data/anki-media/`
 *  - Preserves safe rich HTML (bullets, bold, italics, tables, line breaks, images, audio)
 *  - Renders Anki Cloze properly: active cloze -> `[hint or ...]`, inactive clozes -> visible text,
 *    answer side -> highlighted `.anki-cloze-ans` span
 */
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import unzipper from 'unzipper';
import { DatabaseSync } from 'node:sqlite';
import type { FlashcardRecord } from './store';

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), 'data'));
export const ANKI_MEDIA_DIR = path.join(DATA_DIR, 'anki-media');

const UUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const SKIP_FIELD_NAME_RE =
  /^(uuid|guid|note\s*id|nid|cid|card\s*id|one[\s-]*by[\s-]*one|ankihub|sort\s*order|deck|tags?|timestamp|modified|added|hidden|metadata|source\s*id)$/i;

function isUuidOnly(raw: string): boolean {
  const plain = raw.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim();
  if (!plain) return true;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(plain);
}

function sanitizeCardHtml(raw: string, mediaMap?: Map<string, string>): string {
  if (!raw) return '';
  let html = raw
    // Remove scripts, styles, iframes, and HTML comments
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    // Strip inline event handlers
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    // Strip standalone UUIDs that some decks inject
    .replace(UUID_RE, '')
    // Strip noisy font declarations that hurt readability
    .replace(/font-family\s*:[^;"']*;?/gi, '')
    .replace(/font-size\s*:[^;"']*;?/gi, '')
    .replace(/color\s*:\s*(?:#000000|#000|black|rgb\(0,\s*0,\s*0\))\s*;?/gi, '');

  // Rewrite [sound:file.mp3] -> playable HTML5 audio player
  html = html.replace(/\[sound:([^\]]+)\]/gi, (_m, rawFile) => {
    const file = String(rawFile || '').trim();
    if (!file) return '';
    const safeName = mediaMap?.get(file) || file;
    const url = `/api/flashcards/media/${encodeURIComponent(safeName)}`;
    return `<div class="anki-audio-wrap"><audio controls preload="metadata" src="${url}"></audio><span class="anki-audio-label">${escapeHtml(file)}</span></div>`;
  });

  // Rewrite <img src="file.png"> -> /api/flashcards/media/file.png
  html = html.replace(/<img\b([^>]*?)src\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))([^>]*?)>/gi, (_m, pre, s1, s2, s3, post) => {
    const orig = (s1 || s2 || s3 || '').trim();
    if (!orig || orig.startsWith('http://') || orig.startsWith('https://') || orig.startsWith('data:')) {
      return `<img${pre}src="${orig}" loading="lazy"${post}>`;
    }
    const safeName = mediaMap?.get(orig) || orig;
    return `<img src="/api/flashcards/media/${encodeURIComponent(safeName)}" loading="lazy" alt="">`;
  });

  // Strip useless empty "Pause audio by hitting..." Anki desktop hotkey hints
  html = html.replace(/Pause audio by hitting\s*["'“”]?[0-9a-zA-Z]+["'“”]?\s*/gi, '');

  // Collapse excessive blank line breaks
  html = html
    .replace(/(<br\s*\/?>\s*){3,}/gi, '<br><br>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return html;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function hasVisibleContent(html: string): boolean {
  if (!html) return false;
  if (/<img\b|<audio\b/i.test(html)) return true;
  const text = html.replace(/<[^>]+>/g, '').replace(/&nbsp;/gi, ' ').trim();
  return text.length > 0;
}

/**
 * Render Anki cloze string for a specific cloze ordinal (default `1`).
 * Matches Anki / AnkiDroid behavior:
 *  - Active cloze (`{{c1::ans::hint}}`): front shows `[hint]` or `[...]`, back highlights `ans`.
 *  - Other clozes (`{{c2::ans}}`): plain visible text on both sides!
 */
function renderCloze(raw: string, ord: number): { front: string; back: string } {
  const clozeRe = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/gi;
  const target = Math.max(1, ord);

  const front = raw.replace(clozeRe, (_m, numStr, ans, hint) => {
    const n = Number(numStr);
    if (n === target) {
      const h = hint ? String(hint).trim() : '...';
      return `<span class="anki-cloze-blank">[${h}]</span>`;
    }
    return String(ans);
  });

  const back = raw.replace(clozeRe, (_m, numStr, ans) => {
    const n = Number(numStr);
    if (n === target) {
      return `<span class="anki-cloze-ans">${String(ans)}</span>`;
    }
    return String(ans);
  });

  return { front, back };
}

interface ModelMeta {
  name: string;
  isCloze: boolean;
  fields: string[];
}

function loadModels(db: DatabaseSync): Map<string, ModelMeta> {
  const map = new Map<string, ModelMeta>();

  // Modern Anki 2.1.50+ schema: `notetypes` + `fields`
  try {
    const hasNt = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='notetypes'")
      .get() as { name?: string } | undefined;
    if (hasNt?.name) {
      const nts = db.prepare('SELECT id, name, config FROM notetypes').all() as Array<{
        id: number | bigint;
        name: string;
        config?: Uint8Array | Buffer;
      }>;
      const fldStmt = db.prepare('SELECT ord, name FROM fields WHERE ntid = ? ORDER BY ord ASC');
      for (const nt of nts) {
        const fRows = fldStmt.all(nt.id) as Array<{ ord: number; name: string }>;
        const name = String(nt.name || '');
        map.set(String(nt.id), {
          name,
          isCloze: /cloze/i.test(name),
          fields: fRows.map((f) => String(f.name || '')),
        });
      }
      if (map.size > 0) return map;
    }
  } catch {
    // Fall back to col.models JSON below
  }

  // Classic Anki schema: `col.models` JSON
  try {
    const colRow = db.prepare('SELECT models FROM col LIMIT 1').get() as { models?: string } | undefined;
    if (colRow?.models) {
      const parsed = JSON.parse(colRow.models) as Record<
        string,
        { name?: string; type?: number; flds?: Array<{ name?: string; ord?: number }> }
      >;
      for (const [id, m] of Object.entries(parsed)) {
        const flds = (m.flds || [])
          .slice()
          .sort((a, b) => (a.ord || 0) - (b.ord || 0))
          .map((f) => String(f.name || ''));
        map.set(id, {
          name: String(m.name || ''),
          isCloze: m.type === 1 || /cloze/i.test(String(m.name || '')),
          fields: flds,
        });
      }
    }
  } catch {
    // No model metadata available
  }

  return map;
}

function buildFieldListHtml(
  rawFields: string[],
  fieldNames: string[],
  startIdx: number,
  mediaMap: Map<string, string>
): string {
  const blocks: string[] = [];
  for (let i = startIdx; i < rawFields.length; i++) {
    const name = (fieldNames[i] || '').trim();
    if (name && SKIP_FIELD_NAME_RE.test(name)) continue;
    const raw = rawFields[i] || '';
    if (!raw || isUuidOnly(raw)) continue;
    const clean = sanitizeCardHtml(raw, mediaMap);
    if (!hasVisibleContent(clean)) continue;
    // Label secondary fields cleanly when they have a meaningful name (e.g., Extra, Pathophysiology)
    const showLabel =
      name &&
      !/^(back|answer|front|question|text|field\s*\d*)$/i.test(name) &&
      rawFields.length > 2;
    blocks.push(
      showLabel
        ? `<div class="anki-extra-block"><div class="anki-extra-label">${escapeHtml(name)}</div><div class="anki-extra-body">${clean}</div></div>`
        : `<div class="anki-extra-body">${clean}</div>`
    );
  }
  return blocks.join('');
}

export interface ApkgImportResult {
  cards: FlashcardRecord[];
  decks: string[];
  skipped: number;
  mediaCount: number;
  dbVariant: string;
}

export async function parseApkgBuffer(
  buf: Buffer,
  fallbackDeckName = 'Imported Anki Deck'
): Promise<ApkgImportResult> {
  if (!buf || buf.length < 22) {
    throw new Error('The uploaded file is empty or not a valid .apkg archive.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'itz2-apkg-'));
  let db: DatabaseSync | null = null;

  try {
    const zip = await unzipper.Open.buffer(buf);
    const entry21 = zip.files.find((f) => f.path.toLowerCase() === 'collection.anki21');
    const entry20 = zip.files.find((f) => f.path.toLowerCase() === 'collection.anki2');
    const entry21b = zip.files.find((f) => f.path.toLowerCase() === 'collection.anki21b');

    const chosen = entry21 || entry20;
    if (!chosen) {
      if (entry21b) {
        throw new Error(
          'This .apkg uses Anki 2.1.50+ zstd compression (collection.anki21b). In Anki: File → Export → check "Support older Anki versions" and re-upload.'
        );
      }
      throw new Error('No collection.anki2 or collection.anki21 database found inside this .apkg file.');
    }

    // 1. Extract embedded media (images + audio) referenced by the deck
    const mediaMap = new Map<string, string>();
    let mediaCount = 0;
    const mediaManifestEntry = zip.files.find((f) => f.path === 'media');
    if (mediaManifestEntry) {
      try {
        const manifestRaw = (await mediaManifestEntry.buffer()).toString('utf8');
        const manifest = JSON.parse(manifestRaw) as Record<string, string>;
        fs.mkdirSync(ANKI_MEDIA_DIR, { recursive: true });
        const fileByPath = new Map(zip.files.map((f) => [f.path, f]));

        for (const [zipKey, origName] of Object.entries(manifest)) {
          const entry = fileByPath.get(zipKey);
          if (!entry) continue;
          const safeBase = path.basename(String(origName)).replace(/[^\w.\-() ]+/g, '_');
          if (!safeBase) continue;
          const destPath = path.join(ANKI_MEDIA_DIR, safeBase);
          if (!fs.existsSync(destPath)) {
            const bytes = await entry.buffer();
            fs.writeFileSync(destPath, bytes);
            mediaCount += 1;
          }
          mediaMap.set(String(origName), safeBase);
        }
      } catch {
        // Non-fatal: continue importing text cards if media manifest is malformed
      }
    }

    // 2. Open SQLite database
    const dbPath = path.join(tmpDir, path.basename(chosen.path));
    fs.writeFileSync(dbPath, await chosen.buffer());
    db = new DatabaseSync(dbPath, { readOnly: true });

    // 3. Build deck map (modern `decks` table OR legacy `col.decks` JSON)
    const deckMap = new Map<string, string>();
    try {
      const tableCheck = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='decks'")
        .get() as { name?: string } | undefined;
      if (tableCheck?.name) {
        const rows = db.prepare('SELECT id, name FROM decks').all() as Array<{
          id: number | bigint;
          name: string;
        }>;
        for (const r of rows) {
          const cleanName = String(r.name || '').replace(/\x1f/g, '::').trim();
          if (cleanName) deckMap.set(String(r.id), cleanName);
        }
      }
    } catch {}

    if (deckMap.size === 0) {
      try {
        const colRow = db.prepare('SELECT decks FROM col LIMIT 1').get() as { decks?: string } | undefined;
        if (colRow?.decks) {
          const parsed = JSON.parse(colRow.decks) as Record<string, { name?: string }>;
          for (const [id, info] of Object.entries(parsed)) {
            if (info?.name) deckMap.set(id, String(info.name).replace(/\x1f/g, '::').trim());
          }
        }
      } catch {}
    }

    // 4. Load note-type field names so we skip UUID / metadata garbage
    const models = loadModels(db);

    // 5. Read cards joined with notes (including `c.ord` for cloze index & `n.mid` for field names)
    const rows = db
      .prepare(
        `SELECT c.id AS cid, c.did AS did, c.ord AS ord, c.ivl AS ivl, c.factor AS factor, c.reps AS reps,
                n.id AS nid, n.mid AS mid, n.flds AS flds
         FROM cards c
         JOIN notes n ON c.nid = n.id`
      )
      .all() as Array<{
      cid: number | bigint;
      did: number | bigint;
      ord: number;
      ivl: number;
      factor: number;
      reps: number;
      nid: number | bigint;
      mid: number | bigint;
      flds: string;
    }>;

    const nowIso = new Date().toISOString();
    const cards: FlashcardRecord[] = [];
    const seenCardKeys = new Set<string>();
    const deckSet = new Set<string>();
    let skipped = 0;

    for (const row of rows) {
      const rawFields = String(row.flds || '').split('\x1f');
      const model = models.get(String(row.mid));
      const fieldNames = model?.fields || [];
      const deckNameRaw = deckMap.get(String(row.did)) || fallbackDeckName;
      const deckName = deckNameRaw === 'Default' ? fallbackDeckName : deckNameRaw;

      const isClozeNote = Boolean(model?.isCloze) || /\{\{c\d+::/i.test(rawFields[0] || '');
      const cardOrd = isClozeNote ? Math.max(0, Number(row.ord) || 0) + 1 : 0;
      const dedupeKey = `${row.nid}::${cardOrd}`;
      if (seenCardKeys.has(dedupeKey)) {
        skipped += 1;
        continue;
      }
      seenCardKeys.add(dedupeKey);

      let frontHtml = '';
      let backHtml = '';

      if (isClozeNote && /\{\{c\d+::/i.test(rawFields[0] || '')) {
        const rendered = renderCloze(rawFields[0] || '', cardOrd);
        frontHtml = sanitizeCardHtml(rendered.front, mediaMap);
        const answerMain = sanitizeCardHtml(rendered.back, mediaMap);
        const extras = buildFieldListHtml(rawFields, fieldNames, 1, mediaMap);
        backHtml = extras ? `${answerMain}${extras}` : answerMain;
      } else {
        frontHtml = sanitizeCardHtml(rawFields[0] || '', mediaMap);
        backHtml = buildFieldListHtml(rawFields, fieldNames, 1, mediaMap);
      }

      if (!hasVisibleContent(frontHtml) || !hasVisibleContent(backHtml)) {
        skipped += 1;
        continue;
      }

      const ivlDays = Math.max(0, Number(row.ivl) || 0);
      const ease = row.factor && row.factor > 1000 ? Number((row.factor / 1000).toFixed(2)) : 2.5;
      deckSet.add(deckName);

      cards.push({
        id: `apkg_${Date.now()}_${cards.length}_${String(row.cid).slice(-4)}`,
        key: `anki::${dedupeKey}`,
        deck: deckName,
        front: frontHtml.slice(0, 8000),
        back: backHtml.slice(0, 12000),
        intervalDays: ivlDays,
        ease: Math.max(1.3, ease),
        reps: Math.max(0, Number(row.reps) || 0),
        dueAt: nowIso,
        createdAt: nowIso,
      });
    }

    return {
      cards,
      decks: Array.from(deckSet).sort(),
      skipped,
      mediaCount,
      dbVariant: path.basename(chosen.path),
    };
  } finally {
    try {
      db?.close();
    } catch {}
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
}
