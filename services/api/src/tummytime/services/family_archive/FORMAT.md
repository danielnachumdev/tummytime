# Family archive format (version 1)

A family zip is **not** the app-admin full-database backup. It contains one
family's records and media so that family can restore or transfer them.

## Files

| Path | Purpose |
| ---- | ------- |
| `manifest.json` | Format marker |
| `data.json` | Structured family records |
| `media/avatars/{baby_id}` | Baby avatar bytes |
| `media/milestones/{media_id}` | Milestone / album original |
| `media/milestones/{media_id}.thumb.jpg` | Optional preview |
| `media/tracks/{track_id}` | Uploaded audio |

## Manifest

```json
{
  "format": "tummytime-family-archive",
  "format_version": 1,
  "created_at": "ISO-8601 UTC",
  "app_version": "X.Y.Z",
  "family_name": "Example Family"
}
```

Any other `format` value, including `tummytime-backup`, is rejected.

## data.json

Required lists: `members`, `babies`, `care_events`, `measurements`,
`tummytime_timers`, `milestones`, `milestone_media`, `routine_day_checks`,
`baby_celebrations`, `reminder_rules`, `tracks`.

`care_events` also stores amount, amount unit, label, detail, milk kind, and
start side. `measurements` stores head circumference. `pump_sessions` is
optional so an older zip still restores; new exports include it.

`members` stores id, email, and display name only so reporter fields can be
remapped. Password hashes, session secrets, API tokens, invite/share token
hashes, push keys, Lupa OAuth secrets, VAPID keys, and other families are
omitted.

Archive ids stay stable when the destination does not already use them. If an
id is taken, import assigns a free id and rewrites media and foreign keys.

## Restore

Import always writes into the signed-in family. If that family already has
babies or tracks, the client must send `confirm_replace=true`. Replace clears
that family's current records and media, then restores the zip. Other families
are not read or overwritten.
