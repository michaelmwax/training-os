// Build the coaching_context JSON that the AI coach expects.
// This is the single source of truth for what state gets sent to Claude.

import { query } from '../db/client.js';

export async function buildCoachingContext({ lookbackSessions = 5 } = {}) {
  const [athleteRes, sessionsRes, checkInRes, goalsRes, sportRes, eventsRes, e1rmRes, plansRes] = await Promise.all([
    query(`SELECT * FROM athlete LIMIT 1`),
    query(`
      SELECT s.id, s.session_date, s.session_rpe, s.note, p.name AS plan_name
      FROM sessions s
      LEFT JOIN plans p ON p.id = s.plan_id
      WHERE s.completed_at IS NOT NULL
      ORDER BY s.session_date DESC
      LIMIT $1
    `, [lookbackSessions]),
    query(`
      SELECT * FROM check_ins ORDER BY collected_at DESC LIMIT 1
    `),
    query(`
      SELECT * FROM goals WHERE status IN ('active','achieved') ORDER BY updated_at DESC
    `),
    query(`
      SELECT * FROM sport_load_weeks
      WHERE week_start >= CURRENT_DATE - INTERVAL '14 days'
      ORDER BY week_start DESC
    `),
    query(`
      SELECT * FROM upcoming_events
      WHERE start_date >= CURRENT_DATE
      ORDER BY start_date ASC
    `),
    query(`SELECT * FROM estimated_maxes`),
    query(`SELECT * FROM plans WHERE is_active = true ORDER BY created_at DESC`)
  ]);

  const athlete = athleteRes.rows[0];

  // Load sets for each recent session
  const sessionIds = sessionsRes.rows.map((s) => s.id);
  const setsBySession = {};
  if (sessionIds.length > 0) {
    const setsRes = await query(
      `SELECT * FROM session_sets WHERE session_id = ANY($1::uuid[]) ORDER BY session_id, set_number`,
      [sessionIds]
    );
    for (const set of setsRes.rows) {
      (setsBySession[set.session_id] ||= []).push(set);
    }
  }

  const lastWeek = sportRes.rows[0];
  const thisWeek = sportRes.rows[1] ?? lastWeek;

  return {
    athlete: {
      name: athlete.name,
      bodyweight_kg: Number(athlete.bodyweight_kg),
      bodyFat_pct: athlete.body_fat_pct ? Number(athlete.body_fat_pct) : null,
      leanMass_kg: athlete.lean_mass_kg ? Number(athlete.lean_mass_kg) : null,
      age: athlete.age,
      sex: athlete.sex,
      rehabHistory: athlete.rehab_history ?? [],
      trainingAge_years: athlete.training_age_years
    },
    goals: {
      longTerm: athlete.long_term_goal,
      active: goalsRes.rows.map((g) => ({
        text: g.text,
        exercise: g.exercise_name,
        target: g.target_value,
        targetDate: g.target_date,
        status: g.status,
        type: g.type,
        achievedDate: g.achieved_at
      }))
    },
    sportLoad: {
      lastWeek_hours: lastWeek ? Number(lastWeek.neuromuscular_hours) + Number(lastWeek.aerobic_hours) : 0,
      nextWeek_plannedHours: thisWeek ? Number(thisWeek.neuromuscular_hours) + Number(thisWeek.aerobic_hours) : 0,
      neuromuscular_hours: lastWeek ? Number(lastWeek.neuromuscular_hours) : 0,
      aerobic_hours: lastWeek ? Number(lastWeek.aerobic_hours) : 0,
      primary: ['surf', 'mtb', 'road', 'tennis'],
      upcomingEvents: eventsRes.rows.map((e) => ({
        name: e.name,
        start: e.start_date,
        end: e.end_date,
        priority: e.priority,
        type: e.event_type
      }))
    },
    recentSessions: sessionsRes.rows.map((s) => {
      const sets = setsBySession[s.id] || [];
      // Group sets by exercise
      const byEx = {};
      for (const set of sets) {
        const key = set.plan_exercise_id || set.exercise_name;
        (byEx[key] ||= {
          id: set.plan_exercise_id,
          name: set.exercise_name,
          setsLogged: []
        }).setsLogged.push({
          reps: set.actual_reps,
          kg: set.actual_kg ? Number(set.actual_kg) : null,
          rpe: set.rpe ? Number(set.rpe) : null,
          isTopSet: set.is_top_set
        });
      }
      return {
        date: s.session_date,
        planName: s.plan_name,
        sessionRPE: s.session_rpe ? Number(s.session_rpe) : null,
        note: s.note,
        exercises: Object.values(byEx)
      };
    }),
    estimatedMaxes: Object.fromEntries(
      e1rmRes.rows.map((r) => [
        r.exercise_name,
        {
          e1RM_kg: Number(r.e1rm_kg),
          method: r.method,
          basedOn: r.based_on_desc,
          confidence: r.confidence,
          lastUpdated: r.last_updated
        }
      ])
    ),
    checkIn: checkInRes.rows[0]
      ? {
          collectedAt: checkInRes.rows[0].collected_at,
          recoveryQuality: checkInRes.rows[0].recovery_quality,
          jointPain: checkInRes.rows[0].joint_pain || [],
          lifeLoadNext7Days: checkInRes.rows[0].life_load_next_7_days,
          motivation: checkInRes.rows[0].motivation,
          notes: checkInRes.rows[0].notes
        }
      : null,
    activePlans: plansRes.rows.map((p) => ({
      id: p.id,
      name: p.name,
      phase: p.phase
    }))
  };
}
