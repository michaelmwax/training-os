# Training OS

A full-stack, AI-powered strength training system built for one athlete (Michi Wax) with the 40-year longevity frame.

**Stack:** React (Vite) + Express + Postgres + Claude API, deployed on Railway.

## What it does

1. **Logs training sessions** — set-by-set reps, load, RPE, joint pain flags
2. **Uploads coach plans** — accepts Trigonum Excel templates, MTM PDFs, Word docs, and photos of printed plans; Claude parses them into the internal schema
3. **Runs check-ins** — every 3rd session, collects recovery / joint pain / life load / motivation
4. **Calls the AI coach** — sends structured coaching context to Claude (the v2 prompt), ingests JSON response with progression suggestions + goals + flags
5. **Shows a diff** — per-exercise accept/reject; rejections logged for AI coach learning
6. **Computes e1RM locally** — Epley formula on top sets; never asks the LLM to do arithmetic
7. **Snaps plate loads** — prescribed loads rounded to what's actually buildable with Michi's plate inventory

## Architecture

```
┌──────────────┐      HTTPS       ┌──────────────────┐
│  React SPA   │ ───────────────▶ │  Express API     │
│  (frontend)  │                  │                  │
└──────────────┘                  │  ┌────────────┐  │
                                  │  │ Claude API │  │
                                  │  └────────────┘  │
                                  │                  │
                                  │  ┌────────────┐  │
                                  │  │  Postgres  │  │
                                  │  └────────────┘  │
                                  └──────────────────┘
```

## Repo layout

```
training-os/
├── backend/                  Express API
│   ├── src/
│   │   ├── routes/           HTTP endpoints
│   │   ├── services/         Claude, parser, e1RM, plate-snap
│   │   ├── db/               Postgres client + migrations
│   │   └── index.js          Entry point
│   ├── prompts/
│   │   └── coach-prompt-v2.md  AI coach system prompt (loaded at startup)
│   ├── package.json
│   ├── Dockerfile
│   └── railway.json
├── frontend/                 React + Vite SPA
│   ├── src/
│   │   ├── components/       UI primitives
│   │   ├── pages/            Top-level views
│   │   ├── lib/              API client, utils
│   │   └── main.jsx
│   ├── package.json
│   ├── vite.config.js
│   ├── Dockerfile
│   └── railway.json
├── docs/
│   ├── coach-prompt-v2.md    Reference copy of the prompt (source of truth)
│   └── DEPLOY.md             Railway deployment walkthrough
└── README.md
```

Note: the coach prompt lives in two places — `backend/prompts/` (loaded at runtime) and `docs/` (reference / easier to read on GitHub). Keep them in sync, or symlink one from the other if you prefer a single source.

## Quick start (local dev)

Prereqs: Node 20+, Postgres 15+, an Anthropic API key.

```bash
# 1. Install
cd backend && npm install
cd ../frontend && npm install

# 2. Configure backend
cd ../backend
cp .env.example .env
# Edit .env: set DATABASE_URL, ANTHROPIC_API_KEY, ATHLETE_SECRET

# 3. Run migrations
npm run migrate

# 4. Start both
cd ../backend && npm run dev   # :3001
cd ../frontend && npm run dev  # :5173
```

Open http://localhost:5173.

## Deploying to Railway

See [docs/DEPLOY.md](docs/DEPLOY.md) for the full step-by-step. TL;DR:

1. Create Railway project, add Postgres plugin
2. Deploy backend service (from `/backend`, expose port, set env vars)
3. Deploy frontend service (from `/frontend`, set `VITE_API_URL`)
4. Run migrations once via Railway's run shell
5. Visit frontend URL

## The coach prompt

The AI coach is one Claude call with a carefully structured system prompt. See [docs/coach-prompt-v2.md](docs/coach-prompt-v2.md) for the full prompt, literature grounding, and output schema.
