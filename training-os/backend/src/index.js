import 'dotenv/config';
import express from 'express';
import cors from 'cors';

import plansRouter from './routes/plans.js';
import sessionsRouter from './routes/sessions.js';
import coachRouter from './routes/coach.js';
import checkinsRouter from './routes/checkins.js';
import miscRouter from './routes/misc.js';

const app = express();

app.use(cors({
  origin: process.env.FRONTEND_ORIGIN || '*',
  credentials: false
}));
app.use(express.json({ limit: '25mb' }));

// Minimal shared-secret auth. Single athlete, no user accounts.
app.use((req, res, next) => {
  // Health check is always public
  if (req.path === '/health') return next();
  const auth = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!process.env.ATHLETE_SECRET) return next(); // dev mode, no secret set
  if (auth !== process.env.ATHLETE_SECRET) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  next();
});

app.get('/health', (req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

app.use('/plans', plansRouter);
app.use('/sessions', sessionsRouter);
app.use('/coach', coachRouter);
app.use('/checkins', checkinsRouter);
app.use('/', miscRouter);

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'internal error' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Training OS API listening on :${PORT}`);
});
