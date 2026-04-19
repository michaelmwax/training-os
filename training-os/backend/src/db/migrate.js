// Simple idempotent migration: run schema.sql.
// For a real project you'd use node-pg-migrate; for a single-athlete tool, this is enough.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import pool from './client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function migrate() {
  const sql = await readFile(join(__dirname, 'schema.sql'), 'utf-8');
  console.log('Running schema.sql...');
  await pool.query(sql);
  console.log('✓ Schema applied.');

  // Seed the athlete row if empty.
  const { rows } = await pool.query('SELECT COUNT(*)::int AS n FROM athlete');
  if (rows[0].n === 0) {
    console.log('Seeding Michi athlete row...');
    await pool.query(`
      INSERT INTO athlete (name, bodyweight_kg, body_fat_pct, lean_mass_kg, age, sex, training_age_years, rehab_history, long_term_goal)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `, [
      'Michi',
      71.4, 8.3, 37.8, 34, 'M', 15,
      JSON.stringify(['LWS rehab phase 1 and 3 completed Dec 2025']),
      'Stay strong, lean, injury-free to surf/cycle/run/tennis into 70s. Peter Attia longevity frame.'
    ]);
    console.log('✓ Athlete seeded.');

    // Seed default plate inventory (adjust in UI later)
    const plates = [
      { eq: 'LH', kg: 20, n: 2 }, { eq: 'LH', kg: 15, n: 2 },
      { eq: 'LH', kg: 10, n: 4 }, { eq: 'LH', kg: 5, n: 4 },
      { eq: 'LH', kg: 2.5, n: 4 }, { eq: 'LH', kg: 1.25, n: 4 },
    ];
    for (const p of plates) {
      await pool.query(
        'INSERT INTO plate_inventory (equipment, plate_kg, pair_count) VALUES ($1,$2,$3)',
        [p.eq, p.kg, p.n]
      );
    }
    console.log('✓ Default plate inventory seeded.');
  }

  await pool.end();
  console.log('✓ Done.');
}

migrate().catch((err) => {
  console.error(err);
  process.exit(1);
});
