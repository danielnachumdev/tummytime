#!/usr/bin/env bash
# Full-page SPA screenshots via agent-browser for UI PR Proof.
#
# Capture only the surfaces the current PR needs — do not dump every route.
#
# Usage:
#   scripts/pr_screenshots/screenshots.sh --list-shots
#   scripts/pr_screenshots/screenshots.sh OUTDIR --shots home,log [--themes light,dark]
#   scripts/pr_screenshots/screenshots.sh OUTDIR --shots settings --click "Delete family data"
#   TUMMYTIME_SHOTS=settings,music scripts/pr_screenshots/screenshots.sh OUTDIR
#
# Built-in shot names → paths (see --list-shots for the live table):
#   login          /login                 (logged-out; theme-neutral, once)
#   register       /register              (logged-out; theme-neutral, once)
#   request        /request               (logged-out beta request; theme-neutral, once)
#   privacy        /privacy               (logged-out privacy page; theme-neutral, once)
#   landing        /                      (logged-out product landing; theme-neutral, once)
#   home           /                      (signed-in babies list)
#   babies         /                      (alias of home)
#   log            /babies/<id>/log       (needs seed primary_baby_id)
#   growth         /babies/<id>           (baby detail / growth; needs seed id)
#   baby-detail    /babies/<id>           (alias of growth)
#   baby-names     /babies/<id>           (opens Edit names; needs seed id)
#   week           /babies/<id>/week      (printable week sheet; needs seed id)
#   album          /babies/<id>/album     (milestone photo album; needs seed id)
#   firsts         /babies/<id>/firsts    (firsts timeline reel; needs seed id)
#   growth-story   /babies/<id>/growth-story  (growth story; needs seed id)
#   wrapped        /babies/<id>/wrapped   (year-in-review story; needs seed id)
#   routine        /babies/<id>/routine   (daily routine checklist; needs seed id)
#   exercises      /babies/<id>/exercises (age-matched exercise infographics; needs seed id)
#   music          /music
#   settings       /settings              (includes care-nudge toggles, Lupa connect)
#   confirm-email  /confirm-email         (pending account confirmation screen)
#   tokens         /tokens                (API tokens)
#   admin          /admin                 (app admin console; seed owner is admin)
#
# Intentional omissions (use --extra when needed):
#   invite         /invite/<token>        (token from admin invites API)
#   album-share    /share/album/<token>   (token from album shares API)
#   Lupa OAuth     external redirect      (not an in-app SPA surface)
#
# New pages for a feature PR (extend without editing this script permanently):
#   --extra name:/path   or  TUMMYTIME_EXTRA_SHOTS=name:/path,other:/other
# When the page merges to main, add a permanent catalog entry here.
#
# Env:
#   TUMMYTIME_WEB_URL          default http://127.0.0.1:5173
#                              Compose UI: http://127.0.0.1:8088
#   TUMMYTIME_API_URL          default http://127.0.0.1:8000
#   TUMMYTIME_DEMO_VIEWPORT    default "1440 900"
#   TUMMYTIME_DEMO_EMAIL       login email (default parent@example.com)
#   TUMMYTIME_DEMO_PASSWORD    login password (default password1234)
#   TUMMYTIME_DEMO_STATE       seed state JSON (default /tmp/tummytime-pr-demo/state.json)
#   TUMMYTIME_DEMO_BABY_ID     override baby id for baby-scoped shots
#   TUMMYTIME_SHOTS            comma-separated shot names (required unless --shots)
#   TUMMYTIME_EXTRA_SHOTS      comma-separated name:/path extras
#   TUMMYTIME_THEMES           space/comma themes (default light dark)
#   TUMMYTIME_DEMO_LOCALE      en or he (default en)
#   TUMMYTIME_SHOT_LABEL       optional filename prefix, e.g. before or after
#   TUMMYTIME_DEMO_DB          SQLite path used to open a pending confirm-email shot
#   XDG_RUNTIME_DIR            default /tmp/tummytime-ab-runtime (WSL-friendly)
#
# Requires: agent-browser, seeded local API, Vite (or compose) web up.
# Dummy credentials only — never point at prod.
set -euo pipefail

USAGE='usage: screenshots.sh OUTDIR --shots name[,name...] [--themes light,dark] [--extra name:/path]
              [--label before|after] [--locale en|he] [--click TEXT] [--fill TEXT]
       screenshots.sh --list-shots'

SHOTS_CSV=${TUMMYTIME_SHOTS:-}
THEMES_RAW=${TUMMYTIME_THEMES:-light dark}
EXTRA_CSV=${TUMMYTIME_EXTRA_SHOTS:-}
LOCALE=${TUMMYTIME_DEMO_LOCALE:-en}
LABEL=${TUMMYTIME_SHOT_LABEL:-}
LIST_SHOTS=0
OUT=
STEPS=()

# Baby-scoped shots need seed primary_baby_id or TUMMYTIME_DEMO_BABY_ID.
BABY_SCOPED_SHOTS=(log growth baby-detail baby-names week album firsts growth-story wrapped routine exercises)

# Catalog templates shown by --list-shots (path uses <id> until baby id is known).
list_shot_catalog() {
  local baby=${1:-}
  local id_path='<id>'
  if [[ -n "$baby" ]]; then
    id_path=$baby
  fi
  cat <<EOF
Built-in --shots catalog (pick only surfaces this PR changes):

  name            path
  --------------  --------------------------------
  login           /login
  register        /register
  request         /request                   (logged-out)
  privacy         /privacy                   (logged-out)
  landing         /                          (logged-out)
  home            /
  babies          /                          (alias of home)
  log             /babies/${id_path}/log
  growth          /babies/${id_path}
  baby-detail     /babies/${id_path}         (alias of growth)
  baby-names      /babies/${id_path}         (opens Edit names)
  week            /babies/${id_path}/week
  album           /babies/${id_path}/album
  firsts          /babies/${id_path}/firsts
  growth-story    /babies/${id_path}/growth-story
  wrapped         /babies/${id_path}/wrapped
  routine         /babies/${id_path}/routine
  exercises       /babies/${id_path}/exercises
  music           /music
  pump            /pump
  settings        /settings
  confirm-email   /confirm-email
  tokens          /tokens
  admin           /admin

Baby-scoped shots need seed primary_baby_id or TUMMYTIME_DEMO_BABY_ID.
Intentional omissions: invite (/invite/<token>), Lupa OAuth external redirect.
New feature routes: add a permanent entry here when merging to main
(or use --extra name:/path until then).
EOF
}

builtin_shot_names() {
  echo "login register request privacy landing home babies log growth baby-detail baby-names week album firsts growth-story wrapped routine exercises music pump settings confirm-email tokens admin"
}

is_baby_scoped() {
  local name=$1
  local s
  for s in "${BABY_SCOPED_SHOTS[@]}"; do
    [[ "$s" == "$name" ]] && return 0
  done
  return 1
}

# Allow --list-shots with or without OUTDIR as first arg.
if [[ "${1:-}" == "--list-shots" ]]; then
  LIST_SHOTS=1
  shift
elif [[ $# -gt 0 && "$1" != --* ]]; then
  OUT=$1
  shift
fi

while [[ $# -gt 0 ]]; do
  case "$1" in
    --list-shots)
      LIST_SHOTS=1
      shift
      ;;
    --shots)
      SHOTS_CSV=${2:?--shots needs a comma-separated list}
      shift 2
      ;;
    --themes)
      shift
      THEMES_RAW=
      while [[ $# -gt 0 && "$1" != --* ]]; do
        if [[ -n "$THEMES_RAW" ]]; then
          THEMES_RAW="${THEMES_RAW} $1"
        else
          THEMES_RAW=$1
        fi
        shift
      done
      [[ -n "$THEMES_RAW" ]] || { echo "--themes needs a value" >&2; exit 1; }
      ;;
    --extra)
      if [[ -n "$EXTRA_CSV" ]]; then
        EXTRA_CSV="${EXTRA_CSV},${2:?--extra needs name:/path}"
      else
        EXTRA_CSV=${2:?--extra needs name:/path}
      fi
      shift 2
      ;;
    --label)
      LABEL=${2:?--label needs a value}
      shift 2
      ;;
    --locale)
      LOCALE=${2:?--locale needs en or he}
      shift 2
      ;;
    --click)
      STEPS+=("click:${2:?--click needs button text}")
      shift 2
      ;;
    --fill)
      STEPS+=("fill:${2:?--fill needs text}")
      shift 2
      ;;
    light|dark|soft-*)
      # Back-compat: trailing theme tokens without --themes
      THEMES_RAW="$*"
      break
      ;;
    *)
      echo "unknown arg: $1" >&2
      echo "$USAGE" >&2
      exit 1
      ;;
  esac
done

STATE=${TUMMYTIME_DEMO_STATE:-/tmp/tummytime-pr-demo/state.json}
BABY_ID=${TUMMYTIME_DEMO_BABY_ID:-}
if [[ -z "$BABY_ID" && -f "$STATE" ]]; then
  if command -v jq >/dev/null 2>&1; then
    BABY_ID=$(jq -r '.primary_baby_id // empty' "$STATE")
  else
    BABY_ID=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("primary_baby_id") or "")' "$STATE")
  fi
fi
if [[ "$LOCALE" != "en" && "$LOCALE" != "he" ]]; then
  echo "--locale must be en or he" >&2
  exit 1
fi

if [[ "$LIST_SHOTS" -eq 1 ]]; then
  list_shot_catalog "$BABY_ID"
  exit 0
fi

if [[ -z "$OUT" ]]; then
  echo "$USAGE" >&2
  exit 1
fi

SHOTS_CSV=${SHOTS_CSV// /}
if [[ -z "$SHOTS_CSV" ]]; then
  echo "No shots selected. Pass --shots name,name or set TUMMYTIME_SHOTS." >&2
  echo "Built-ins: $(builtin_shot_names)" >&2
  echo "Agents: choose only surfaces changed by this PR (e.g. --shots log)." >&2
  echo "List catalog: scripts/pr_screenshots/screenshots.sh --list-shots" >&2
  exit 1
fi

THEMES=${THEMES_RAW//,/ }
WEB=${TUMMYTIME_WEB_URL:-http://127.0.0.1:5173}
API=${TUMMYTIME_API_URL:-http://127.0.0.1:8000}
EMAIL=${TUMMYTIME_DEMO_EMAIL:-parent@example.com}
PASSWORD=${TUMMYTIME_DEMO_PASSWORD:-password1234}
VIEWPORT=${TUMMYTIME_DEMO_VIEWPORT:-1440 900}

_RUNTIME_FALLBACK=/tmp/tummytime-ab-runtime
if [[ -z "${XDG_RUNTIME_DIR:-}" || ! -d "${XDG_RUNTIME_DIR}" || ! -w "${XDG_RUNTIME_DIR}" ]]; then
  export XDG_RUNTIME_DIR=$_RUNTIME_FALLBACK
fi
mkdir -p "$OUT" "$XDG_RUNTIME_DIR"

ensure_agent_browser() {
  if [[ -z "${NVM_DIR:-}" ]]; then
    export NVM_DIR="$HOME/.nvm"
  fi
  if [[ -s "$NVM_DIR/nvm.sh" ]]; then
    # shellcheck disable=SC1091
    . "$NVM_DIR/nvm.sh"
    nvm use 24 >/dev/null 2>&1 || true
  fi
  if command -v agent-browser >/dev/null 2>&1; then
    return 0
  fi
  local bin
  for bin in "$HOME"/.nvm/versions/node/v*/bin; do
    if [[ -x "$bin/agent-browser" ]]; then
      export PATH="$bin:$PATH"
      return 0
    fi
  done
  echo "agent-browser not found; install: npm i -g agent-browser && agent-browser install" >&2
  echo "Or: source ~/.nvm/nvm.sh && nvm use 24" >&2
  exit 1
}

ensure_agent_browser

curl -fsS "$API/api/v1/health" >/dev/null || {
  echo "API not reachable at $API — start it with: scripts/pr_screenshots/demo.sh up --root ." >&2
  exit 1
}
curl -fsS "$WEB/" >/dev/null || {
  echo "Web not reachable at $WEB — start it with: scripts/pr_screenshots/demo.sh up --root ." >&2
  echo "Or Compose UI: TUMMYTIME_WEB_URL=http://127.0.0.1:8088" >&2
  exit 1
}

declare -A BUILTIN_PATHS=(
  [home]=/
  [babies]=/
  [music]=/music
  [pump]=/pump
  [settings]=/settings
  [confirm-email]=/confirm-email
  [tokens]=/tokens
  [admin]=/admin
)

if [[ -n "$BABY_ID" ]]; then
  BUILTIN_PATHS[log]="/babies/$BABY_ID/log"
  BUILTIN_PATHS[growth]="/babies/$BABY_ID"
  BUILTIN_PATHS[baby-detail]="/babies/$BABY_ID"
  BUILTIN_PATHS[baby-names]="/babies/$BABY_ID"
  BUILTIN_PATHS[week]="/babies/$BABY_ID/week"
  BUILTIN_PATHS[album]="/babies/$BABY_ID/album"
  BUILTIN_PATHS[firsts]="/babies/$BABY_ID/firsts"
  BUILTIN_PATHS[growth-story]="/babies/$BABY_ID/growth-story"
  BUILTIN_PATHS[wrapped]="/babies/$BABY_ID/wrapped"
  BUILTIN_PATHS[routine]="/babies/$BABY_ID/routine"
  BUILTIN_PATHS[exercises]="/babies/$BABY_ID/exercises"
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
NEED_REQUEST_PAGE=0
NEED_PRIVACY_PAGE=0
NEED_LANDING_PAGE=0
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
  if [[ "$name" == "request" ]]; then
    NEED_REQUEST_PAGE=1
    continue
  fi
  if [[ "$name" == "privacy" ]]; then
    NEED_PRIVACY_PAGE=1
    continue
  fi
  if [[ "$name" == "landing" ]]; then
    NEED_LANDING_PAGE=1
    continue
  fi
  if is_baby_scoped "$name" && [[ -z "$BABY_ID" ]]; then
    echo "shot $name needs TUMMYTIME_DEMO_BABY_ID or seed state primary_baby_id" >&2
    exit 1
  fi
  path=$(path_for_shot "$name") || {
    echo "unknown shot: $name" >&2
    echo "Built-ins: $(builtin_shot_names)" >&2
    echo "Or pass --extra name:/path (list: screenshots.sh --list-shots)" >&2
    exit 1
  }
  ROUTES+=("$name:$path")
  NEED_AUTH=1
done

if [[ -n "${AGENT_BROWSER_SESSION:-}" ]]; then
  SESSION=$AGENT_BROWSER_SESSION
else
  SESSION=$(agent-browser session id --scope worktree --prefix tummytime-pr 2>/dev/null || true)
fi
AB=(agent-browser)
if [[ -n "$SESSION" ]]; then
  AB=(agent-browser --session "$SESSION")
fi

ab() { "${AB[@]}" "$@"; }

# shellcheck disable=SC2086
ab set viewport $VIEWPORT >/dev/null

shot_path() {
  local name=$1
  if [[ -n "$LABEL" ]]; then
    echo "$OUT/${LABEL}-${name}.png"
  else
    echo "$OUT/${name}.png"
  fi
}

wait_page() {
  ab wait --load domcontentloaded >/dev/null 2>&1 || true
  ab wait --fn "document.readyState !== 'loading' && !!document.body && document.body.innerText.trim().length > 0" >/dev/null 2>&1 \
    || ab wait 400 >/dev/null
  ab eval "window.scrollTo(0, 0)" >/dev/null 2>&1 || true
}

apply_locale() {
  ab eval "localStorage.setItem('tummytime.locale', '$LOCALE')" >/dev/null 2>&1 || true
}

clear_session() {
  ab eval "document.cookie.split(';').forEach(c=>{const n=c.split('=')[0].trim();document.cookie=n+'=;path=/;max-age=0'})" >/dev/null 2>&1 || true
  ab eval "localStorage.clear();sessionStorage.clear()" >/dev/null 2>&1 || true
}

click_named() {
  local text=$1
  if ab find role button click --name "$text" >/dev/null 2>&1; then
    return 0
  fi
  if ab find text "$text" click >/dev/null 2>&1; then
    return 0
  fi
  echo "Could not click: $text" >&2
  ab snapshot -i >&2 || true
  exit 1
}

fill_visible() {
  local text=$1
  if ab fill '[role=dialog] input, [role=dialog] textarea' "$text" >/dev/null 2>&1; then
    return 0
  fi
  if ab fill 'input[type=text], textarea' "$text" >/dev/null 2>&1; then
    return 0
  fi
  echo "Could not fill a field with the requested text" >&2
  ab snapshot -i >&2 || true
  exit 1
}

run_steps() {
  local step kind value
  for step in "${STEPS[@]}"; do
    kind=${step%%:*}
    value=${step#*:}
    if [[ "$kind" == "click" ]]; then
      click_named "$value"
    else
      fill_visible "$value"
    fi
    ab wait --fn "document.readyState !== 'loading'" >/dev/null 2>&1 || true
  done
}

login_spa() {
  ab open "$WEB/login" >/dev/null
  apply_locale
  ab open "$WEB/login" >/dev/null
  wait_page
  if ab eval "!!document.querySelector('input[type=password]')" 2>/dev/null | grep -q true; then
    ab fill 'input[type=email]' "$EMAIL" >/dev/null
    ab fill 'input[type=password]' "$PASSWORD" >/dev/null
    ab click 'button[type=submit]' >/dev/null
    ab wait --fn "!document.querySelector('input[type=password]')" >/dev/null 2>&1 \
      || ab wait 800 >/dev/null
  fi
  if ab eval "!!document.querySelector('input[type=password]')" 2>/dev/null | grep -q true; then
    echo "Login did not leave the password form for $EMAIL" >&2
    ab snapshot -i >&2 || true
    exit 1
  fi
}

mark_confirm_email_pending() {
  local db=${TUMMYTIME_DEMO_DB:-}
  if [[ -z "$db" && -f "$STATE" ]]; then
    db=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("db_path") or "")' "$STATE")
  fi
  if [[ -z "$db" || ! -f "$db" ]]; then
    echo "confirm-email needs a pending demo user. Start the stack with demo.sh up --pending, or set TUMMYTIME_DEMO_DB." >&2
    exit 1
  fi
  python3 - "$db" "$EMAIL" <<'PY'
import sqlite3, sys
db, email = sys.argv[1], sys.argv[2]
con = sqlite3.connect(db)
cols = {row[1] for row in con.execute("PRAGMA table_info(users)")}
if "registration_status" not in cols:
    raise SystemExit("confirm-email needs an API with registration_status")
con.execute("UPDATE users SET registration_status = 'pending' WHERE email = ?", (email,))
con.commit()
con.close()
PY
}

prepare_baby_names_shot() {
  # Edit names is behind a button, and the nikkud editor appears only after a Hebrew name is typed.
  local snap ref
  snap=$(ab snapshot -i 2>/dev/null || true)
  ref=$(echo "$snap" | grep -E 'button "Edit names"|button "עריכת שמות"' | head -1 | grep -oE 'ref=e[0-9]+|@e[0-9]+' | head -1 | sed 's/^ref=/@/' || true)
  if [[ -z "$ref" ]]; then
    echo "Could not find Edit names. Snapshot:" >&2
    echo "$snap" >&2
    exit 1
  fi
  ab click "$ref" >/dev/null
  ab wait 600 >/dev/null
  snap=$(ab snapshot -i 2>/dev/null || true)
  ref=$(echo "$snap" | grep -E 'textbox "Hebrew name"|textbox "שם בעברית"' | head -1 | grep -oE 'ref=e[0-9]+|@e[0-9]+' | head -1 | sed 's/^ref=/@/' || true)
  if [[ -z "$ref" ]]; then
    echo "Could not find Hebrew name field. Snapshot:" >&2
    echo "$snap" >&2
    exit 1
  fi
  ab fill "$ref" "תינוק הדגמה" >/dev/null
  ab wait 400 >/dev/null
  if ab snapshot -i 2>/dev/null | grep -Eq 'button "Kamatz"|button "קמץ"'; then
    snap=$(ab snapshot -i 2>/dev/null || true)
    ref=$(echo "$snap" | grep -E 'button "Kamatz"|button "קמץ"' | head -1 | grep -oE 'ref=e[0-9]+|@e[0-9]+' | head -1 | sed 's/^ref=/@/' || true)
    if [[ -n "$ref" ]]; then
      ab click "$ref" >/dev/null
      ab wait 300 >/dev/null
    fi
  fi
}

capture_logged_out() {
  local path=$1
  ab open "$WEB$path" >/dev/null
  clear_session
  apply_locale
  ab open "$WEB$path" >/dev/null
  wait_page
}

capture_named() {
  local name=$1
  local dest
  dest=$(shot_path "$name")
  run_steps
  # A local build can finish the GitHub version check mid-capture and change the page.
  ab eval "document.querySelectorAll('.app-version--update').forEach((el) => { el.style.display = 'none'; })" >/dev/null 2>&1 || true
  ab eval "window.scrollTo(0, 0)" >/dev/null 2>&1 || true
  ab screenshot --full "$dest" >/dev/null
  echo "wrote $dest"
}

if [[ "$NEED_LOGIN_PAGE" -eq 1 ]]; then
  capture_logged_out /login
  capture_named login
fi

if [[ "$NEED_REGISTER_PAGE" -eq 1 ]]; then
  capture_logged_out /register
  capture_named register
fi

if [[ "$NEED_REQUEST_PAGE" -eq 1 ]]; then
  capture_logged_out /request
  capture_named request
fi

if [[ "$NEED_PRIVACY_PAGE" -eq 1 ]]; then
  capture_logged_out /privacy
  capture_named privacy
fi

if [[ "$NEED_LANDING_PAGE" -eq 1 ]]; then
  capture_logged_out /
  capture_named landing
fi

NEED_CONFIRM=0
for route in "${ROUTES[@]+"${ROUTES[@]}"}"; do
  [[ "${route%%:*}" == "confirm-email" ]] && NEED_CONFIRM=1
done
if [[ "$NEED_CONFIRM" -eq 1 && "${#ROUTES[@]}" -gt 1 ]]; then
  echo "Capture confirm-email on its own; a pending account cannot open the other signed-in pages." >&2
  exit 1
fi
if [[ "$NEED_CONFIRM" -eq 1 ]]; then
  mark_confirm_email_pending
fi

if [[ "$NEED_AUTH" -eq 1 ]]; then
  login_spa
fi

set_theme() {
  local theme=$1
  ab eval "
    localStorage.setItem('tummytime.theme', '$theme');
    localStorage.setItem('tummytime.locale', '$LOCALE');
    document.documentElement.dataset.theme = '$theme';
    fetch('/api/v1/me/preferences', {
      method: 'PATCH',
      credentials: 'include',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({theme: '$theme', locale: '$LOCALE'})
    }).catch(() => {});
  " >/dev/null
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
      localStorage.setItem('tummytime.locale', '$LOCALE');
      document.documentElement.dataset.theme = '$theme';
    " >/dev/null
    if [[ -n "$BABY_ID" ]]; then
      ab eval "localStorage.setItem('tummytime.baby', '$BABY_ID');" >/dev/null
    fi
    wait_page
    if [[ "$name" == "baby-names" ]]; then
      prepare_baby_names_shot
    fi
    capture_named "$name-$theme"
  done
done

if [[ "$NEED_AUTH" -eq 1 ]]; then
  set_theme light
fi

ls -1 "$OUT"
