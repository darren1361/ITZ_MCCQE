# In The Zone — MCCQE Part I (v2)

Clean, MCCQE-only rebuild of `ITZ2` with zero Step 2 CK or offline `.itzdb` clutter.

## Included Banks (10,408 questions)
- **Core 2026 Banks:** `amboss_mccqe1_2026` (1,857), `amboss_mccqe_2026` (1,407), `aceqbank_2026` (2,987), `cqb_mccqe1_2026` (3,582)
- **Official MCC Practice Forms:** `mcc_mcq_425c_2026` (115), `mcc_mcq_425a_2025` (115), `mcc_mcq_424b_2025` (115), `mcc_mcq_324b_2025` (230)

## Quick Start (Windows PowerShell)
```powershell
cd C:\Users\dhire\ITZ2_MCCQE
npm install
copy .env.example .env
# Copy your MCCQE bank folders into .\resources\ (or upload to Google Drive and fill qbank-banks.json)
npm run dev
```
Open `http://localhost:8080`.

## Key Features
- **QBank Engine (`(qbank_id, qid)` namespaced):** Zero QID collisions across banks. Supports Tutor, Timed, and Exam modes, strike-outs, bookmarks, flags, and rule notes.
- **Google Drive Streaming + Local Fallback:** Uses `qbank-banks.json` and streams encrypted `.db` + `-media.zip` files from your private `'In The Zone - QBanks'` Drive folder, decrypting `v2-gcm` and legacy `aes-128-cbc` content/media automatically.
- **Canadian SI Lab Reference Drawer:** Defaults to SI units (mmol/L, µmol/L, g/L, ×10⁹/L) with one-click toggle to conventional US units.
- **Database / Mistake Log & Analytics:** Error tags (`K/M/S/T/N`), per-bank and per-system accuracy, test history, and rule-note tracking.
- **SRS Flashcards:** Built-in spaced-repetition deck with instant card creation from missed questions.
- **MCCQE Part I 2026 Checklist & Practice Exam Tracker:** Track milestones, exam countdown, and MCC practice test percentages.
- **Dr. ITZ AI Tutor:** Anchored in CTFPHC, SOGC, CPS, Health Canada, CanMEDS/CLEO ethics/law, MCC Objectives, and SI lab units.

## Upload New 2026 Banks to Google Drive
```powershell
gcloud auth login --enable-gdrive-access --account=dhirenpranami13@gmail.com
npx tsx scripts/upload-mccqe-2026-drive.ts
```

## Build & Deploy to Cloud Run
```powershell
npm run lint
npm run build
gcloud run deploy itz2-mccqe --project itz2-7d38b --source . --region us-east5 --memory 2Gi --allow-unauthenticated
```
