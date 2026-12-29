/**
 * Uploads the 4 new 2026 MCCQE banks from `dist-banks/` to Google Drive
 * ('In The Zone - QBanks'), shares them with the Cloud Run service account,
 * and updates `qbank-banks.json`.
 */
import * as fs from 'fs';
import * as path from 'path';
import { execSync } from 'child_process';

const DRIVE_ACCOUNT = 'dhirenpranami13@gmail.com';
const RUNTIME_SA = '792825796609-compute@developer.gserviceaccount.com';
const FOLDER_NAME = 'In The Zone - QBanks';
const DIST_DIR = path.join(process.cwd(), 'dist-banks');

const BANKS = ['amboss_mccqe1_2026', 'aceqbank_2026', 'cqb_mccqe1_2026', 'mcc_mcq_425c_2026'];

const QUOTA_PROJECT = process.env.GOOGLE_CLOUD_PROJECT || 'itz2-7d38b';

function getToken(): string {
  return execSync(`gcloud auth print-access-token --account=${DRIVE_ACCOUNT}`, { encoding: 'utf8' }).trim();
}

async function driveFetch(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'x-goog-user-project': QUOTA_PROJECT,
    ...((init.headers as Record<string, string>) || {}),
  };
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await fetch(url, { ...init, headers });
    if (res.ok) return res;
    const body = await res.text();
    const isRateLimit = res.status === 429 || (res.status === 403 && /rateLimitExceeded|userRateLimitExceeded|Quota exceeded/i.test(body));
    if (isRateLimit && attempt < 4) {
      const waitMs = attempt * 3000;
      console.warn(`Rate limited (${res.status}), retrying in ${waitMs / 1000}s...`);
      await new Promise((r) => setTimeout(r, waitMs));
      continue;
    }
    throw new Error(`${init.method || 'GET'} ${url} -> ${res.status} ${body}`);
  }
  throw new Error(`${init.method || 'GET'} ${url} -> exceeded retries`);
}

async function findOrCreateFolder(token: string): Promise<string> {
  const q = encodeURIComponent(`name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const res = await driveFetch(token, `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`);
  const data: any = await res.json();
  if (data.files?.length) return data.files[0].id;
  const created = await driveFetch(token, 'https://www.googleapis.com/drive/v3/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' }),
  });
  return ((await created.json()) as any).id;
}

async function uploadFile(token: string, folderId: string, localPath: string, name: string): Promise<string> {
  const stat = fs.statSync(localPath);
  const start = await driveFetch(token, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=UTF-8' },
    body: JSON.stringify({ name, parents: [folderId] }),
  });
  const uploadUrl = start.headers.get('location');
  if (!uploadUrl) throw new Error('No upload URL returned');
  const put = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Length': String(stat.size),
      'x-goog-user-project': QUOTA_PROJECT,
    },
    body: fs.readFileSync(localPath),
  });
  if (!put.ok) throw new Error(`PUT failed for ${name}: ${put.status} ${await put.text()}`);
  return ((await put.json()) as any).id;
}

async function shareWithSA(token: string, fileId: string): Promise<void> {
  await driveFetch(token, `https://www.googleapis.com/drive/v3/files/${fileId}/permissions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ role: 'reader', type: 'user', emailAddress: RUNTIME_SA }),
  });
}

async function main() {
  const token = getToken();
  const folderId = await findOrCreateFolder(token);
  const configPath = path.join(process.cwd(), 'qbank-banks.json');
  const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

  for (const id of BANKS) {
    if (config[id]?.driveSqliteId && config[id]?.driveMediaZipId) {
      console.log(`ALREADY UPLOADED ${id}, skipping`);
      continue;
    }
    const dbPath = path.join(DIST_DIR, `${id}.db`);
    if (!fs.existsSync(dbPath)) {
      console.warn(`SKIP ${id}: missing ${dbPath}`);
      continue;
    }
    if (!config[id].driveSqliteId) {
      const dbId = await uploadFile(token, folderId, dbPath, `${id}.db`);
      await shareWithSA(token, dbId);
      config[id].driveSqliteId = dbId;
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
    }

    const zipPath = path.join(DIST_DIR, `${id}-media.zip`);
    if (!config[id].driveMediaZipId && fs.existsSync(zipPath) && fs.statSync(zipPath).size > 0) {
      const zipId = await uploadFile(token, folderId, zipPath, `${id}-media.zip`);
      await shareWithSA(token, zipId);
      config[id].driveMediaZipId = zipId;
      fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
    }
    console.log(`Uploaded & shared ${id}`);
  }
  console.log('Done — qbank-banks.json updated');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
