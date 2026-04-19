# Deploying Training OS to Railway

Step-by-step. This is a **monorepo with two services** — backend and frontend — deployed as separate Railway services from the same repo.

Estimated time: 20–30 minutes first time, <5 minutes for redeploys.

---

## Critical: avoiding the Railpack error

If you connect the repo without setting **Root Directory first**, Railway's auto-detector (Railpack) scans the repo root, sees both `/backend` and `/frontend`, and fails with *"Error creating build plan with Railpack."*

**The fix is order-of-operations.** For each service, set **Root Directory** *before* the first build. Instructions below enforce this.

---

## Prerequisites

- Railway account ([railway.app](https://railway.app))
- Anthropic API key ([console.anthropic.com](https://console.anthropic.com))
- This repo pushed to GitHub

---

## Step 1 — Create the Railway project

Dashboard → **New Project** → **Empty Project** (NOT "Deploy from GitHub repo" — we want to add services manually to control order).

Name it `training-os`.

---

## Step 2 — Add Postgres

- **+ New** → **Database** → **Add PostgreSQL**
- Wait ~30s for provisioning. No configuration needed.

---

## Step 3 — Add the BACKEND service

1. **+ New** → **GitHub Repo** → select your `training-os` repo
2. **BEFORE the first build starts**, immediately click the new service → **Settings** tab
3. Scroll to **Source** section → find **Root Directory** → set to: `/backend`
4. Still in Settings → **Build** section → confirm:
   - **Builder:** Dockerfile
   - **Dockerfile Path:** `Dockerfile`  *(relative to Root Directory, so just `Dockerfile`)*
5. Scroll up — this should have triggered a new build attempt. If you were too late and it already failed with Railpack, just click **Redeploy** after saving the Root Directory setting.
6. **Variables** tab → add:
   ```
   DATABASE_URL      = ${{Postgres.DATABASE_URL}}
   ANTHROPIC_API_KEY = sk-ant-...
   ATHLETE_SECRET    = <run: openssl rand -hex 32 — keep a copy, you'll need it for login>
   FRONTEND_ORIGIN   = *
   NODE_ENV          = production
   ```
   *(`FRONTEND_ORIGIN = *` is temporary. We'll lock it down in Step 5.)*
7. **Settings** → **Networking** → **Generate Domain**. Copy the URL (e.g. `https://training-os-backend.up.railway.app`). You'll need it in Step 4.
8. Wait for the build to finish green. First build is ~2 minutes.

### Run the first migration

1. Backend service → **Settings** → scroll to the latest deploy → three-dot menu → **Open Shell**
2. Run:
   ```bash
   npm run migrate
   ```
3. Expected output:
   ```
   Running schema.sql...
   ✓ Schema applied.
   Seeding Michi athlete row...
   ✓ Athlete seeded.
   ✓ Default plate inventory seeded.
   ✓ Done.
   ```
4. Verify from your local terminal:
   ```bash
   curl https://<your-backend-domain>/health
   # => {"ok":true,"ts":"..."}
   ```

---

## Step 4 — Add the FRONTEND service

1. **+ New** → **GitHub Repo** → pick `training-os` again (same repo, second service)
2. **Immediately** click the service → **Settings** tab → set **Root Directory** to: `/frontend`
3. **Build** section: **Builder** = Dockerfile, **Dockerfile Path** = `Dockerfile`
4. **Variables** tab:
   ```
   VITE_API_URL = https://<your-backend-domain-from-step-3>
   ```
   *(This is baked into the JS bundle at build time — changing it later requires a rebuild.)*
5. **Settings** → **Networking** → **Generate Domain**. Copy the URL.
6. Wait for build (~1 minute).

---

## Step 5 — Lock down CORS

Go back to the backend service → **Variables** → change:
```
FRONTEND_ORIGIN = https://<your-frontend-domain-from-step-4>
```

Railway redeploys the backend automatically.

---

## Step 6 — First login

1. Open the frontend URL in your browser
2. Dashboard will likely show "Error: unauthorized" — that's expected, no secret is set yet
3. Click **Settings** (sidebar) → **API secret** section
4. Paste the `ATHLETE_SECRET` value from Step 3 → **Save**
5. Go back to **Dashboard** — it should load

---

## Step 7 — Seed your actual data

1. **Settings → Plate inventory** — adjust to match your actual gym plates (defaults are the European standard set)
2. **Settings → Athlete** — update bodyweight/BF%/lean mass if the seed values are stale
3. **Plans → Upload coach plan** — upload your current Trigonum Excel or MTM PDF. Claude parses it in ~10 seconds, you review the parsed blocks, then save.
4. **Session** → pick the plan you just uploaded → **Start session** → log sets as you train
5. After 3 completed sessions, the Dashboard will prompt for a check-in

---

## Ongoing operations

### Redeploying after code changes

```bash
git add . && git commit -m "..." && git push
```

Railway auto-deploys both services on push. No manual step.

### Migrations after schema changes

The migration runner uses `CREATE TABLE IF NOT EXISTS` patterns where possible, so re-running is mostly idempotent. For additive changes (new tables/columns), push and re-run `npm run migrate` in the backend shell.

For destructive changes, you'll need to write proper migrations — at that point, consider switching to `node-pg-migrate`.

### Backing up the database

Manual backup from your local machine:
```bash
# Get DATABASE_PUBLIC_URL from Postgres service → Variables
pg_dump "postgresql://postgres:...@....proxy.rlwy.net:PORT/railway" > backup-$(date +%F).sql
```

Railway Hobby plan includes automated daily backups.

### Logs & coach call audit

- **Live logs:** any service → **Deployments** → latest → **View Logs**
- **Coach call history** is persisted in the `coach_calls` table with full input/output JSON. Query via the Postgres shell:
  ```sql
  SELECT called_at, mode, tokens_input, tokens_output, error
  FROM coach_calls ORDER BY called_at DESC LIMIT 20;
  ```

---

## Cost expectations

- **Railway Hobby plan** ($5/month credit): covers Postgres + 2 small services easily for single-user traffic
- **Anthropic API** (Claude Opus 4.7):
  - Typical progression coach call: ~2–3k input + ~1k output tokens → roughly $0.10–0.15
  - Typical plan parse (once per upload): ~0.15–0.25
  - At 2 coach calls per week + occasional parses: ~$1–2/month

---

## Troubleshooting

### "Error creating build plan with Railpack"

Root Directory wasn't set before the first build. Fix: **Settings → Source → Root Directory** = `/backend` (or `/frontend`), then click **Redeploy**. The `Dockerfile` and `railway.json` inside each subdirectory tell Railway exactly how to build.

### Build succeeds but health check fails

- Check backend logs for `Could not extract system prompt from coach-prompt-v2.md` — means the prompt file didn't make it into the image. Verify `backend/prompts/coach-prompt-v2.md` exists in the repo.
- Check `DATABASE_URL` is set to `${{Postgres.DATABASE_URL}}` (with the `${{ }}` reference syntax, not a literal string)

### "unauthorized" on every API call from the frontend

The `ATHLETE_SECRET` stored in your browser's localStorage doesn't match the backend's env var. Open **Settings → API secret**, paste the correct value, save.

### "CORS error" in browser console

Backend's `FRONTEND_ORIGIN` env var doesn't match your frontend URL. Update it in backend Variables, wait for auto-redeploy.

### Parser returns "invalid JSON" on plan upload

Claude occasionally produces malformed JSON on highly ambiguous inputs. Check the error response's `rawText` field — usually obvious what went wrong. Re-upload a cleaner scan, or edit the parsed JSON manually in the review step before saving.

### e1RMs not refreshing after a session

e1RM refresh runs on **session completion** (when you hit "Complete session"). Started-but-never-completed sessions don't trigger it. Open the session from the dashboard, complete it properly.

### VITE_API_URL was wrong at build time

Vite inlines `VITE_API_URL` at build time, so it's baked into the compiled JS. Updating the env var after the build does nothing. Fix: update the var in the frontend service's Variables, then **Settings → Redeploy**.

---

## Rolling back

Railway keeps the last 10 deploys per service:
1. Service → **Deployments** tab
2. Find the last green deploy
3. Three-dot menu → **Redeploy**

Backend and frontend roll back independently, so you can revert one without the other.
