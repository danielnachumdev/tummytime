# AGENTS.md — scripts/pr_screenshots

PII-safe local seed + `agent-browser` SPA screenshots for **UI PR Proof**. Dummy data only (`*@example.com`, fake baby names like “Demo Baby”). Never point these helpers at prod, a live family DB, or real birth dates / photos / audio.

## Agent rule (required — hard gate)

**Before + after for every UI PR — mandatory via these helpers.** Root [`AGENTS.md`](../../AGENTS.md) treats Proof screenshots as a hard gate. Any pull request that changes SPA appearance or interaction is **incomplete** until **before** and **after** screenshots of the changed surfaces are attached to the PR **body** (Proof section) using **this folder’s scripts**. Opening the PR, marking it ready, asking for review, or claiming the UI work is finished without those shots is wrong — capture and attach in the same delivery as the code. Do not substitute comments, ad-hoc screenshots outside these helpers, or “will attach later.” Label files/captions clearly (`Before — …`, `After — …`). Capture “before” from `main` (or the merge-base) and “after” from the PR branch; same viewport/theme when comparing.

**Do not capture or attach every demo route.** Choose only the SPA surfaces this PR changes (or that prove the bug fix). A new page → `--shots that-page` (and `--extra` if it is not in the built-in catalog yet). A small UI tweak on Log → `--shots log`, not the whole app.

Attach those selected PNGs into the **PR description** Proof section via `attach_to_pr.sh` (`gh pr edit --attach`). **Never** use `gh pr comment --attach` for Proof screenshots.

## Fast path

From the feature worktree, one command starts isolated before/after stacks, reuses `node_modules` when the lockfile matches, seeds dummy data, captures only the requested shots, and writes uniquely named files plus `manifest.txt`:

```bash
scripts/pr_screenshots/proof.sh /tmp/tummytime-pr-proof --shots settings
# A dialog or other control that the plain page shot does not open:
scripts/pr_screenshots/proof.sh /tmp/tummytime-pr-proof --shots settings \
  --click "Delete family data"
# Page missing on the before revision:
scripts/pr_screenshots/proof.sh /tmp/tummytime-pr-proof \
  --before-shots settings --shots confirm-email
scripts/pr_screenshots/attach_to_pr.sh <PR_NUMBER> --manifest /tmp/tummytime-pr-proof/manifest.txt
```

`--click` / `--fill` apply to the **after** capture. Use `--before-click` / `--before-fill` when the before surface needs the same interaction. `--fill TEXT` types into the open dialog. Capture `confirm-email` on its own; that shot marks the demo owner pending.

`proof.sh` picks free ports and a throwaway SQLite DB, and it starts the API with outbound email disabled so a local `.env` key does not leave the seed account pending. It stops the stacks when capture finishes. Pass `--keep` to leave them running.

## Manual flow

Use this when a stack is already running, including Compose on `:8088`.

```bash
# 1) One checkout, free ports, seed included:
scripts/pr_screenshots/demo.sh up --root .
# prints TUMMYTIME_WEB_URL, TUMMYTIME_API_URL, TUMMYTIME_DEMO_STATE
# stop with: scripts/pr_screenshots/demo.sh down --root .

# Or start API + Vite yourself, then:
# python3 scripts/pr_screenshots/seed_demo.py

# 2) Capture ONLY the shots this PR needs (light + dark by default)
scripts/pr_screenshots/screenshots.sh /tmp/tummytime-pr-shots --shots log --label after
# Dialog:
# scripts/pr_screenshots/screenshots.sh /tmp/tummytime-pr-shots --shots settings \
#   --label after --click "Delete family data"
# Route not in the catalog yet:
# scripts/pr_screenshots/screenshots.sh /tmp/tummytime-pr-shots \
#   --shots my-page --extra my-page:/my-page

# 3) Attach those files into the PR body Proof (not comments)
scripts/pr_screenshots/attach_to_pr.sh <PR_NUMBER> \
  /tmp/tummytime-pr-shots/after-log-light.png#'After — log light' \
  /tmp/tummytime-pr-shots/after-log-dark.png#'After — log dark'
```

Before and after files must not share a basename. `proof.sh` prefixes `before-` and `after-`. `attach_to_pr.sh` rejects duplicate basenames and removes leftover relative `./….png` lines after GitHub rewrites the attachments.

## Built-in `--shots` names

Print the live table anytime:

```bash
scripts/pr_screenshots/screenshots.sh --list-shots
```

| Name | Path | Notes |
| ---- | ---- | ----- |
| `login` | `/login` | Logged-out; theme-neutral, once |
| `register` | `/register` | Logged-out; theme-neutral, once |
| `request` | `/request` | Logged-out beta access request; theme-neutral, once |
| `privacy` | `/privacy` | Logged-out privacy page; theme-neutral, once |
| `landing` | `/` | Logged-out product landing; theme-neutral, once |
| `home` | `/` | Signed-in babies list |
| `babies` | `/` | Alias of `home` |
| `log` | `/babies/<id>/log` | Needs seed `primary_baby_id` |
| `growth` | `/babies/<id>` | Baby detail / growth |
| `baby-detail` | `/babies/<id>` | Alias of `growth` |
| `baby-names` | `/babies/<id>` | Opens Edit names and types a fictional Hebrew demo name |
| `week` | `/babies/<id>/week` | Printable week sheet |
| `album` | `/babies/<id>/album` | Milestone photo album (+ Lupa export UI) |
| `firsts` | `/babies/<id>/firsts` | Firsts timeline reel |
| `growth-story` | `/babies/<id>/growth-story` | Growth story view |
| `wrapped` | `/babies/<id>/wrapped` | Year-in-review story |
| `routine` | `/babies/<id>/routine` | Daily routine checklist |
| `exercises` | `/babies/<id>/exercises` | Age-matched exercise infographics |
| `music` | `/music` | |
| `pump` | `/pump` | Family pumping log |
| `settings` | `/settings` | Care-nudge toggles, theme, Lupa connect, links to tokens/admin |
| `confirm-email` | `/confirm-email` | Pending account email confirmation; capture this shot alone |
| `tokens` | `/tokens` | API tokens |
| `admin` | `/admin` | App admin console (seed owner is first user → admin) |

Baby-scoped shots (`log`, `growth`, `baby-detail`, `baby-names`, `week`, `album`, `firsts`, `growth-story`, `wrapped`, `routine`, `exercises`) need seed `primary_baby_id` or `TUMMYTIME_DEMO_BABY_ID`.

### Intentional omissions

| Surface | Why omitted |
| ------- | ----------- |
| `/invite/:token` | Needs a live invite token; use `--extra invite:/invite/<token>` from admin invites |
| Lupa OAuth redirect | External browser flow, not an in-app SPA page |

### Adding shots for new feature PRs

When a PR adds a new SPA route on `main`, add a permanent `--shots` name in `screenshots.sh` in that same PR (or a follow-up `noBump` docs PR). Until merge, use `--extra name:/path`. Do not wait for a separate catalog PR if the route ships with the feature.

## PII rules

- Emails: `parent@example.com` / `partner@example.com` only (or other `*@example.com`)
- Baby names: fictional (`Demo Baby`, `Demo Sibling`) — never real names
- Birth dates: relative fake ages generated at seed time — never real DOBs
- No real photos, uploaded family audio, or prod SQLite dumps in git or PR bodies
- Screenshots stay under `/tmp/...` — do not commit PNGs with family data

## Notes

- **Auth:** session cookie. Seed registers `parent@example.com` / `password1234` when missing; otherwise logs in. Invitee `partner@example.com` via admin invite + accept-invite when missing. Also seeds admin console extras: family `Sample Household`, custom role `sitter`, `sitter@example.com`, and a pending invite for `grandparent@example.com`. Override with `TUMMYTIME_DEMO_*` env vars.
- **Themes:** `TUMMYTIME_THEMES` or `--themes light,dark`. `--themes light dark` is accepted. SPA key `localStorage['tummytime.theme']`; shots also `PATCH /api/v1/me/preferences`.
- **Locale:** `--locale en` (default) or `--locale he`. Helpers set `localStorage['tummytime.locale']` before the page loads.
- **WSL / agent-browser:** `screenshots.sh` rewrites unwritable `XDG_RUNTIME_DIR` to `/tmp/tummytime-ab-runtime`, and looks under nvm if `agent-browser` is not already on `PATH`.
- **Compose UI:** `TUMMYTIME_WEB_URL=http://127.0.0.1:8088`.
- If login fails on an already-used local DB, use matching demo credentials or `demo.sh` (throwaway SQLite) — do not wipe prod.
