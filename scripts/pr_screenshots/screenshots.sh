#!/usr/bin/env bash
# Full-page SPA screenshots via agent-browser for UI PR Proof.
#
# Capture only the surfaces the current PR needs — do not dump every route.
#
# Usage:
#   scripts/pr_screenshots/screenshots.sh OUTDIR --shots home,log [--themes light dark]
#   TUMMYTIME_SHOTS=settings,music scripts/pr_screenshots/screenshots.sh OUTDIR
#
# Built-in shot names → paths:
#   login          /login            (logged-out; theme-neutral, once)
#   register       /register         (logged-out; theme-neutral, once)
#   home           /                 (babies list)
#   babies         /                 (alias of home)
#   log            /babies/<id>/log  (needs seed primary_baby_id)
#   growth         /babies/<id>      (baby detail / growth; needs seed id)
#   baby-detail    /babies/<id>      (alias of growth)
#   wrapped        /babies/<id>/wrapped  (year-in-review story; needs seed id)
#   music          /music
#   settings       /settings
#
# New pages for a feature PR (extend without editing this script permanently):
#   --extra name:/path   or  TUMMYTIME_EXTRA_SHOTS=name:/path,other:/other
#
# Env:
#   TUMMYTIME_WEB_URL          default http://127.0.0.1:5173
#                              Compose UI: http://127.0.0.1:8088
#   TUMMYTIME_API_URL          default http://127.0.0.1:8000
#   TUMMYTIME_DEMO_VIEWPORT    default "1440 900"
#   TUMMYTIME_DEMO_EMAIL       login email (default parent@example.com)
#   TUMMYTIME_DEMO_PASSWORD    login password (default password1234)
#   TUMMYTIME_DEMO_STATE       seed state JSON (default /tmp/tummytime-pr-demo/state.json)
#   TUMMYTIME_DEMO_BABY_ID     override baby id for log/growth/baby-detail
#   TUMMYTIME_SHOTS            comma-separated shot names (required unless --shots)
#   TUMMYTIME_EXTRA_SHOTS      comma-separated name:/path extras
#   TUMMYTIME_THEMES           space/comma themes (default light dark)
#   XDG_RUNTIME_DIR            default /tmp/tummytime-ab-runtime (WSL-friendly)
#
# Requires: agent-browser, seeded local API, Vite (or compose) web up.
# Dummy credentials only — never point at prod.
set -euo pipefail

OUT=${1:?usage: screenshots.sh OUTDIR --shots name[,name...] [--themes light dark] [--extra name:/path]}
shift

SHOTS_CSV=${TUMMYTIME_SHOTS:-}
THEMES_RAW=${TUMMYTIME_THEMES:-light dark}
EXTRA_CSV=${TUMMYTIME_EXTRA_SHOTS:-}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --shots)
      SHOTS_CSV=${2:?--shots needs a comma-separated list}
      shift 2
      ;;
    --themes)
      THEMES_RAW=${2:?--themes needs a value}
      shift 2
      ;;
    --extra)
      if [[ -n "$EXTRA_CSV" ]]; then
        EXTRA_CSV="${EXTRA_CSV},${2:?--extra needs name:/path}"
      else
        EXTRA_CSV=${2:?--extra needs name:/path}
      fi
      shift 2
      ;;
    light|dark|soft-*)
      # Back-compat: trailing theme tokens without --themes
      THEMES_RAW="$*"
      break
      ;;
    *)
      echo "unknown arg: $1" >&2
      echo "usage: screenshots.sh OUTDIR --shots home,log [--themes light dark] [--extra name:/path]" >&2
      exit 1
      ;;
  esac
done

SHOTS_CSV=${SHOTS_CSV// /}
if [[ -z "$SHOTS_CSV" ]]; then
  echo "No shots selected. Pass --shots name,name or set TUMMYTIME_SHOTS." >&2
  echo "Built-ins: login register home babies log growth baby-detail wrapped music settings" >&2
  echo "Agents: choose only surfaces changed by this PR (e.g. --shots log)." >&2
  exit 1
fi

THEMES=${THEMES_RAW//,/ }
WEB=${TUMMYTIME_WEB_URL:-http://127.0.0.1:5173}
API=${TUMMYTIME_API_URL:-http://127.0.0.1:8000}
EMAIL=${TUMMYTIME_DEMO_EMAIL:-parent@example.com}
PASSWORD=${TUMMYTIME_DEMO_PASSWORD:-password1234}
STATE=${TUMMYTIME_DEMO_STATE:-/tmp/tummytime-pr-demo/state.json}
VIEWPORT=${TUMMYTIME_DEMO_VIEWPORT:-1440 900}

_RUNTIME_FALLBACK=/tmp/tummytime-ab-runtime
if [[ -z "${XDG_RUNTIME_DIR:-}" || ! -d "${XDG_RUNTIME_DIR}" || ! -w "${XDG_RUNTIME_DIR}" ]]; then
  export XDG_RUNTIME_DIR=$_RUNTIME_FALLBACK
fi
mkdir -p "$OUT" "$XDG_RUNTIME_DIR"

if ! command -v agent-browser >/dev/null 2>&1; then
  echo "agent-browser not found; install: npm i -g agent-browser && agent-browser install" >&2
  exit 1
fi

curl -fsS "$API/api/health" >/dev/null || {
  echo "API not reachable at $API — start: cd services/api && uv run tummytime" >&2
  exit 1
}
curl -fsS "$WEB/" >/dev/null || {
  echo "Web not reachable at $WEB — start: cd services/web && npm run dev" >&2
  echo "Or Compose UI: TUMMYTIME_WEB_URL=http://127.0.0.1:8088" >&2
  exit 1
}

BABY_ID=${TUMMYTIME_DEMO_BABY_ID:-}
if [[ -z "$BABY_ID" && -f "$STATE" ]]; then
  BABY_ID=$(jq -r '.primary_baby_id // empty' "$STATE")
fi

declare -A BUILTIN_PATHS=(
  [home]=/
  [babies]=/
  [music]=/music
  [settings]=/settings
)

if [[ -n "$BABY_ID" ]]; then
  BUILTIN_PATHS[log]="/babies/$BABY_ID/log"
  BUILTIN_PATHS[growth]="/babies/$BABY_ID"
  BUILTIN_PATHS[baby-detail]="/babies/$BABY_ID"
  BUILTIN_PATHS[wrapped]="/babies/$BABY_ID/wrapped"
fi

declare -A EXTRA_PATHS=()
if [[ -n "$EXTRA_CSV" ]]; then
  IFS=',' read -r -a extra_items <<<"$EXTRA_CSV"
  for item in "${extra_items[@]}"; do
    [[ -z "$item" ]] && continue
    name=${item%%:*}
    path=${item#*:}
    if [[ -z "$name" || "$name" == "$path" || -z "$path" ]]; then
      echo "invalid --extra / TUMMYTIME_EXTRA_SHOTS entry: $item (want name:/path)" >&2
      exit 1
    fi
    EXTRA_PATHS[$name]=$path
  done
fi

path_for_shot() {
  local name=$1
  if [[ -n "${EXTRA_PATHS[$name]:-}" ]]; then
    echo "${EXTRA_PATHS[$name]}"
    return 0
  fi
  if [[ -n "${BUILTIN_PATHS[$name]:-}" ]]; then
    echo "${BUILTIN_PATHS[$name]}"
    return 0
  fi
  return 1
}

IFS=',' read -r -a SHOT_NAMES <<<"$SHOTS_CSV"
NEED_LOGIN_PAGE=0
NEED_REGISTER_PAGE=0
NEED_AUTH=0
ROUTES=()
for name in "${SHOT_NAMES[@]}"; do
  [[ -z "$name" ]] && continue
  if [[ "$name" == "login" ]]; then
    NEED_LOGIN_PAGE=1
    continue
  fi
  if [[ "$name" == "register" ]]; then
    NEED_REGISTER_PAGE=1
    continue
  fi
  if [[ "$name" == "log" || "$name" == "growth" || "$name" == "baby-detail" || "$name" == "wrapped" ]] && [[ -z "$BABY_ID" ]]; then
    echo "shot $name needs TUMMYTIME_DEMO_BABY_ID or seed state primary_baby_id" >&2
    exit 1
  fi
  path=$(path_for_shot "$name") || {
    echo "unknown shot: $name" >&2
    echo "Built-ins: login register home babies log growth baby-detail wrapped music settings" >&2
    echo "Or pass --extra name:/path" >&2
    exit 1
  }
  ROUTES+=("$name:$path")
  NEED_AUTH=1
done

SESSION=$(agent-browser session id --scope worktree --prefix tummytime-pr 2>/dev/null || true)
AB=(agent-browser)
if [[ -n "$SESSION" ]]; then
  AB=(agent-browser --session "$SESSION")
fi

ab() { "${AB[@]}" "$@"; }

# shellcheck disable=SC2086
ab set viewport $VIEWPORT >/dev/null

clear_session() {
  ab eval "document.cookie.split(';').forEach(c=>{const n=c.split('=')[0].trim();document.cookie=n+'=;path=/;max-age=0'})" >/dev/null 2>&1 || true
  ab eval "localStorage.clear();sessionStorage.clear()" >/dev/null 2>&1 || true
}

prefer_english_ui() {
  # Logged-out SPA often defaults to Hebrew; switch for predictable EN form labels.
  local snap
  snap=$(ab snapshot -i 2>/dev/null || true)
  local en_ref
  en_ref=$(echo "$snap" | grep -Ei 'button "English"' | head -1 | grep -oE 'ref=e[0-9]+|@e[0-9]+' | head -1 | sed 's/^ref=/@/' || true)
  if [[ -n "$en_ref" ]]; then
    ab click "$en_ref" >/dev/null
    ab wait 800 >/dev/null
  fi
}

login_spa() {
  ab open "$WEB/" >/dev/null
  ab wait 1500 >/dev/null
  if ab snapshot -i 2>/dev/null | grep -Eqi 'Log out|התנתקות|nav:|Music|Settings|Demo Baby' \
    && ! ab snapshot -i 2>/dev/null | grep -Eqi 'Welcome back|ברוכים השבים|Log in|התחברות'; then
    return 0
  fi
  prefer_english_ui
  local snap
  snap=$(ab snapshot -i 2>/dev/null || true)
  local email_ref pass_ref submit_ref
  email_ref=$(echo "$snap" | grep -Ei 'textbox "EMAIL"|textbox "אימייל"|textbox .*[Ee]mail|type="email"' | head -1 | grep -oE 'ref=e[0-9]+|@e[0-9]+' | head -1 | sed 's/^ref=/@/' || true)
  pass_ref=$(echo "$snap" | grep -Ei 'textbox "PASSWORD"|textbox "סיסמה"|textbox .*[Pp]assword|type="password"' | head -1 | grep -oE 'ref=e[0-9]+|@e[0-9]+' | head -1 | sed 's/^ref=/@/' || true)
  submit_ref=$(echo "$snap" | grep -Ei 'button "Log in"|button "התחברות"|button "Create|button "Register|button "Sign' | head -1 | grep -oE 'ref=e[0-9]+|@e[0-9]+' | head -1 | sed 's/^ref=/@/' || true)
  if [[ -z "$email_ref" || -z "$pass_ref" || -z "$submit_ref" ]]; then
    echo "Could not find login form refs. Snapshot:" >&2
    echo "$snap" >&2
    exit 1
  fi
  ab fill "$email_ref" "$EMAIL" >/dev/null
  ab fill "$pass_ref" "$PASSWORD" >/dev/null
  ab click "$submit_ref" >/dev/null
  ab wait 2500 >/dev/null
}

capture_logged_out() {
  local path=$1
  ab open "$WEB$path" >/dev/null
  clear_session
  ab open "$WEB$path" >/dev/null
  ab wait 1500 >/dev/null
}

if [[ "$NEED_LOGIN_PAGE" -eq 1 ]]; then
  capture_logged_out /login
  ab screenshot --full "$OUT/login.png" >/dev/null
  echo "wrote $OUT/login.png"
fi

if [[ "$NEED_REGISTER_PAGE" -eq 1 ]]; then
  capture_logged_out /register
  ab screenshot --full "$OUT/register.png" >/dev/null
  echo "wrote $OUT/register.png"
fi

if [[ "$NEED_AUTH" -eq 1 ]]; then
  login_spa
fi

set_theme() {
  local theme=$1
  ab eval "
    localStorage.setItem('tummytime.theme', '$theme');
    document.documentElement.dataset.theme = '$theme';
    fetch('/api/me/preferences', {
      method: 'PATCH',
      credentials: 'include',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({theme: '$theme', locale: 'en'})
    }).catch(() => {});
  " >/dev/null
  ab wait 800 >/dev/null
}

for theme in $THEMES; do
  [[ "$NEED_AUTH" -eq 1 ]] || continue
  set_theme "$theme"
  for route in "${ROUTES[@]}"; do
    name=${route%%:*}
    path=${route#*:}
    ab open "$WEB$path" >/dev/null
    ab eval "
      localStorage.setItem('tummytime.theme', '$theme');
      document.documentElement.dataset.theme = '$theme';
    " >/dev/null
    if [[ -n "$BABY_ID" ]]; then
      ab eval "localStorage.setItem('tummytime.baby', '$BABY_ID');" >/dev/null
    fi
    ab wait 2000 >/dev/null
    ab screenshot --full "$OUT/$name-$theme.png" >/dev/null
    echo "wrote $OUT/$name-$theme.png"
  done
done

ls -1 "$OUT"
