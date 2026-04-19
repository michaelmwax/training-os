import { Router } from 'express';
import { query } from '../db/client.js';

const router = Router();

router.get('/', async (req, res) => {
  const { rows } = await query(`SELECT * FROM check_ins ORDER BY collected_at DESC LIMIT 20`);
  res.json(rows);
});

router.post('/', async (req, res) => {
  const { session_id, recovery_quality, joint_pain, life_load_next_7_days, motivation, notes } = req.body;
  const { rows: [row] } = await query(`
    INSERT INTO check_ins (session_id, recovery_quality, joint_pain, life_load_next_7_days, motivation, notes)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING *
  `, [
    session_id || null,
    recovery_quality,
    joint_pain || [],
    life_load_next_7_days,
    motivation,
    notes || null
  ]);
  res.json(row);
});

// Does Michi need a check-in right now? True if 3+ completed sessions since last check-in.
router.get('/needed', async (req, res) => {
  const { rows: [{ n }] } = await query(`
    SELECT COUNT(*)::int AS n FROM sessions
    WHERE completed_at IS NOT NULL
      AND completed_at > COALESCE((SELECT MAX(collected_at) FROM check_ins), '1970-01-01'::timestamptz)
  `);
  res.json({ sessionsSince: n, needed: n >= 3 });
});

export default router;
