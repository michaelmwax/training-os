import { Router } from 'express';
import multer from 'multer';
import { query, getClient } from '../db/client.js';
import { parseCoachPlan } from '../services/parser.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// List all plans
router.get('/', async (req, res) => {
  const { rows } = await query(`
    SELECT p.*,
      (SELECT COUNT(*) FROM sessions s WHERE s.plan_id = p.id)::int AS session_count
    FROM plans p
    ORDER BY p.is_active DESC, p.created_at DESC
  `);
  res.json(rows);
});

// Get one plan with full block/exercise tree
router.get('/:id', async (req, res) => {
  const { rows: [plan] } = await query(`SELECT * FROM plans WHERE id = $1`, [req.params.id]);
  if (!plan) return res.status(404).json({ error: 'not found' });

  const { rows: blocks } = await query(
    `SELECT * FROM plan_blocks WHERE plan_id = $1 ORDER BY sort_order`,
    [plan.id]
  );
  const blockIds = blocks.map((b) => b.id);
  const { rows: exercises } = blockIds.length
    ? await query(
        `SELECT * FROM plan_exercises WHERE block_id = ANY($1::uuid[]) ORDER BY sort_order`,
        [blockIds]
      )
    : { rows: [] };

  const byBlock = {};
  for (const ex of exercises) (byBlock[ex.block_id] ||= []).push(ex);

  res.json({
    ...plan,
    blocks: blocks.map((b) => ({ ...b, exercises: byBlock[b.id] || [] }))
  });
});

// Upload + parse a coach plan file. Returns the parsed structure for review;
// does NOT persist until the user confirms via POST /plans/confirm-parsed.
router.post('/upload-parse', upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'no file uploaded' });

  // Store the raw file immediately so we don't lose it
  const { rows: [fileRow] } = await query(
    `INSERT INTO uploaded_files (filename, mime_type, size_bytes, content) VALUES ($1,$2,$3,$4) RETURNING id, filename`,
    [req.file.originalname, req.file.mimetype, req.file.size, req.file.buffer]
  );

  try {
    const result = await parseCoachPlan(req.file.buffer, req.file.mimetype, req.file.originalname);
    if (result.error) {
      return res.status(422).json({ error: result.error, rawText: result.rawText, fileId: fileRow.id });
    }
    res.json({ parsed: result.parsed, fileId: fileRow.id, filename: fileRow.filename });
  } catch (err) {
    console.error('Parse failed:', err);
    res.status(500).json({ error: err.message, fileId: fileRow.id });
  }
});

// Persist a parsed plan (after user review/edit in the frontend)
router.post('/confirm-parsed', async (req, res) => {
  const { parsed, fileId } = req.body;
  if (!parsed || !parsed.name || !Array.isArray(parsed.blocks)) {
    return res.status(400).json({ error: 'invalid parsed plan' });
  }

  const db = await getClient();
  try {
    await db.query('BEGIN');

    const { rows: [plan] } = await db.query(
      `INSERT INTO plans (name, phase, source, source_file, source_metadata, weeks, deload_week)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
      [
        parsed.name,
        parsed.phase ?? null,
        parsed.source || 'trigonum',
        parsed.sourceFile || null,
        JSON.stringify({ notes: parsed.notes || [], confidence: parsed.confidence }),
        parsed.weeks ?? null,
        parsed.deloadWeek ?? null
      ]
    );

    for (let bi = 0; bi < parsed.blocks.length; bi++) {
      const b = parsed.blocks[bi];
      const { rows: [block] } = await db.query(
        `INSERT INTO plan_blocks (plan_id, letter, pairing, sort_order) VALUES ($1,$2,$3,$4) RETURNING *`,
        [plan.id, b.letter, b.pairing || 'single', bi]
      );
      for (let ei = 0; ei < (b.exercises || []).length; ei++) {
        const ex = b.exercises[ei];
        await db.query(
          `INSERT INTO plan_exercises
            (block_id, slot_label, name, cues, prescribed_sets, prescribed_reps, tempo,
             rest_seconds, equipment, target_rpe, rationale, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            block.id, ex.slotLabel, ex.name, ex.cues ?? null,
            ex.prescribedSets, ex.prescribedReps, ex.tempo ?? null,
            ex.restSeconds ?? null, ex.equipment ?? null,
            ex.targetRPE ?? null, ex.rationale ?? null, ei
          ]
        );
      }
    }

    if (fileId) {
      await db.query(`UPDATE uploaded_files SET parsed_plan_id = $1 WHERE id = $2`, [plan.id, fileId]);
    }

    await db.query('COMMIT');
    res.json({ plan });
  } catch (err) {
    await db.query('ROLLBACK');
    console.error('confirm-parsed failed:', err);
    res.status(500).json({ error: err.message });
  } finally {
    db.release();
  }
});

// Archive a plan
router.post('/:id/archive', async (req, res) => {
  await query(
    `UPDATE plans SET is_active = false, archived_at = now() WHERE id = $1`,
    [req.params.id]
  );
  res.json({ ok: true });
});

export default router;
