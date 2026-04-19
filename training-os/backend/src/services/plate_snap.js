// Plate snapping: given a prescribed load and available plates, find the
// nearest achievable weight. Barbell weight is assumed to be 20 kg for LH;
// dumbbell inventory is handled differently (usually fixed increments).

import { query } from '../db/client.js';

const BAR_WEIGHT = { LH: 20, SZ: 7.5 }; // Langhantel / SZ-curl bar

/**
 * Build every achievable barbell weight from plate inventory.
 * Returns a sorted array of total loads (bar + plates).
 */
async function buildableBarbellLoads(equipment = 'LH') {
  const { rows } = await query(
    `SELECT plate_kg, pair_count FROM plate_inventory WHERE equipment = $1`,
    [equipment]
  );
  const bar = BAR_WEIGHT[equipment] ?? 20;
  if (rows.length === 0) return [bar];

  // Each plate pair adds 2 × plate_kg to the bar. Expand to individual pair-uses.
  const pairs = [];
  for (const r of rows) {
    for (let i = 0; i < r.pair_count; i++) pairs.push(Number(r.plate_kg));
  }

  // Subset sums over pairs (bounded — most gyms have <20 distinct plate pairs).
  const sums = new Set([0]);
  for (const p of pairs) {
    const next = new Set(sums);
    for (const s of sums) next.add(s + 2 * p);
    sums.clear();
    for (const s of next) sums.add(s);
  }

  return [...sums].map((s) => s + bar).sort((a, b) => a - b);
}

/**
 * Snap a target load to the nearest achievable one. Returns
 * { snapped_kg, delta_kg, exact }.
 */
export async function snapLoad(target_kg, equipment = 'LH') {
  // For dumbbells/kettlebells, default to 0.5 kg increments (most home gyms).
  if (['KH', 'KB', 'BW', 'Cable', 'Machine'].includes(equipment)) {
    const snapped = Math.round(target_kg * 2) / 2;
    return { snapped_kg: snapped, delta_kg: snapped - target_kg, exact: snapped === target_kg };
  }

  const loads = await buildableBarbellLoads(equipment);
  if (loads.length === 0) {
    return { snapped_kg: target_kg, delta_kg: 0, exact: true };
  }

  // Find nearest load. If tied, prefer the lower one (conservative).
  let best = loads[0];
  let bestDelta = Math.abs(target_kg - best);
  for (const l of loads) {
    const d = Math.abs(target_kg - l);
    if (d < bestDelta || (d === bestDelta && l < best)) {
      best = l;
      bestDelta = d;
    }
  }

  return {
    snapped_kg: best,
    delta_kg: Number((best - target_kg).toFixed(2)),
    exact: best === target_kg
  };
}
