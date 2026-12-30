import 'dotenv/config';
import express from 'express';
import * as path from 'path';
import * as fs from 'fs';
import { listBanks, getTaxonomy, fetchQuestions, readDecryptedMedia } from './drive-source';
import {
  loadStore,
  saveStore,
  recordAttempt,
  computeAnalytics,
  reviewFlashcard,
  updateFlashcard,
  resetFlashcard,
  deleteFlashcard,
  deleteFlashcardDeck,
  bulkAddFlashcards,
  deleteAttemptsBulk,
  restoreStoreSnapshot,
  type FlashcardRecord,
  type PracticeExamLog,
} from './store';
import { parseApkgBuffer, ANKI_MEDIA_DIR } from './apkg-import';
import { MCCQE_TUTOR_SYSTEM_PROMPT } from './tutor-prompts';

const app = express();

// Serve extracted Anki deck media (images + audio) safely without path traversal
app.get('/api/flashcards/media/:filename', (req, res) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName) return res.status(400).end();
  const fullPath = path.join(ANKI_MEDIA_DIR, safeName);
  if (!fs.existsSync(fullPath)) return res.status(404).end();
  const ext = path.extname(safeName).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.m4a': 'audio/mp4',
  };
  res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
  res.sendFile(fullPath);
});

// Raw binary route for real Anki `.apkg` uploads (must be registered BEFORE express.json)
app.post(
  '/api/flashcards/import-apkg',
  express.raw({ type: '*/*', limit: '250mb' }),
  async (req, res) => {
    try {
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const rawName = String(req.headers['x-deck-name'] || 'Imported Anki Deck');
      const fallbackDeck = decodeURIComponent(rawName).replace(/\.apkg$/i, '').trim() || 'Imported Anki Deck';
      const parsed = await parseApkgBuffer(buf, fallbackDeck);
      const added = bulkAddFlashcards(parsed.cards);
      res.json({
        ok: true,
        imported: added,
        totalFound: parsed.cards.length,
        skipped: parsed.skipped,
        mediaCount: parsed.mediaCount,
        decks: parsed.decks,
        dbVariant: parsed.dbVariant,
      });
    } catch (e: any) {
      res.status(400).json({ error: e?.message || 'Could not import .apkg file.' });
    }
  }
);

app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, exam: 'MCCQE Part I', version: '2.0.0' });
});

app.get('/api/config', (_req, res) => {
  const googleClientId = String(
    process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID || ''
  ).trim();
  res.json({ googleClientId });
});

app.get('/api/qbank/banks', (_req, res) => {
  res.json({ banks: listBanks() });
});

app.get('/api/qbank/:bankId/taxonomy', async (req, res) => {
  try {
    const data = await getTaxonomy(req.params.bankId);
    res.json(data);
  } catch (e: any) {
    res.status(400).json({ error: e?.message || 'Failed to load taxonomy' });
  }
});

app.get('/api/qbank/:bankId/questions', async (req, res) => {
  try {
    const subjectId = req.query.subjectId ? Number(req.query.subjectId) : undefined;
    const systemId = req.query.systemId ? Number(req.query.systemId) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    const offset = req.query.offset ? Number(req.query.offset) : 0;
    const data = await fetchQuestions(req.params.bankId, { subjectId, systemId, limit, offset });
    res.json(data);
  } catch (e: any) {
    res.status(400).json({ error: e?.message || 'Failed to load questions' });
  }
});

app.get('/api/qbank/media/:bankId/:filename', async (req, res) => {
  try {
    const buf = await readDecryptedMedia(req.params.bankId, req.params.filename);
    if (!buf) return res.status(404).end();
    const ext = path.extname(req.params.filename).toLowerCase();
    const mimeMap: Record<string, string> = {
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.webp': 'image/webp',
      '.svg': 'image/svg+xml',
    };
    res.setHeader('Content-Type', mimeMap[ext] || 'application/octet-stream');
    res.send(buf);
  } catch {
    res.status(500).end();
  }
});

app.get('/api/attempts', (_req, res) => {
  const state = loadStore();
  res.json({ attempts: Object.values(state.attempts) });
});

app.post('/api/attempts', (req, res) => {
  const body = req.body || {};
  if (!body.qbankId || !body.qid) {
    return res.status(400).json({ error: 'qbankId and qid are required' });
  }
  const saved = recordAttempt({
    qbankId: String(body.qbankId),
    qid: Number(body.qid),
    subject: String(body.subject || 'General'),
    system: String(body.system || 'All Systems'),
    selectedLetter: String(body.selectedLetter || ''),
    correctLetter: String(body.correctLetter || ''),
    isCorrect: Boolean(body.isCorrect),
    flagged: Boolean(body.flagged),
    bookmarked: Boolean(body.bookmarked),
    errorCode: body.errorCode || '',
    ruleNote: String(body.ruleNote || ''),
    timeSec: Number(body.timeSec) || 0,
  });
  res.json({ attempt: saved });
});

app.post('/api/attempts/delete-bulk', (req, res) => {
  const keys = Array.isArray(req.body?.keys) ? req.body.keys.map((k: unknown) => String(k)) : [];
  const removed = deleteAttemptsBulk(keys);
  res.json({ ok: true, removed, analytics: computeAnalytics() });
});

app.get('/api/backup/export', (_req, res) => {
  res.json(loadStore());
});

app.post('/api/backup/restore', (req, res) => {
  try {
    const restored = restoreStoreSnapshot(req.body || {});
    res.json({
      ok: true,
      attempts: Object.keys(restored.attempts).length,
      flashcards: restored.flashcards.length,
    });
  } catch (e: any) {
    res.status(400).json({ error: e?.message || 'Failed to restore backup' });
  }
});

app.get('/api/analytics', (_req, res) => {
  res.json(computeAnalytics());
});

app.get('/api/checklist', (_req, res) => {
  const state = loadStore();
  res.json({
    examDate: state.examDate,
    checklistDone: state.checklistDone,
    practiceExams: state.practiceExams,
  });
});

app.post('/api/checklist/toggle', (req, res) => {
  const { itemId, done } = req.body || {};
  if (!itemId) return res.status(400).json({ error: 'itemId required' });
  const state = loadStore();
  state.checklistDone[String(itemId)] = Boolean(done);
  saveStore(state);
  res.json({ checklistDone: state.checklistDone });
});

app.post('/api/checklist/exam-date', (req, res) => {
  const { examDate } = req.body || {};
  if (!examDate) return res.status(400).json({ error: 'examDate required' });
  const state = loadStore();
  state.examDate = String(examDate);
  saveStore(state);
  res.json({ examDate: state.examDate });
});

app.post('/api/checklist/practice-exam', (req, res) => {
  const body = req.body || {};
  const correct = Number(body.correct) || 0;
  const total = Math.max(Number(body.total) || 1, 1);
  const entry: PracticeExamLog = {
    id: `exam_${Date.now()}`,
    bankId: String(body.bankId || ''),
    name: String(body.name || 'MCC Practice Exam'),
    date: String(body.date || new Date().toISOString().slice(0, 10)),
    correct,
    total,
    percent: Math.round((correct / total) * 100),
    notes: String(body.notes || ''),
  };
  const state = loadStore();
  state.practiceExams.unshift(entry);
  saveStore(state);
  res.json({ practiceExams: state.practiceExams });
});

// ==================== FLASHCARDS CRUD & ANKI SYNC ====================
app.get('/api/flashcards', (_req, res) => {
  const state = loadStore();
  res.json({ flashcards: state.flashcards });
});

app.post('/api/flashcards', (req, res) => {
  const { front, back, deck, key } = req.body || {};
  if (!front || !back) return res.status(400).json({ error: 'front and back required' });
  const card: FlashcardRecord = {
    id: `card_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    key: key ? String(key) : undefined,
    deck: String(deck || 'MCCQE Part I'),
    front: String(front).trim(),
    back: String(back).trim(),
    intervalDays: 0,
    ease: 2.5,
    reps: 0,
    dueAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  const state = loadStore();
  state.flashcards.unshift(card);
  saveStore(state);
  res.json({ card });
});

app.post('/api/flashcards/bulk', (req, res) => {
  const items = Array.isArray(req.body?.cards) ? req.body.cards : [];
  if (!items.length) return res.status(400).json({ error: 'cards array required' });
  const nowIso = new Date().toISOString();
  const mapped: FlashcardRecord[] = items
    .filter((it: any) => it?.front && it?.back)
    .map((it: any, idx: number) => ({
      id: `bulk_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 5)}`,
      key: it.key ? String(it.key) : undefined,
      deck: String(it.deck || 'Imported Deck'),
      front: String(it.front).trim(),
      back: String(it.back).trim(),
      intervalDays: 0,
      ease: 2.5,
      reps: 0,
      dueAt: nowIso,
      createdAt: nowIso,
    }));
  const imported = bulkAddFlashcards(mapped);
  res.json({ ok: true, imported });
});

app.patch('/api/flashcards/:id', (req, res) => {
  const updated = updateFlashcard(req.params.id, {
    front: req.body?.front,
    back: req.body?.back,
    deck: req.body?.deck,
  });
  if (!updated) return res.status(404).json({ error: 'card not found' });
  res.json({ card: updated });
});

app.post('/api/flashcards/:id/reset', (req, res) => {
  const updated = resetFlashcard(req.params.id);
  if (!updated) return res.status(404).json({ error: 'card not found' });
  res.json({ card: updated });
});

app.delete('/api/flashcards/deck', (req, res) => {
  const deckName = String(req.query.name || req.body?.name || '').trim();
  if (!deckName) return res.status(400).json({ error: 'deck name required' });
  const removed = deleteFlashcardDeck(deckName);
  res.json({ ok: true, removed });
});

app.delete('/api/flashcards/:id', (req, res) => {
  const ok = deleteFlashcard(req.params.id);
  if (!ok) return res.status(404).json({ error: 'card not found' });
  res.json({ ok: true });
});

app.post('/api/flashcards/:id/review', (req, res) => {
  const rating = req.body?.rating;
  if (!['again', 'hard', 'good', 'easy'].includes(rating)) {
    return res.status(400).json({ error: 'rating must be again|hard|good|easy' });
  }
  const updated = reviewFlashcard(req.params.id, rating);
  if (!updated) return res.status(404).json({ error: 'card not found' });
  res.json({ card: updated });
});

app.post('/api/tutor/ask', async (req, res) => {
  const prompt = String(req.body?.prompt || '').trim();
  const context = String(req.body?.context || '').trim();
  if (!prompt) return res.status(400).json({ error: 'prompt required' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.json({
      reply:
        'Add GEMINI_API_KEY to your .env file to enable live Dr. ITZ MCCQE Part I responses. The Canadian guidelines & SI-unit system prompt is already wired up on the server.',
    });
  }

  try {
    const userText = context ? `CONTEXT:\n${context}\n\nQUESTION:\n${prompt}` : prompt;
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: MCCQE_TUTOR_SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: userText }] }],
          generationConfig: { temperature: 0.2 },
        }),
      }
    );
    const data: any = await response.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'No response returned.';
    res.json({ reply });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || 'Tutor request failed' });
  }
});

// Serve production Vite build (never swallow unknown /api/* requests)
const clientDir = path.join(process.cwd(), 'dist', 'client');
if (fs.existsSync(clientDir)) {
  app.use(express.static(clientDir));
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API route not found' });
    }
    res.sendFile(path.join(clientDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 8080;
app.listen(PORT, () => {
  console.log(`ITZ2_MCCQE server running at http://localhost:${PORT}`);
});
