# Tummytime

Family baby-tracking PWA: care events, growth vs WHO percentiles, milestones, development tips, music, and customizable Web Push reminders.

**Deploy / Raft / secrets:** private [`tummytime-deploy`](https://github.com/danielnachumdev/tummytime-deploy) (not this repo).

## Stack

| Piece | Role |
| ----- | ---- |
| `services/api` | FastAPI + SQLite + Alembic + VAPID Web Push |
| `services/web` | Vite / React / TypeScript PWA (`vite-plugin-pwa`) |
| Compose | Local multi-service run; nginx proxies `/api` → API |

## Local development

```bash
# API
cd services/api
uv sync --group dev
uv run alembic upgrade head
uv run tummytime
# → http://127.0.0.1:8000/api/health

# UI (separate terminal)
cd services/web
npm install && npm run dev
# → http://127.0.0.1:5173/  (proxies /api → :8000)
```

Compose: `docker compose up --build` → UI `http://127.0.0.1:8088/`.

Override `SESSION_SECRET` / `TOKEN_PEPPER` for non-dev use (see `services/api/.env.example`).

### AI agent API tokens

Parents can mint Bearer tokens under **Settings → API tokens**. The raw secret (`tt_…`) is shown once; only a peppered hash is stored. Agents call the same family APIs with:

```bash
curl -sS -H "Authorization: Bearer tt_…" \
  http://127.0.0.1:8000/api/babies
```

Optional roles downscope permissions (e.g. `agent_care` for care-event logging only). See `AGENTS.md`.

## PII

This repo is **public**. Never commit real family names, emails, birth dates, photos, audio, or production databases. Use fictional demo data only (e.g. `@example.com`).

For UI PR Proof screenshots, use the local helpers under [`scripts/pr_screenshots/`](scripts/pr_screenshots/AGENTS.md) (seed → capture selected routes → attach into the PR description).
