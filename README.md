# In The Zone — MCCQE Part I (v2)

Clean, MCCQE-only rebuild of `ITZ2` with zero Step 2 CK or offline `.itzdb` clutter.

## Included Banks (10,408 questions)
- **Core 2026 Banks:** `amboss_mccqe1_2026` (1,857), `amboss_mccqe_2026` (1,407), `aceqbank_2026` (2,987), `cqb_mccqe1_2026` (3,582)
- **Official MCC Practice Forms:** `mcc_mcq_425c_2026` (115), `mcc_mcq_425a_2025` (115), `mcc_mcq_424b_2025` (115), `mcc_mcq_324b_2025` (230)

## Quick Start
### Linux / macOS
```bash
npm ci
cp .env.example .env
# Add GOOGLE_CLIENT_ID to .env for Google Sign-In (or click Continue Locally)
# Copy your MCCQE bank folders into ./resources/ (or provide GDRIVE_ACCESS_TOKEN / GOOGLE_DRIVE_API_KEY)
npm run dev
```

### Windows PowerShell
```powershell
npm ci
copy .env.example .env
# Add GOOGLE_CLIENT_ID to .env for Google Sign-In (or click Continue Locally)
# Copy your MCCQE bank folders into .\resources\ (or upload to Google Drive and fill qbank-banks.json)
npm run dev
```
Open `http://localhost:8080` (run commands from the repository root).

## Google Sign-In Setup
1. In Google Cloud Console → **APIs & Services → Credentials**, create (or edit) an **OAuth 2.0 Client ID** (type: **Web application**).
2. Add your URLs under **Authorized JavaScript origins**:
   - Local dev: `http://localhost:8080` (and `http://localhost:5173` if using Vite dev server)
   - Cloud Run: `https://itz2-mccqe-305027801673.us-east5.run.app` (or your service URL)
3. Set `GOOGLE_CLIENT_ID` at runtime (preferred — served via `/api/config`, no rebuild required). `VITE_GOOGLE_CLIENT_ID` is also supported at build time.

## Key Features
- **QBank Engine (`(qbank_id, qid)` namespaced):** Zero QID collisions across banks. Supports Tutor, Timed, and Exam modes, strike-outs, bookmarks, flags, and rule notes.
- **Google Drive Streaming + Local Fallback:** Uses `qbank-banks.json` and streams encrypted `.db` + `-media.zip` files from your private `'In The Zone - QBanks'` Drive folder, decrypting `v2-gcm` and legacy `aes-128-cbc` content/media automatically.
- **Canadian SI Lab Reference Drawer:** Defaults to SI units (mmol/L, µmol/L, g/L, ×10⁹/L) with one-click toggle to conventional US units.
- **Database / Mistake Log & Analytics:** Error tags (`K/M/S/T/N`), per-bank and per-system accuracy, test history, and rule-note tracking.
- **SRS Flashcards:** Built-in spaced-repetition deck with instant card creation from missed questions.
- **MCCQE Part I 2026 Checklist & Practice Exam Tracker:** Track milestones, exam countdown, and MCC practice test percentages.
- **Dr. ITZ AI Tutor:** Anchored in CTFPHC, SOGC, CPS, Health Canada, CanMEDS/CLEO ethics/law, MCC Objectives, and SI lab units.

## Upload New 2026 Banks to Google Drive
```bash
gcloud auth login --enable-gdrive-access --account=dhirenpranami13@gmail.com
npx tsx scripts/upload-mccqe-2026-drive.ts
```

## Build & Deploy to Cloud Run
```bash
npm run lint
npm run build
gcloud run deploy itz2-mccqe \
  --project itz2-7d38b \
  --source . \
  --region us-east5 \
  --memory 2Gi \
  --allow-unauthenticated \
  --set-env-vars GOOGLE_CLIENT_ID=YOUR_CLIENT_ID.apps.googleusercontent.com
```
To enable Google Sign-In on an **already-deployed** Cloud Run service without rebuilding:
```bash
gcloud run services update itz2-mccqe \
  --project itz2-7d38b \
  --region us-east5 \
  --update-env-vars GOOGLE_CLIENT_ID=YOUR_CLIENT_ID.apps.googleusercontent.com
```
Note: `data/progress.json` on Cloud Run is ephemeral; use Google Drive Sync (or JSON export/restore) to persist progress across devices and container restarts.

