#!/usr/bin/env python3
"""Seed a local Tummytime API with PII-safe dummy data for SPA PR screenshots.

Talks only to a running local API (default http://127.0.0.1:8000). Never points
at prod. Uses example.com emails and fictional baby names only — never Ella or
real family PII.

Usage:
  python3 scripts/pr_screenshots/seed_demo.py
  TUMMYTIME_API_URL=http://127.0.0.1:8000 python3 scripts/pr_screenshots/seed_demo.py

Env (all optional):
  TUMMYTIME_API_URL              default http://127.0.0.1:8000
  TUMMYTIME_DEMO_EMAIL           owner email (default parent@example.com)
  TUMMYTIME_DEMO_PASSWORD        owner password (default password1234, min 8)
  TUMMYTIME_DEMO_NAME            owner display name (default Demo Parent)
  TUMMYTIME_DEMO_FAMILY          family name (default Demo Family)
  TUMMYTIME_DEMO_INVITEE_EMAIL / _PASSWORD / _NAME  partner@example.com
  TUMMYTIME_DEMO_STATE           path for state JSON (default /tmp/tummytime-pr-demo/state.json)
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone
from http.cookiejar import CookieJar
from pathlib import Path
from typing import Any


API = os.environ.get("TUMMYTIME_API_URL", "http://127.0.0.1:8000").rstrip("/")
OWNER_EMAIL = os.environ.get("TUMMYTIME_DEMO_EMAIL", "parent@example.com")
OWNER_PASSWORD = os.environ.get("TUMMYTIME_DEMO_PASSWORD", "password1234")
OWNER_NAME = os.environ.get("TUMMYTIME_DEMO_NAME", "Demo Parent")
FAMILY_NAME = os.environ.get("TUMMYTIME_DEMO_FAMILY", "Demo Family")
INVITEE_EMAIL = os.environ.get("TUMMYTIME_DEMO_INVITEE_EMAIL", "partner@example.com")
INVITEE_PASSWORD = os.environ.get(
    "TUMMYTIME_DEMO_INVITEE_PASSWORD", "password1234"
)
INVITEE_NAME = os.environ.get("TUMMYTIME_DEMO_INVITEE_NAME", "Demo Partner")
ADMIN_DEMO_FAMILY = "Sample Household"
ADMIN_DEMO_ROLE = "sitter"
ADMIN_DEMO_SITTER_EMAIL = "sitter@example.com"
ADMIN_DEMO_PENDING_EMAIL = "grandparent@example.com"
STATE_PATH = Path(
    os.environ.get("TUMMYTIME_DEMO_STATE", "/tmp/tummytime-pr-demo/state.json")
)

# Relative fictional ages — never real birth dates.
TODAY = date.today()
DEMO_BABIES: list[dict[str, Any]] = [
    {
        "name": "Demo Baby",
        "birth_date": (TODAY - timedelta(days=95)).isoformat(),
        "sex": "other",
        "notes": "Fabricated demo infant for SPA screenshots. Not a real child.",
    },
    {
        "name": "Demo Sibling",
        "birth_date": (TODAY - timedelta(days=400)).isoformat(),
        "sex": "other",
        "notes": "Second fictional baby so Home shows a multi-baby list.",
    },
]

# Marker notes → idempotent create (skip if an event with this notes already exists).
DEMO_EVENTS: list[dict[str, Any]] = [
    {
        "kind": "pee",
        "notes": "demo:seed:pee",
        "hours_ago": 1.5,
    },
    {
        "kind": "poop",
        "notes": "demo:seed:poop",
        "hours_ago": 4,
    },
    {
        "kind": "feed_left",
        "notes": "demo:seed:feed_left",
        "hours_ago": 0.75,
        "duration_seconds": 720,
    },
    {
        "kind": "feed_right",
        "notes": "demo:seed:feed_right",
        "hours_ago": 3,
        "duration_seconds": 600,
    },
    {
        "kind": "feed_bottle",
        "notes": "demo:seed:feed_bottle",
        "hours_ago": 8,
        "duration_seconds": 300,
    },
    {
        "kind": "sleep",
        "notes": "demo:seed:sleep",
        "hours_ago": 2.5,
        "duration_seconds": 5400,
    },
]

# Extra historical logs so Wrapped year-in-review has enough data for screenshots.
_WRAPPED_KINDS = (
    "feed_left",
    "feed_right",
    "feed_bottle",
    "pee",
    "poop",
    "sleep",
    "feed_left",
    "pee",
    "poop",
    "sleep",
    "feed_bottle",
    "feed_left",
    "pee",
    "poop",
    "feed_right",
)
for _i, _kind in enumerate(_WRAPPED_KINDS):
    _spec: dict[str, Any] = {
        "kind": _kind,
        "notes": f"demo:seed:wrapped:{_i}",
        "hours_ago": 24 * (_i + 2) + (_i % 5),
    }
    if _kind == "sleep":
        _spec["duration_seconds"] = 3600 + _i * 120
    elif _kind.startswith("feed_"):
        _spec["duration_seconds"] = 480 + _i * 30
    DEMO_EVENTS.append(_spec)

DEMO_MEASUREMENTS: list[dict[str, Any]] = [
    {
        "notes": "demo:seed:measurement-recent",
        "days_ago": 2,
        "weight_kg": 6.2,
        "height_cm": 62.0,
    },
    {
        "notes": "demo:seed:measurement-earlier",
        "days_ago": 30,
        "weight_kg": 5.4,
        "height_cm": 58.5,
    },
]

DEMO_MILESTONE = {
    "catalog_key": "smiles",
    "title": "Social smile",
    "notes": "demo:seed:milestone-smiles",
    "achieved_days_ago": 40,
}

DEMO_TRACK = {
    "title": "Demo lullaby playlist",
    "external_url": "https://example.com/demo-lullaby-playlist",
}


class ApiClient:
    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")
        self.jar = CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(self.jar)
        )

    def request(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | None = None,
        *,
        ok: tuple[int, ...] = (200, 201, 204),
    ) -> Any:
        data = None
        headers = {"Accept": "application/json"}
        if body is not None:
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(
            f"{self.base}{path}", data=data, headers=headers, method=method
        )
        try:
            with self.opener.open(req, timeout=30) as resp:
                raw = resp.read()
                code = resp.status
                if code not in ok:
                    raise SystemExit(f"{method} {path} → HTTP {code}: {raw[:400]!r}")
                if not raw or code == 204:
                    return None
                return json.loads(raw.decode("utf-8"))
        except urllib.error.HTTPError as exc:
            raw = exc.read()
            if exc.code not in ok:
                raise SystemExit(
                    f"{method} {path} → HTTP {exc.code}: {raw[:400]!r}"
                ) from None
            if not raw:
                return None
            return json.loads(raw.decode("utf-8"))
        except urllib.error.URLError as exc:
            raise SystemExit(
                f"Cannot reach {self.base} ({exc.reason}). "
                "Start the API: cd services/api && uv run tummytime "
                "(or docker compose up)."
            ) from None


def _hours_ago(hours: float) -> str:
    return (
        datetime.now(timezone.utc) - timedelta(hours=hours)
    ).isoformat().replace("+00:00", "Z")


def ensure_owner(client: ApiClient) -> dict[str, Any]:
    try:
        user = client.request(
            "POST",
            "/api/auth/login",
            {"email": OWNER_EMAIL, "password": OWNER_PASSWORD},
            ok=(200,),
        )
        print(f"logged in as owner {user.get('email')}")
        return user
    except SystemExit:
        pass

    try:
        user = client.request(
            "POST",
            "/api/auth/register",
            {
                "email": OWNER_EMAIL,
                "password": OWNER_PASSWORD,
                "display_name": OWNER_NAME,
                "family_name": FAMILY_NAME,
            },
            ok=(200,),
        )
        print(f"registered owner {user.get('email')} / family {FAMILY_NAME}")
        return user
    except SystemExit as exc:
        # Race / existing account with different password
        raise SystemExit(
            f"{exc}\n"
            f"Could not login or register as {OWNER_EMAIL}.\n"
            "Use a throwaway SQLite (or set TUMMYTIME_DEMO_EMAIL / "
            "TUMMYTIME_DEMO_PASSWORD to match an existing user). Never seed prod."
        ) from None


def ensure_invitee(owner_client: ApiClient) -> dict[str, Any]:
    probe = ApiClient(API)
    try:
        user = probe.request(
            "POST",
            "/api/auth/login",
            {"email": INVITEE_EMAIL, "password": INVITEE_PASSWORD},
            ok=(200,),
        )
        print(f"invitee already exists: {user.get('email')}")
        return user
    except SystemExit:
        pass

    owner = owner_client.request("GET", "/api/auth/me")
    invite = owner_client.request(
        "POST", "/api/admin/invites", {"family_id": owner["family_id"]}
    )
    token = invite["token"]
    register_client = ApiClient(API)
    user = register_client.request(
        "POST",
        "/api/auth/accept-invite",
        {
            "token": token,
            "email": INVITEE_EMAIL,
            "display_name": INVITEE_NAME,
            "password": INVITEE_PASSWORD,
        },
    )
    print(f"registered invitee {user.get('email')}")
    return user


def ensure_babies(client: ApiClient) -> dict[str, int]:
    existing = client.request("GET", "/api/babies")
    by_name = {b["name"]: b for b in existing}
    out: dict[str, int] = {}
    for spec in DEMO_BABIES:
        name = spec["name"]
        if name in by_name:
            baby = by_name[name]
            print(f"baby exists {name} → {baby['id']}")
        else:
            baby = client.request(
                "POST",
                "/api/babies",
                {
                    "name": name,
                    "birth_date": spec["birth_date"],
                    "sex": spec.get("sex"),
                    "notes": spec.get("notes"),
                },
            )
            print(f"created baby {name} → {baby['id']}")
        out[name] = int(baby["id"])
    return out


def ensure_events(client: ApiClient, baby_id: int) -> None:
    events = client.request("GET", f"/api/babies/{baby_id}/events?limit=200")
    notes_seen = {e.get("notes") for e in events}
    for spec in DEMO_EVENTS:
        if spec["notes"] in notes_seen:
            continue
        body: dict[str, Any] = {
            "kind": spec["kind"],
            "notes": spec["notes"],
            "recorded_at": _hours_ago(float(spec["hours_ago"])),
        }
        if spec.get("duration_seconds") is not None:
            body["duration_seconds"] = spec["duration_seconds"]
        client.request("POST", f"/api/babies/{baby_id}/events", body)
        print(f"  + event {spec['kind']}")


def ensure_measurements(client: ApiClient, baby_id: int) -> None:
    rows = client.request("GET", f"/api/babies/{baby_id}/measurements")
    notes_seen = {m.get("notes") for m in rows}
    for spec in DEMO_MEASUREMENTS:
        if spec["notes"] in notes_seen:
            continue
        recorded = (
            datetime.now(timezone.utc) - timedelta(days=int(spec["days_ago"]))
        ).isoformat().replace("+00:00", "Z")
        client.request(
            "POST",
            f"/api/babies/{baby_id}/measurements",
            {
                "recorded_at": recorded,
                "weight_kg": spec["weight_kg"],
                "height_cm": spec["height_cm"],
                "notes": spec["notes"],
            },
        )
        print(f"  + measurement {spec['notes']}")


def ensure_milestone(client: ApiClient, baby_id: int) -> int | None:
    rows = client.request("GET", f"/api/babies/{baby_id}/milestones")
    for m in rows:
        if m.get("catalog_key") == DEMO_MILESTONE["catalog_key"] or m.get(
            "notes"
        ) == DEMO_MILESTONE["notes"]:
            print(f"milestone exists → {m['id']}")
            return int(m["id"])
    achieved = TODAY - timedelta(days=int(DEMO_MILESTONE["achieved_days_ago"]))
    m = client.request(
        "POST",
        f"/api/babies/{baby_id}/milestones",
        {
            "title": DEMO_MILESTONE["title"],
            "catalog_key": DEMO_MILESTONE["catalog_key"],
            "achieved_at": achieved.isoformat(),
            "notes": DEMO_MILESTONE["notes"],
        },
    )
    print(f"created milestone → {m['id']}")
    return int(m["id"])


def ensure_track(client: ApiClient) -> int | None:
    tracks = client.request("GET", "/api/tracks")
    for t in tracks:
        if t.get("title") == DEMO_TRACK["title"]:
            print(f"track exists → {t['id']}")
            return int(t["id"])
    t = client.request(
        "POST",
        "/api/tracks/external",
        {
            "title": DEMO_TRACK["title"],
            "external_url": DEMO_TRACK["external_url"],
        },
    )
    print(f"created external track → {t['id']}")
    return int(t["id"])


def ensure_admin_extras(client: ApiClient) -> None:
    """Second family, custom role, and pending invite for admin console shots."""
    roles = client.request("GET", "/api/admin/roles")
    if not any(r["name"] == ADMIN_DEMO_ROLE for r in roles):
        client.request(
            "POST",
            "/api/admin/roles",
            {
                "name": ADMIN_DEMO_ROLE,
                "description": "Fictional demo role: logs care, reads babies.",
                "permissions": ["babies:read", "care:read", "care:write"],
            },
        )
        print(f"created custom role {ADMIN_DEMO_ROLE}")

    families = client.request("GET", "/api/admin/families")
    other = next((f for f in families if f["name"] == ADMIN_DEMO_FAMILY), None)
    if other is None:
        other = client.request(
            "POST", "/api/admin/families", {"name": ADMIN_DEMO_FAMILY}
        )
        print(f"created family {ADMIN_DEMO_FAMILY}")

    users = client.request("GET", "/api/admin/users")
    if not any(u["email"] == ADMIN_DEMO_SITTER_EMAIL for u in users):
        invite = client.request(
            "POST",
            "/api/admin/invites",
            {"family_id": other["id"], "role": ADMIN_DEMO_ROLE},
        )
        ApiClient(API).request(
            "POST",
            "/api/auth/accept-invite",
            {
                "token": invite["token"],
                "email": ADMIN_DEMO_SITTER_EMAIL,
                "display_name": "Demo Sitter",
                "password": INVITEE_PASSWORD,
            },
        )
        print(f"registered {ADMIN_DEMO_SITTER_EMAIL}")

    invites = client.request("GET", "/api/admin/invites")
    if not any(i["email"] == ADMIN_DEMO_PENDING_EMAIL for i in invites):
        client.request(
            "POST",
            "/api/admin/invites",
            {"family_id": other["id"], "email": ADMIN_DEMO_PENDING_EMAIL},
        )
        print(f"created pending invite for {ADMIN_DEMO_PENDING_EMAIL}")


def ensure_prefs_en_light(client: ApiClient) -> None:
    """Prefer English + light for predictable PR Proof screenshots."""
    client.request(
        "PATCH",
        "/api/me/preferences",
        {"locale": "en", "theme": "light"},
    )


def main() -> None:
    if len(OWNER_PASSWORD) < 8 or len(INVITEE_PASSWORD) < 8:
        raise SystemExit("demo passwords must be at least 8 characters")

    health = ApiClient(API).request("GET", "/api/health")
    if health.get("status") != "ok":
        raise SystemExit(f"unexpected /api/health: {health}")

    client = ApiClient(API)
    owner = ensure_owner(client)
    invitee = ensure_invitee(client)

    # Re-establish owner session after invitee registration.
    client.request(
        "POST",
        "/api/auth/login",
        {"email": OWNER_EMAIL, "password": OWNER_PASSWORD},
    )
    ensure_prefs_en_light(client)

    babies = ensure_babies(client)
    primary_id = babies.get("Demo Baby")
    if primary_id is None:
        raise SystemExit("Demo Baby missing after seed")

    print(f"seeding care data for baby id={primary_id}")
    ensure_events(client, primary_id)
    ensure_measurements(client, primary_id)
    milestone_id = ensure_milestone(client, primary_id)
    track_id = ensure_track(client)
    if owner.get("is_app_admin") or "app:admin" in (owner.get("permissions") or []):
        ensure_admin_extras(client)

    state = {
        "api_url": API,
        "owner_email": OWNER_EMAIL,
        "invitee_email": INVITEE_EMAIL,
        "owner_id": owner.get("id"),
        "invitee_id": invitee.get("id"),
        "family_id": owner.get("family_id"),
        "family_name": owner.get("family_name") or FAMILY_NAME,
        "babies": babies,
        "primary_baby_id": primary_id,
        "milestone_id": milestone_id,
        "track_id": track_id,
        "note": "Fabricated demo data only — not for production. No real PII.",
    }
    STATE_PATH.parent.mkdir(parents=True, exist_ok=True)
    STATE_PATH.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {STATE_PATH}")
    print(
        json.dumps(
            {
                "primary_baby_id": primary_id,
                "baby_count": len(babies),
                "family_id": state["family_id"],
            }
        )
    )


if __name__ == "__main__":
    main()
