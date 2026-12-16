# AGENTS.md — scripts/pr_screenshots

PII-safe local seed + `agent-browser` SPA screenshots for **UI PR Proof**. Dummy data only (`*@example.com`, fake baby names like “Demo Baby”). Never point these helpers at prod, a live family DB, or real birth dates / photos / audio.

## Agent rule (required — hard gate)

**Before + after for every UI PR — mandatory via these helpers.** Root [`AGENTS.md`](../../AGENTS.md) treats Proof screenshots as a hard gate. Any pull request that changes SPA appearance or interaction is **incomplete** until **before** and **after** screenshots of the changed surfaces are attached to the PR **body** (Proof section) using **this folder’s scripts** (`seed_demo.py`, `screenshots.sh`, `attach_to_pr.sh`). Opening the PR, marking it ready, asking for review, or claiming the UI work is finished without those shots is wrong — capture and attach in the same delivery as the code. Do not substitute comments, ad-hoc screenshots outside these helpers, or “will attach later.” Label files/captions clearly (`Before — …`, `After — …`). Capture “before” from `main` (or the merge-base) and “after” from the PR branch; same viewport/theme when comparing.

**Do not capture or attach every demo route.** Choose only the SPA surfaces this PR changes (or that prove the bug fix). A new page → `--shots that-page` (and `--extra` if it is not in the built-in catalog yet). A small UI tweak on Log → `--shots log`, not the whole app.

Attach those selected PNGs into the **PR description** Proof section via `attach_to_pr.sh` (`gh pr edit --attach`). **Never** use `gh pr comment --attach` for Proof screenshots.

## Flow

```bash
# 1) Local API + Vite (or Compose UI on :8088)
cd services/api && uv run tummytime          # :8000
cd services/web && npm run dev               # :5173
# Or: docker compose up --build              # UI :8088, API :8000

# 2) Seed deterministic demo family / babies / care data
python3 scripts/pr_screenshots/seed_demo.py
# → writes /tmp/tummytime-pr-demo/state.json (primary_baby_id, family_id, etc.)

# 3) Capture ONLY the shots this PR needs (light + dark by default)
scripts/pr_screenshots/screenshots.sh /tmp/tummytime-pr-shots --shots log
# Compose UI:
# TUMMYTIME_WEB_URL=http://127.0.0.1:8088 \
#   scripts/pr_screenshots/screenshots.sh /tmp/tummytime-pr-shots --shots home,settings
# New route not in the catalog yet:
# scripts/pr_screenshots/screenshots.sh /tmp/tummytime-pr-shots \
#   --shots my-page --extra my-page:/my-page

# 4) Attach those files into the PR body Proof (not comments)
scripts/pr_screenshots/attach_to_pr.sh <PR_NUMBER> \
  /tmp/tummytime-pr-shots/log-light.png#Log\ light \
  /tmp/tummytime-pr-shots/log-dark.png#Log\ dark
```

## Built-in `--shots` names

`login` · `register` · `home` · `babies` (alias of home) · `log` · `growth` · `baby-detail` (alias of growth) · `wrapped` · `music` · `settings`

`log` / `growth` / `baby-detail` / `wrapped` need seed `primary_baby_id` or `TUMMYTIME_DEMO_BABY_ID`.

Add permanent catalog entries in `screenshots.sh` when a page ships on `main`. Until then use `--extra name:/path` (or `TUMMYTIME_EXTRA_SHOTS`).

## PII rules

- Emails: `parent@example.com` / `partner@example.com` only (or other `*@example.com`)
- Baby names: fictional (`Demo Baby`, `Demo Sibling`) — never real names
- Birth dates: relative fake ages generated at seed time — never real DOBs
- No real photos, uploaded family audio, or prod SQLite dumps in git or PR bodies
- Screenshots stay under `/tmp/...` — do not commit PNGs with family data

## Notes

- **Auth:** session cookie. Seed registers `parent@example.com` / `password1234` when missing; otherwise logs in. Invitee `partner@example.com` via `/api/admin/invites` (owner is the first user → app admin) + accept-invite when missing. Also seeds admin console extras: family `Sample Household`, custom role `sitter`, `sitter@example.com`, and a pending invite for `grandparent@example.com`. Override with `TUMMYTIME_DEMO_*` env vars.
- **Themes:** `TUMMYTIME_THEMES` or `--themes light dark`. SPA key `localStorage['tummytime.theme']`; shots also `PATCH /api/me/preferences`.
- **WSL / agent-browser:** `screenshots.sh` rewrites unwritable `XDG_RUNTIME_DIR` to `/tmp/tummytime-ab-runtime`.
- **Compose UI:** `TUMMYTIME_WEB_URL=http://127.0.0.1:8088`.
- If login fails on an already-used local DB, use matching demo credentials or a throwaway SQLite — do not wipe prod.
