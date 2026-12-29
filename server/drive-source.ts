/**
 * Google Drive-streamed + local SQLite QBank engine for ITZ2_MCCQE.
 * Supports both v2-gcm (AES-256-GCM) and legacy (AES-128-CBC) encrypted content
 * and AES-128-CBC encrypted media files.
 */
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as crypto from 'crypto';
import * as zlib from 'zlib';
import unzipper from 'unzipper';

const LEGACY_IV = Buffer.from([17, 115, 105, 102, 103, 104, 111, 107, 108, 122, 120, 119, 118, 98, 110, 109]);

const DEFAULT_LEGACY_PASS = 'hs;d,hghdk[;ak';
const DEFAULT_GCM_SECRET = 'YHYZYNVLBEKPQCGDWFNPDAAIO';

function getLegacyPass(): string {
  return process.env.QBANK_LEGACY_PASS || DEFAULT_LEGACY_PASS;
}

function getGcmKey(): Buffer {
  const secret = process.env.QBANK_GCM_SECRET || DEFAULT_GCM_SECRET;
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function decryptContent(data: string | null | undefined, qid: number | string): string {
  if (data == null || data === '') return '';
  const raw = String(data);
  if (/^\s*</.test(raw)) return raw;
  try {
    if (raw.startsWith('v2:')) {
      const gcmKey = getGcmKey();
      if (!gcmKey) return '';
      const b = Buffer.from(raw.slice(3), 'base64');
      if (b[0] !== 2) return '';
      const flags = b[1];
      const nonce = b.subarray(2, 14);
      const tag = b.subarray(b.length - 16);
      const ct = b.subarray(14, b.length - 16);
      const d = crypto.createDecipheriv('aes-256-gcm', gcmKey, nonce) as crypto.DecipherGCM;
      d.setAuthTag(tag);
      d.setAAD(Buffer.from(`${qid}|128`, 'utf8'));
      let o = Buffer.concat([d.update(ct), d.final()]);
      if (flags & 1) o = zlib.gunzipSync(o);
      return o.toString('utf8');
    }
    const pass = getLegacyPass();
    if (!pass) return '';
    let salt = String(qid);
    while (salt.length < 8) salt += ' ';
    const key = crypto.pbkdf2Sync(pass, Buffer.from(salt, 'utf8'), 19, 16, 'sha1');
    const d = crypto.createDecipheriv('aes-128-cbc', key, LEGACY_IV);
    let o = Buffer.concat([d.update(Buffer.from(raw, 'base64')), d.final()]);
    if (o[0] === 0x1f && o[1] === 0x8b) o = zlib.gunzipSync(o);
    return o.toString('utf8');
  } catch {
    return '';
  }
}

export function decryptMedia(buf: Buffer, filename: string): Buffer {
  const pass = getLegacyPass();
  if (!pass) return buf;
  let salt = filename;
  while (salt.length < 8) salt += ' ';
  try {
    const key = crypto.pbkdf2Sync(pass, Buffer.from(salt, 'utf8'), 19, 16, 'sha1');
    const d = crypto.createDecipheriv('aes-128-cbc', key, LEGACY_IV);
    return Buffer.concat([d.update(buf), d.final()]);
  } catch {
    return buf;
  }
}

export interface DriveBankDef {
  name: string;
  exam?: string;
  group?: 'core' | 'mcc_official';
  questionCount?: number;
  driveSqliteId: string;
  driveMediaZipId?: string;
}

export const LOCAL_BANK_PATHS: Record<string, { dbPath: string; mediaDir: string }> = {
  amboss_mccqe1_2026: {
    dbPath: 'resources/Amboss - MCCQE2026/ambossqb-MCCQE2026.db',
    mediaDir: 'resources/Amboss - MCCQE2026/media-E',
  },
  amboss_mccqe_2026: {
    dbPath: 'resources/Amboss-0A0eRi2026/ambossqb-0A0eRi2026.db',
    mediaDir: 'resources/Amboss-0A0eRi2026/media-E',
  },
  aceqbank_2026: {
    dbPath: 'resources/aceqbank-2026/aceqbank-2026.db',
    mediaDir: 'resources/aceqbank-2026/media-E',
  },
  cqb_mccqe1_2026: {
    dbPath: 'resources/cqb-mccque1-2026/cqb-mccque1-2026.db',
    mediaDir: 'resources/cqb-mccque1-2026/media-E',
  },
  mcc_mcq_425c_2026: {
    dbPath: 'resources/mcc-mcq-425C-2026/mcc-mcq-425C-2026.db',
    mediaDir: 'resources/mcc-mcq-425C-2026/media-E',
  },
  mcc_mcq_425a_2025: {
    dbPath: 'resources/mcc-mcq-425A-2025/mcc-mcq-425A-2025.db',
    mediaDir: 'resources/mcc-mcq-425A-2025/media-E',
  },
  mcc_mcq_424b_2025: {
    dbPath: 'resources/mcc-mcq-424B-2025/mcc-mcq-424B-2025.db',
    mediaDir: 'resources/mcc-mcq-424B-2025/media-E',
  },
  mcc_mcq_324b_2025: {
    dbPath: 'resources/mcc-mcq-324B-2025/mcc-mcq-324B-2025.db',
    mediaDir: 'resources/mcc-mcq-324B-2025/media-E',
  },
};

const CONFIG_PATH = path.join(process.cwd(), 'qbank-banks.json');
const CACHE_DIR = path.join(os.tmpdir(), 'itz2-mccqe-drive-cache');

export function loadBankConfig(): Record<string, DriveBankDef> {
  try {
    const raw = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
    return Object.fromEntries(Object.entries(raw).filter(([k]) => !k.startsWith('_'))) as Record<string, DriveBankDef>;
  } catch {
    return {};
  }
}

export function listBanks() {
  const cfg = loadBankConfig();
  return Object.entries(cfg).map(([id, def]) => {
    const local = LOCAL_BANK_PATHS[id];
    const hasLocal = Boolean(local && fs.existsSync(path.join(process.cwd(), local.dbPath)));
    const hasDrive = Boolean(def.driveSqliteId);
    return {
      id,
      name: def.name,
      exam: def.exam || 'MCCQE I',
      group: def.group || 'core',
      questionCount: def.questionCount || 0,
      hasLocal,
      hasDrive,
      ready: hasLocal || hasDrive,
    };
  });
}

let _driveTok: { token: string; exp: number } | null = null;
async function getDriveToken(): Promise<string | null> {
  if (process.env.GDRIVE_ACCESS_TOKEN) return process.env.GDRIVE_ACCESS_TOKEN;
  if (_driveTok && Date.now() < _driveTok.exp - 60000) return _driveTok.token;
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/drive.readonly',
      { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(3000) }
    );
    if (!res.ok) return null;
    const j: any = await res.json();
    _driveTok = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
    return _driveTok.token;
  } catch {
    return null;
  }
}

async function driveDownload(fileId: string, destPath: string): Promise<void> {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 0) return;
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const token = await getDriveToken();
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  let res: Response;
  if (token) {
    res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } else if (apiKey) {
    res = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&key=${apiKey}`);
  } else {
    res = await fetch(`https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`);
  }
  if (!res.ok) throw new Error(`Drive download failed (${res.status}) for ${fileId}`);
  const tmp = `${destPath}.part`;
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(tmp, buf);
  fs.renameSync(tmp, destPath);
}

const _dbHandles = new Map<string, DatabaseSync>();

async function getDb(qbankId: string): Promise<DatabaseSync> {
  const existing = _dbHandles.get(qbankId);
  if (existing) return existing;

  const local = LOCAL_BANK_PATHS[qbankId];
  if (local) {
    const abs = path.join(process.cwd(), local.dbPath);
    if (fs.existsSync(abs)) {
      const db = new DatabaseSync(abs, { readOnly: true });
      _dbHandles.set(qbankId, db);
      return db;
    }
  }

  const def = loadBankConfig()[qbankId];
  if (!def?.driveSqliteId) {
    throw new Error(`Bank "${qbankId}" is not available locally and has no driveSqliteId configured.`);
  }
  const dest = path.join(CACHE_DIR, `${qbankId}.db`);
  await driveDownload(def.driveSqliteId, dest);
  const db = new DatabaseSync(dest, { readOnly: true });
  _dbHandles.set(qbankId, db);
  return db;
}

function pickCol(db: DatabaseSync, table: string, candidates: string[]): string {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all().map((c: any) => String(c.name));
  for (const c of candidates) {
    const match = cols.find((x) => x.toLowerCase() === c.toLowerCase());
    if (match) return match;
  }
  return candidates[0];
}

function rewriteMedia(html: string, qbankId: string): string {
  if (!html) return '';
  const api = `/api/qbank/media/${encodeURIComponent(qbankId)}`;
  return html.replace(/(<[^>]+?\ssrc=)["']([^"']+)["']/gi, (m, pre, url) => {
    if (/^(https?:|data:|\/api\/|#)/i.test(url)) return m;
    const rawFile = (String(url).split(/[/\\]/).pop() || '').split('?')[0].split('#')[0];
    if (!rawFile) return m;
    let decoded = rawFile;
    try {
      decoded = decodeURIComponent(rawFile);
    } catch {}
    return `${pre}"${api}/${encodeURIComponent(decoded)}"`;
  });
}

export async function getTaxonomy(qbankId: string) {
  const db = await getDb(qbankId);
  const subjName = pickCol(db, 'Subjects', ['name', 'Name']);
  const sysName = pickCol(db, 'Systems', ['name', 'Name']);
  const subjects = db
    .prepare(`SELECT id, "${subjName}" AS name, count FROM Subjects ORDER BY "${subjName}" ASC`)
    .all() as Array<{ id: number; name: string; count: number }>;
  const systems = db
    .prepare(`SELECT id, "${sysName}" AS name, count FROM Systems ORDER BY "${sysName}" ASC`)
    .all() as Array<{ id: number; name: string; count: number }>;
  return { subjects, systems };
}

export async function fetchQuestions(
  qbankId: string,
  opts: { subjectId?: number; systemId?: number; limit?: number; offset?: number } = {}
) {
  const db = await getDb(qbankId);
  const limit = Math.min(Math.max(Number(opts.limit) || 20, 1), 120);
  const offset = Math.max(Number(opts.offset) || 0, 0);

  const clauses: string[] = [];
  const params: any[] = [];
  if (opts.subjectId) {
    clauses.push("(',' || COALESCE(subId, '') || ',') LIKE ?");
    params.push(`%,${opts.subjectId},%`);
  }
  if (opts.systemId) {
    clauses.push("(',' || COALESCE(sysId, '') || ',') LIKE ?");
    params.push(`%,${opts.systemId},%`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const totalRow = db.prepare(`SELECT COUNT(*) AS c FROM Questions ${where}`).get(...params) as { c: number };
  const rows = db
    .prepare(`SELECT * FROM Questions ${where} ORDER BY id ASC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as any[];

  const subjNameCol = pickCol(db, 'Subjects', ['name', 'Name']);
  const sysNameCol = pickCol(db, 'Systems', ['name', 'Name']);
  const subjMap = new Map<string, string>();
  for (const s of db.prepare(`SELECT id, "${subjNameCol}" AS name FROM Subjects`).all() as any[]) {
    subjMap.set(String(s.id).trim(), String(s.name));
  }
  const sysMap = new Map<string, string>();
  for (const s of db.prepare(`SELECT id, "${sysNameCol}" AS name FROM Systems`).all() as any[]) {
    sysMap.set(String(s.id).trim(), String(s.name));
  }

  const mapIds = (raw: any, map: Map<string, string>, fallback: string): string => {
    const parts = String(raw ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const names = parts.map((id) => map.get(id)).filter((n): n is string => Boolean(n));
    return names.length ? names.join(', ') : fallback;
  };

  const getAnswers = db.prepare(
    'SELECT id, answerId, answerText, correctPercentage FROM Answers WHERE qId = ? ORDER BY answerId ASC, id ASC'
  );
  const questions = rows.map((row) => {
    const qid = Number(row.id);
    const corrSet = new Set(
      String(row.corrAns ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
    const answersRaw = getAnswers.all(qid) as any[];
    const answers = answersRaw.map((a, idx) => ({
      id: Number(a.answerId ?? a.id),
      letter: String.fromCharCode(65 + idx),
      text: rewriteMedia(decryptContent(a.answerText, qid), qbankId),
      isCorrect: corrSet.has(String(a.answerId ?? a.id).trim()),
      correctPercentage: Number(a.correctPercentage) || 0,
    }));
    return {
      key: `${qbankId}::${qid}`,
      qbankId,
      qid,
      subject: mapIds(row.subId, subjMap, 'General'),
      system: mapIds(row.sysId, sysMap, 'All Systems'),
      questionHtml: rewriteMedia(decryptContent(row.question, qid), qbankId),
      explanationHtml: rewriteMedia(decryptContent(row.explanation, qid), qbankId),
      answers,
    };
  });

  return { total: totalRow.c, questions };
}

async function ensureMediaDir(qbankId: string): Promise<string | null> {
  const local = LOCAL_BANK_PATHS[qbankId];
  if (local?.mediaDir) {
    const abs = path.join(process.cwd(), local.mediaDir);
    if (fs.existsSync(abs)) return abs;
  }
  const def = loadBankConfig()[qbankId];
  if (!def?.driveMediaZipId) return null;
  const extractDir = path.join(CACHE_DIR, `${qbankId}-media`);
  if (fs.existsSync(extractDir)) return extractDir;
  const zipPath = path.join(CACHE_DIR, `${qbankId}-media.zip`);
  await driveDownload(def.driveMediaZipId, zipPath);
  fs.mkdirSync(extractDir, { recursive: true });
  await new Promise<void>((resolve, reject) => {
    fs.createReadStream(zipPath)
      .pipe(unzipper.Extract({ path: extractDir }))
      .on('close', resolve)
      .on('error', reject);
  });
  return extractDir;
}

export async function readDecryptedMedia(qbankId: string, filename: string): Promise<Buffer | null> {
  const safeName = path.basename(filename);
  const dir = await ensureMediaDir(qbankId);
  if (!dir) return null;
  const candidate = path.join(dir, safeName);
  if (!fs.existsSync(candidate)) return null;
  const raw = fs.readFileSync(candidate);
  return decryptMedia(raw, safeName);
}
