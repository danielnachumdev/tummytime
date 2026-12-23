# tummytime

**Log the day. Keep the moments.**

tummytime is a family baby-tracking PWA you run yourself. Co-parents share one care log; milestones and memories live in a private album — not buried in a chat thread.

https://github.com/user-attachments/assets/b2ed1acb-a88c-4877-b7d4-ac888ef82852

<p align="center">
  <img src="services/web/public/landing/phone-log.en.webp" alt="tummytime quick log on a phone" width="280" />
  &nbsp;&nbsp;
  <img src="services/web/public/landing/desktop-album.en.webp" alt="tummytime milestone album on desktop" width="560" />
</p>

<p align="center"><em>Phone quick-log · desktop album — fictional demo data only.</em></p>

## The problem

Care happens across phones, shifts, and half-asleep nights. Spreadsheets and group chats lose the timeline; baby apps often want a cloud you do not control.

## What tummytime is

A small family stack: FastAPI + SQLite API and a Vite/React PWA. One family, multiple babies, shared parent access. Session cookie for the SPA; optional Bearer API tokens for agents. English and Hebrew UI. You host it — Compose locally, or your own VPS.

## What you get

- **Quick log** — feeds, diapers, sleep, tummy time, and more, with a day-grouped diary
- **Private album** — milestones and memories as a page-turning book; export paths for print partners
- **Growth & firsts** — WHO percentiles, tips, firsts reel, printable week sheet
- **Wrapped** — a year-in-review story from what you actually logged
- **Reminders** — soft Web Push nudges you can tune in Settings
- **Agent-ready** — mint `tt_…` API tokens with optional downscope roles

## Features

| Capability | Status |
|------------|--------|
| Care event log + day-grouped diary | ✅ |
| Milestone / memory album (page turns, share links) | ✅ |
| Growth vs WHO percentiles | ✅ |
| Daily routine checklist | ✅ |
| Year-in-review Wrapped | ✅ |
| Web Push reminders & care nudges | ✅ |
| Bilingual UI (`en` / `he`) | ✅ |
| Installable PWA | ✅ |
| API tokens for agents | ✅ |
| Lupa album export (desktop `.epb` + online MCP) | ✅ |

✅ shipped

## Try it

Needs **Python 3.12+**, **Node 22.22+**, and optionally Docker Compose.

```bash
git clone https://github.com/danielnachumdev/tummytime.git && cd tummytime

# API
cd services/api
uv sync --group dev
uv run alembic upgrade head
uv run tummytime
# → http://127.0.0.1:8000/api/v1/health

# UI (separate terminal)
cd services/web
npm install && npm run dev
# → http://127.0.0.1:5173/  (proxies /api → :8000)
```

Compose: `docker compose up --build` → UI `http://127.0.0.1:8088/`.

Override `SESSION_SECRET` / `TOKEN_PEPPER` for non-dev use (see `services/api/.env.example`).

Whoever runs a deployment is its operator. Set `PRIVACY_OPERATOR_NAME` and `PRIVACY_CONTACT_EMAIL` so the public `/privacy` page names you and shows how to reach you (served by `GET /api/v1/site-info`). Left empty, the page uses generic "whoever runs this site" wording.

### AI agent API tokens

Parents can mint Bearer tokens under **Settings → API tokens**. The raw secret (`tt_…`) is shown once; only a peppered hash is stored:

```bash
curl -sS -H "Authorization: Bearer tt_…" \
  http://127.0.0.1:8000/api/v1/babies
```

Optional roles downscope permissions (e.g. `agent_care` for care-event logging only). See [`AGENTS.md`](AGENTS.md).

## PII

This repo is **public**. Never commit real family names, emails, birth dates, photos, audio, or production databases. Use fictional demo data only (e.g. `@example.com`).

UI PR Proof screenshots: local helpers under [`scripts/pr_screenshots/`](scripts/pr_screenshots/AGENTS.md).

## License

[MIT](LICENSE) © danielnachumdev

## Develop

Implementation guide, auth model, migrations, and deploy notes: **[`AGENTS.md`](AGENTS.md)**.

```bash
cd services/api && uv run ruff check src tests && uv run pytest -q
cd services/web && npm test && npm run build
```
