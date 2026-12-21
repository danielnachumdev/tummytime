# AGENTS.md

Orientation for coding agents working in **tummytime**.

Product pitch: [`README.md`](README.md). Deploy: private [`tummytime-deploy`](https://github.com/danielnachumdev/tummytime-deploy).

---

## Orientation

| Question | Answer |
| -------- | ------ |
| What is this? | Family baby tracker PWA: FastAPI + SQLite API, Vite/React/TS SPA |
| Services | `services/api` (FastAPI), `services/web` (SPA + nginx) |
| API entry | `uv run tummytime` / image entrypoint runs Alembic then uvicorn |
| Migrations | `cd services/api && uv run alembic upgrade head` |
| SPA | Vite React TS PWA (`vite-plugin-pwa` injectManifest); Compose nginx proxies `/api` |
| Compose | Root [`compose.yml`](compose.yml) |
| Images | CD pushes `ghcr.io/danielnachumdev/tummytime-api` + `tummytime-web` |
| VPS deploy | Private `tummytime-deploy` — Raft only |
| Secrets | Never commit tokens, VAPID keys, live DB, or operator inventory |

## PII-safe (public repo)

Public GitHub must never contain real family data. Apply to **code, fixtures, screenshots, commit messages, PR titles/bodies, comments, and CI logs**.

- Use fictional only: `@example.com`, fake baby/parent names, invented track titles
- Never include real: names, birth dates, photos, WhatsApp exports, uploaded audio, playlist/track titles from the household library, production URLs with personal content, or DB dumps
- Prefer generic wording in PR writeups (“a YouTube track”, “demo baby”) — do not name real media or people
- Live secrets and host inventory stay in **tummytime-deploy**

## Releases / CD

- Semver comes from PR labels (`bumpPatch` / `bumpMinor` / `bumpMajor` / `noBump`) via `danielnachumdev/actions` `semver-cd`.
- **Default label is `bumpPatch`.** Use it for almost every PR (fixes, small features, UI polish, migrations that are not a large product surface). Reserve `bumpMinor` for clearly user-visible capability expansions worth a minor semver, `bumpMajor` for breaking changes, and `noBump` only when the release must not bump (docs/CI-only with no ship). Do not default new feature PRs to `bumpMinor`.
- CD builds a wheel with `scripts/release/build_release_wheel.sh` (required by semver-cd) then pushes GHCR images.
- Do not replace `build-command` with a bare `echo` — releases will fail after resolving the next version.
- **Bake into images:** CD passes release semver as `TUMMYTIME_VERSION` (API image ENV + `/app/TUMMYTIME_VERSION`) for Settings / `GET /api/v1/version`. Git SHA stays in `TUMMYTIME_BUILD_ID` for stale-SW refresh only — never use a SHA as the human version. On `noBump`, bake the latest `vX.Y.Z` tag (not the commit short SHA). Local/dev without bake falls back to package `__version__`.

## Auth model

- Register creates a **family** + `parent` membership; the **first** registered user gets the system RBAC role `app_admin` (`user_roles` → permission `app:admin`, exposed on `GET /api/v1/auth/me` as `permissions` / derived `is_app_admin`)
- One family per user; every membership holds a membership role (`parent` system role or an admin-defined custom role). App-scoped roles (`app_admin`) are assigned via `user_roles`, not a users table flag
- **App admin** (Settings → Admin console, `/api/v1/admin/*`): gated by `app:admin`; users + membership role assignment, app-admin promote/demote via RBAC (never the last enabled admin), custom roles (system roles read-only; custom deletable only when unassigned), families (create / rename / move users / delete with all data + media), disable accounts (blocks login, revokes sessions, tokens, push)
- **Closed beta:** public registration is open only when no users exist. After that, strangers request a family space (`POST /api/v1/auth/beta-requests`); app admin lists / approves / rejects at `/api/v1/admin/beta-requests`. Approve creates a family and a bound parent invite
- **Invites:** app admin can invite into any family or mint a new-family parent invite (`/api/v1/admin/invites`, `/api/v1/admin/invites/new-family`). Parents with session permission `family:invite` can invite a co-parent into their own family (`/api/v1/family/invites`). API tokens never receive `family:invite`. Existing-account emails are rejected — move the user instead
- Admin endpoints require a **session cookie**; API tokens never receive `app:admin` (403)
- Multiple **babies** per family; all parents share full access
- Session cookie auth (`tummytime_session`) for the SPA; cookie carries `users.session_epoch` so disabling an account invalidates live sessions
- **API tokens** (Settings → API tokens): mint Bearer tokens for AI agents
  - Prefix `tt_`; stored hashed with `TOKEN_PEPPER` (plaintext shown once at create)
  - Optional downscope role: `agent_worker`, `agent_readonly`, `agent_care` (or full = same as parent)
  - `Authorization: Bearer <token>` accepted on protected family APIs alongside cookies
  - Endpoints: `GET|POST /api/v1/tokens`, `GET /api/v1/tokens/roles`, `POST /api/v1/tokens/{id}/revoke`
  - Example: `curl -H "Authorization: Bearer tt_…" http://127.0.0.1:8000/api/v1/babies`

## Web Push

VAPID + `pywebpush`. Empty keys → generate `vapid.json` beside SQLite for local/dev. Client: Settings → enable push. iOS requires Home Screen install. Reminder scheduler runs in the API process.

## Stale-bundle / SW refresh

Adapted from **raft** (`src/spa/vite.config.ts` `raftBuildId`, `src/spa/src/shared/api/buildRefresh.ts`, `BuildIdMiddleware` / `ServeBuildId`). Waymark/tummytime already bake the same CD SHA as `TUMMYTIME_BUILD_ID` into both images (deploy combine fails on mismatch); this wires the SPA to use it.

- CD passes `TUMMYTIME_BUILD_ID=<git sha>` into API + web image builds.
- Vite bakes that id into the bundle (`__TUMMYTIME_BUILD_ID__`) and emits `build.json` (not precached). Local `npm run build` without the env uses a build-time id; API has no header → refresh stays inert.
- API `BuildIdMiddleware` sends `X-Tummytime-Build` on every HTTP response when a build id is set (`TUMMYTIME_BUILD_ID` env or `/app/TUMMYTIME_BUILD_ID`).
- `api.request` compares the header to the bundle id; on mismatch drops service workers + caches and reloads (once per served id per tab via `sessionStorage`), deferred while a dialog/field is focused.
- Dev (`vite` / no baked id / no header): no forced refresh.

## Conventions

- Prefer SQLite-lean schema
- Each service owns its Dockerfile under `services/<name>/`
- Raft / host / TLS / live env live only in **tummytime-deploy**
- UI: `en` + `he` locales; Hebrew mirrors English keys
- **UI PR screenshots (hard gate — required):** any PR that changes SPA appearance or interaction is **not done** until Proof screenshots are attached. Agents **must** use the `pr-screenshots` skill and [`pr-screenshots.yaml`](pr-screenshots.yaml) (see [`scripts/pr_screenshots/AGENTS.md`](scripts/pr_screenshots/AGENTS.md)): `proof` for before/after, or `demo up` → `capture --shots …` → `attach` (`gh pr edit --attach` into the PR **body**). Run `capa install` first. Do **not** open/mark ready a UI PR without them; do **not** skip with “screenshots later,” manual phone photos, or `gh pr comment --attach`. Capture **before** (from `main` / merge-base) and **after** (PR branch) of **only the changed surfaces**; label Before vs After. Seed dummy data only (`@example.com`, fictional names); never prod. Pure non-UI PRs (API-only, CI, docs with no SPA impact) may skip.
