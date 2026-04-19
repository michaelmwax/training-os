import { Router } from 'express';
import { query } from '../db/client.js';

const router = Router();

// -------- GOALS --------
router.get('/goals', async (req, res) => {
  const { rows } = await query(`SELECT * FROM goals ORDER BY updated_at DESC`);
  res.json(rows);
});

router.post('/goals', async (req, res) => {
  const { text, exercise_name, target_value, target_date, type, status, rationale, source } = req.body;
  const { rows: [row] } = await query(`
    INSERT INTO goals (text, exercise_name, target_value, target_date, type, status, rationale, source)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *
  `, [text, exercise_name, target_value, target_date, type, status || 'active', rationale, source || 'athlete']);
  res.json(row);
});

router.patch('/goals/:id', async (req, res) => {
  const { status, achieved_at } = req.body;
  const { rows: [row] } = await query(`
    UPDATE goals SET
      status = COALESCE($1, status),
      achieved_at = COALESCE($2, achieved_at),
      updated_at = now()
    WHERE id = $3 RETURNING *
  `, [status, achieved_at, req.params.id]);
  res.json(row);
});

// -------- SPORT LOAD --------
router.get('/sport-load', async (req, res) => {
  const { rows } = await query(`SELECT * FROM sport_load_weeks ORDER BY week_start DESC LIMIT 12`);
  res.json(rows);
});

router.post('/sport-load', async (req, res) => {
  const { week_start, neuromuscular_hours, aerobic_hours, activities, notes } = req.body;
  const { rows: [row] } = await query(`
    INSERT INTO sport_load_weeks (week_start, neuromuscular_hours, aerobic_hours, activities, notes)
    VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT (week_start) DO UPDATE SET
      neuromuscular_hours = EXCLUDED.neuromuscular_hours,
      aerobic_hours = EXCLUDED.aerobic_hours,
      activities = EXCLUDED.activities,
      notes = EXCLUDED.notes
    RETURNING *
  `, [week_start, neuromuscular_hours || 0, aerobic_hours || 0, JSON.stringify(activities || []), notes]);
  res.json(row);
});

// -------- EVENTS --------
router.get('/events', async (req, res) => {
  const { rows } = await query(`
    SELECT * FROM upcoming_events
    WHERE start_date >= CURRENT_DATE - INTERVAL '30 days'
    ORDER BY start_date ASC
  `);
  res.json(rows);
});

router.post('/events', async (req, res) => {
  const { name, start_date, end_date, priority, event_type } = req.body;
  const { rows: [row] } = await query(`
    INSERT INTO upcoming_events (name, start_date, end_date, priority, event_type)
    VALUES ($1,$2,$3,$4,$5) RETURNING *
  `, [name, start_date, end_date, priority, event_type]);
  res.json(row);
});

router.delete('/events/:id', async (req, res) => {
  await query(`DELETE FROM upcoming_events WHERE id = $1`, [req.params.id]);
  res.json({ ok: true });
});

// -------- E1RMs --------
router.get('/e1rms', async (req, res) => {
  const { rows } = await query(`SELECT * FROM estimated_maxes ORDER BY e1rm_kg DESC`);
  res.json(rows);
});

// -------- PLATE INVENTORY --------
router.get('/plates', async (req, res) => {
  const { rows } = await query(`SELECT * FROM plate_inventory ORDER BY equipment, plate_kg DESC`);
  res.json(rows);
});

router.put('/plates', async (req, res) => {
  // Replace entire inventory
  const { plates } = req.body;
  await query(`DELETE FROM plate_inventory`);
  for (const p of plates) {
    await query(
      `INSERT INTO plate_inventory (equipment, plate_kg, pair_count, notes) VALUES ($1,$2,$3,$4)`,
      [p.equipment, p.plate_kg, p.pair_count, p.notes || null]
    );
  }
  res.json({ ok: true });
});

// -------- ATHLETE --------
router.get('/athlete', async (req, res) => {
  const { rows } = await query(`SELECT * FROM athlete LIMIT 1`);
  res.json(rows[0]);
});

router.patch('/athlete', async (req, res) => {
  const fields = ['bodyweight_kg', 'body_fat_pct', 'lean_mass_kg', 'age', 'long_term_goal'];
  const updates = [];
  const values = [];
  let i = 1;
  for (const f of fields) {
    if (req.body[f] !== undefined) {
      updates.push(`${f} = $${i++}`);
      values.push(req.body[f]);
    }
  }
  if (!updates.length) return res.json({ ok: true });
  await query(`UPDATE athlete SET ${updates.join(', ')}, updated_at = now()`, values);
  res.json({ ok: true });
});

export default router;
