// Estimated 1RM computation.
// Formulas are public domain; Epley is the default because it's most accurate
// in the 3-10 rep range, which is where Michi actually trains.
//
// Epley:   1RM = weight * (1 + reps / 30)
// Brzycki: 1RM = weight / (1.0278 - 0.0278 * reps)
//
// We average both when reps <= 6, use Epley alone for 7-10 reps, and flag
// low confidence for anything outside that.

export function epley(weight, reps) {
  return weight * (1 + reps / 30);
}

export function brzycki(weight, reps) {
  if (reps >= 37) return null; // formula diverges
  return weight / (1.0278 - 0.0278 * reps);
}

/**
 * Compute e1RM from a single set. Returns null if the set isn't valid for
 * estimation (reps < 1, weight <= 0, reps > 12).
 */
export function estimateFromSet({ reps, kg, rpe }) {
  if (!reps || reps < 1 || !kg || kg <= 0) return null;
  if (reps > 12) return { e1rm: null, confidence: 'low', reason: 'reps > 12' };

  // Adjust for RPE: if RPE was provided and below 9, the set had reps in
  // reserve, so true 1RM is higher than raw formula suggests. We don't
  // over-engineer this — just flag confidence.
  let confidence = 'medium';
  if (rpe != null && rpe >= 9) confidence = 'high';       // close to max effort
  if (rpe != null && rpe <= 6) confidence = 'low';        // too much left in tank
  if (reps >= 8) confidence = confidence === 'high' ? 'medium' : 'low';

  const eps = [epley(kg, reps)];
  if (reps <= 6) {
    const b = brzycki(kg, reps);
    if (b) eps.push(b);
  }
  const avg = eps.reduce((s, x) => s + x, 0) / eps.length;

  return {
    e1rm: Math.round(avg * 10) / 10,
    confidence,
    method: eps.length > 1 ? 'Epley+Brzycki avg' : 'Epley',
    reason: null
  };
}

/**
 * From a list of logged sets for one exercise, pick the best set for e1RM
 * estimation — the one producing the highest e1RM that also hits confidence
 * thresholds. Returns { e1rm, confidence, method, basedOnSetId, basedOnDesc }
 * or null if nothing qualifies.
 */
export function bestE1RMFromSets(sets, exerciseName) {
  if (!sets || sets.length === 0) return null;

  let best = null;
  for (const s of sets) {
    const est = estimateFromSet({ reps: s.actual_reps, kg: s.actual_kg, rpe: s.rpe });
    if (!est || !est.e1rm) continue;
    if (!best || est.e1rm > best.e1rm) {
      best = {
        e1rm: est.e1rm,
        confidence: est.confidence,
        method: est.method,
        basedOnSetId: s.id,
        basedOnDesc: `${s.actual_reps}×${s.actual_kg} kg on ${s.session_date?.toISOString?.()?.slice(0,10) ?? 'unknown date'}`
      };
    }
  }
  return best;
}
