import { Router } from 'express';
import { query, getClient } from '../db/client.js';
import { estimateFromSet } from '../services/e1rm.js';

const router = Router();

// List sessions (most recent first)
router.get('/', async (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const { rows } = await query(`
    SELECT s.*, p.name AS plan_name,
      (SELECT COUNT(*) FROM session_sets ss WHERE ss.session_id = s.id)::int AS set_count
    FROM sessions s
    LEFT JOIN plans p ON p.id = s.plan_id
    ORDER BY s.session_date DESC, s.started_at DESC
    LIMIT $1
  `, [limit]);
  res.json(rows);
});

// Get one session with all its sets
router.get('/:id', async (req, res) => {
  const { rows: [session] } = await query(`
    SELECT s.*, p.name AS plan_name FROM sessions s
    LEFT JOIN plans p ON p.id = s.plan_id
    WHERE s.id = $1
  `, [req.params.id]);
  if (!session) return res.status(404).json({ error: 'not found' });

  const { rows: sets } = await query(
    `SELECT * FROM session_sets WHERE session_id = $1 ORDER BY plan_exercise_id, set_number`,
    [session.id]
  );
  res.json({ ...session, sets });
});

// Start a new session from a plan
router.post('/start', async (req, res) => {
  const { plan_id, session_date } = req.body;
  const { rows: [session] } = await query(
    `INSERT INTO sessions (plan_id, session_date, started_at)
     VALUES ($1, COALESCE($2, CURRENT_DATE), now()) RETURNING *`,
    [plan_id || null, session_date || null]
  );
  res.json(session);
});

// Log or update a single set. Idempotent on (session_id, plan_exercise_id, set_number).
router.post('/:id/sets', async (req, res) => {
  const {
    plan_exercise_id, exercise_name, set_number,
    target_reps, target_kg, actual_reps, actual_kg, rpe, is_top_set, note
  } = req.body;

  const { rows: [row] } = await query(`
    INSERT INTO session_sets
      (session_id, plan_exercise_id, exercise_name, set_number,
       target_reps, target_kg, actual_reps, actual_kg, rpe, is_top_set, note)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    ON CONFLICT (session_id, plan_exercise_id, set_number)
    DO UPDATE SET
      exercise_name = EXCLUDED.exercise_name,
      target_reps = EXCLUDED.target_reps,
      target_kg = EXCLUDED.target_kg,
      actual_reps = EXCLUDED.actual_reps,
      actual_kg = EXCLUDED.actual_kg,
      rpe = EXCLUDED.rpe,
      is_top_set = EXCLUDED.is_top_set,
      note = EXCLUDED.note,
      logged_at = now()
    RETURNING *
  `, [
    req.params.id, plan_exercise_id || null, exercise_name, set_number,
    target_reps ?? null, target_kg ?? null, actual_reps ?? null, actual_kg ?? null,
    rpe ?? null, !!is_top_set, note ?? null
  ]);

  res.json(row);
});

// Complete a session: set completed_at, session_rpe, and refresh e1RMs
router.post('/:id/complete', async (req, res) => {
  const { session_rpe, note } = req.body;
  const db = await getClient();
  try {
    await db.query('BEGIN');

    const { rows: [session] } = await db.query(
      `UPDATE sessions SET completed_at = now(), session_rpe = $1, note = COALESCE($2, note)
       WHERE id = $3 RETURNING *`,
      [session_rpe ?? null, note ?? null, req.params.id]
    );
    if (!session) {
      await db.query('ROLLBACK');
      return res.status(404).json({ error: 'not found' });
    }

    // Refresh e1RM for every exercise that had a top set (or any logged set, really).
    const { rows: sets } = await db.query(
      `SELECT * FROM session_sets WHERE session_id = $1 AND actual_reps IS NOT NULL AND actual_kg IS NOT NULL`,
      [session.id]
    );

    // Group by exercise_name and find best e1RM for each
    const byExercise = {};
    for (const s of sets) {
      (byExercise[s.exercise_name] ||= []).push(s);
    }

    for (const [name, exSets] of Object.entries(byExercise)) {
      let best = null;
      for (const s of exSets) {
        const est = estimateFromSet({
          reps: s.actual_reps,
          kg: Number(s.actual_kg),
          rpe: s.rpe ? Number(s.rpe) : null
        });
        if (!est || !est.e1rm) continue;
        if (!best || est.e1rm > best.e1rm) {
          best = { ...est, setId: s.id, desc: `${s.actual_reps}×${s.actual_kg} kg on ${session.session_date.toISOString().slice(0,10)}` };
        }
      }
      if (!best) continue;

      // Only update if new e1RM is higher OR current record is >60 days old
      const { rows: [existing] } = await db.query(
        `SELECT * FROM estimated_maxes WHERE exercise_name = $1`,
        [name]
      );
      const shouldUpdate = !existing
        || Number(existing.e1rm_kg) < best.e1rm
        || (new Date() - new Date(existing.last_updated)) > 60 * 24 * 60 * 60 * 1000;

      if (shouldUpdate) {
        await db.query(`
          INSERT INTO estimated_maxes (exercise_name, e1rm_kg, method, based_on_set_id, based_on_desc, confidence, last_updated)
          VALUES ($1,$2,$3,$4,$5,$6,now())
          ON CONFLICT (exercise_name) DO UPDATE SET
            e1rm_kg = EXCLUDED.e1rm_kg,
            method = EXCLUDED.method,
            based_on_set_id = EXCLUDED.based_on_set_id,
            based_on_desc = EXCLUDED.based_on_desc,
            confidence = EXCLUDED.confidence,
            last_updated = now()
        `, [name, best.e1rm, best.method, best.setId, best.desc, best.confidence]);
      }
    }

    await db.query('COMMIT');

    // Return the session count since last check-in so frontend can prompt
    const { rows: [{ sessions_since }] } = await query(`
      SELECT COUNT(*)::int AS sessions_since FROM sessions
      WHERE completed_at > COALESCE((SELECT MAX(collected_at) FROM check_ins), '1970-01-01'::timestamptz)
    `);

    res.json({ session, sessionsSinceCheckIn: sessions_since });
  } catch (err) {
    await db.query('ROLLBACK');
    console.error('complete failed:', err);
    res.status(500).json({ error: err.message });
  } finally {
    db.release();
  }
});

export default router;
