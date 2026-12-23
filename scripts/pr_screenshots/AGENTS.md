# AGENTS.md — UI PR screenshots

PII-safe Proof screenshots use the **pr-screenshots** skill and [`pr-screenshots.yaml`](../../pr-screenshots.yaml). Run `capa install` first. Dummy data only (`*@example.com`, fictional baby names, relative fake ages). Never point the stack at prod, a live family DB, or real photos or audio.

The seed adapter stays here: `python3 scripts/pr_screenshots/seed_demo.py`. Capture, demo stacks, proof, and attach live in the skill.

## Agent rule

Any PR that changes SPA appearance or interaction is incomplete until before and after Proof screenshots of the changed surfaces are attached to the PR **body**. Do not skip with “screenshots later,” and never use `gh pr comment --attach`.

```bash
SKILL=.cursor/skills/pr-screenshots/scripts/pr-screenshots
$SKILL list-shots
$SKILL proof /tmp/tummytime-pr-proof --shots settings
$SKILL attach <PR_NUMBER> --manifest /tmp/tummytime-pr-proof/manifest.txt
```

Capture `confirm-email` on its own. Baby-scoped shots need seed `primary_baby_id`; `waitlist` needs seed `waitlist_token` (seeded only when the demo owner is app admin). The demo API runs with `RESEND_API_KEY=""`, so invite shots show the "email not configured" state. `--locale he` renders Hebrew. A route missing from the catalog uses `--extra name:/path` until it lands on `main`; then add it to `pr-screenshots.yaml`.

The `invite` shot opens a signed-out `/invite/{invite_token}` minted by `seed_invite.py` (stack flag `invite`) for `newparent@example.com`.

Intentional omission: the Lupa OAuth redirect.
