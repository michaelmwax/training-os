import { Router } from 'express';
import { query } from '../db/client.js';
import { callCoach } from '../services/coach.js';
import { buildCoachingContext } from '../services/context_builder.js';
import { snapLoad } from '../services/plate_snap.js';

const router = Router();

// Build the context (useful for debugging — lets the frontend show what will be sent)
router.get('/context', async (req, res) => {
  const context = await buildCoachingContext();
  res.json(context);
});

// Call the AI coach
router.post('/call', async (req, res) => {
  const { mode, templateName, goalText } = req.body;
  if (!['progression', 'template', 'generate'].includes(mode)) {
    return res.status(400).json({ error: 'mode must be progression|template|generate' });
  }

  try {
    const context = await buildCoachingContext();
    const result = await callCoach(mode, context, { templateName, goalText });

    // Plate-snap each prescribed load in progression suggestions
    if (result.progressionSuggestions?.length) {
      for (const s of result.progressionSuggestions) {
        const sets = s.nextSession?.sets || [];
        // Try to look up the exercise's equipment
        let equipment = 'LH';
        if (s.planExerciseId) {
          const { rows } = await query(`SELECT equipment FROM plan_exercises WHERE id = $1`, [s.planExerciseId]);
          equipment = rows[0]?.equipment || 'LH';
        }
        for (const set of sets) {
          if (set.targetKg != null) {
            const originalKg = set.targetKg;
            const snapped = await snapLoad(originalKg, equipment);
            set.originalKg = originalKg;
            set.targetKg = snapped.snapped_kg;
            if (!snapped.exact) {
              set.snapNote = `Snapped from ${originalKg} kg (Δ ${snapped.delta_kg >= 0 ? '+' : ''}${snapped.delta_kg})`;
            }
          }
        }
      }
    }

    res.json(result);
  } catch (err) {
    console.error('coach call failed:', err);
    res.status(500).json({ error: err.message });
  }
});

// List pending suggestions (with their call context)
router.get('/suggestions', async (req, res) => {
  const { rows } = await query(`
    SELECT cs.*, cc.called_at, cc.mode
    FROM coach_suggestions cs
    JOIN coach_calls cc ON cc.id = cs.coach_call_id
    WHERE cs.status = 'pending'
    ORDER BY cc.called_at DESC
  `);
  res.json(rows);
});

// Accept or reject a suggestion. On accept with a plan_exercise_id, update
// the next session's prescribed targets (stored on the exercise row).
router.post('/suggestions/:id/decide', async (req, res) => {
  const { decision, reason } = req.body;  // 'accepted' | 'rejected' | 'modified'
  if (!['accepted', 'rejected', 'modified'].includes(decision)) {
    return res.status(400).json({ error: 'decision must be accepted|rejected|modified' });
  }

  const { rows: [updated] } = await query(`
    UPDATE coach_suggestions
    SET status = $1, decided_at = now(), rejection_reason = $2
    WHERE id = $3 RETURNING *
  `, [decision, reason ?? null, req.params.id]);

  res.json(updated);
});

// List goals proposed by the AI coach (not yet accepted)
router.get('/proposed-goals', async (req, res) => {
  const { rows } = await query(`
    SELECT * FROM goals WHERE source = 'ai_coach' AND status = 'proposed'
    ORDER BY created_at DESC
  `);
  res.json(rows);
});

export default router;
