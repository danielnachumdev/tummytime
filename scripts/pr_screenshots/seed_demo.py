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

import io
import json
import os
import uuid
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
WAITLIST_DEMO_EMAIL = "avery@example.com"
STATE_PATH = Path(
    os.environ.get("TUMMYTIME_DEMO_STATE", "/tmp/tummytime-pr-demo/state.json")
)

# Relative fictional ages — never real birth dates.
TODAY = date.today()
DEMO_BABIES: list[dict[str, Any]] = [
    {
        "name": "Demo Baby",
        "birth_date": (TODAY - timedelta(days=95)).isoformat(),
        "sex": "female",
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
        "amount": 90,
        "amount_unit": "ml",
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
    if _kind == "feed_bottle":
        _spec["amount"] = 90
        _spec["amount_unit"] = "ml"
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
    {
        "notes": "demo:seed:measurement-celebration",
        "days_ago": 12,
        "weight_kg": 5.8,
        "height_cm": 60.0,
    },
]

DEMO_MILESTONE = {
    "catalog_key": "smiles",
    "title": "Social smile",
    "notes": "demo:seed:milestone-smiles",
    "achieved_days_ago": 40,
}

# Extra album pages with synthetic photos (PII-safe gradients, not real babies).
DEMO_ALBUM_MILESTONES: list[dict[str, Any]] = [
    {
        "catalog_key": "smiles",
        "title": "Social smile",
        "notes": "demo:seed:milestone-smiles",
        "achieved_days_ago": 40,
        "photos": 1,
        "tone": (244, 162, 97),
    },
    {
        "catalog_key": "holds_head",
        "title": "Holds head up",
        "notes": "demo:seed:milestone-holds-head",
        "achieved_days_ago": 55,
        "photos": 2,
        "tone": (42, 157, 143),
    },
    {
        "catalog_key": "rolls",
        "title": "Rolls over",
        "notes": "demo:seed:milestone-rolls",
        "achieved_days_ago": 70,
        "photos": 1,
        "tone": (231, 111, 81),
    },
    {
        "catalog_key": "laughs",
        "title": "First laugh",
        "notes": "demo:seed:milestone-laughs",
        "achieved_days_ago": 25,
        "photos": 3,
        "tone": (69, 123, 157),
    },
    {
        "catalog_key": "first_photo",
        "title": "My first photo",
        "notes": "demo:seed:memory-first-photo",
        "kind": "memory",
        "achieved_days_ago": 80,
        "photos": 1,
        "tone": (186, 104, 140),
    },
    {
        "catalog_key": "kiss_from_mom",
        "title": "Kiss from mom",
        "notes": "demo:seed:memory-kiss-mom",
        "kind": "memory",
        "achieved_days_ago": 75,
        "photos": 1,
        "tone": (129, 178, 154),
    },
    {
        "catalog_key": "hospital_goodbye",
        "title": "Leaving the hospital",
        "notes": "demo:seed:memory-hospital",
        "kind": "memory",
        "achieved_days_ago": 85,
        "photos": 2,
        "tone": (244, 211, 94),
    },
]

DEMO_TRACK = {
    "title": "Demo lullaby playlist",
    "external_url": "https://example.com/demo-lullaby-playlist",
}
DEMO_YOUTUBE_TRACK = {
    "title": "Demo YouTube lullaby",
    "external_url": "https://www.youtube.com/watch?v=demoVideo01",
}
DEMO_SPOTIFY_TRACK = {
    "title": "Demo Spotify mix",
    "external_url": "https://open.spotify.com/track/demoTrack01",
}
DEMO_UPLOAD_TRACK = {
    "title": "Demo local lullaby",
    "filename": "demo-local-lullaby.mp3",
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
        return self._open(method, path, data=data, headers=headers, ok=ok)

    def upload(
        self,
        method: str,
        path: str,
        *,
        field: str,
        filename: str,
        content: bytes,
        content_type: str,
        fields: dict[str, str] | None = None,
        ok: tuple[int, ...] = (200, 201, 204),
    ) -> Any:
        boundary = f"----ttseed{uuid.uuid4().hex}"
        parts: list[bytes] = []
        for name, value in (fields or {}).items():
            parts.append(
                (
                    f"--{boundary}\r\n"
                    f'Content-Disposition: form-data; name="{name}"\r\n\r\n'
                    f"{value}\r\n"
                ).encode("utf-8")
            )
        parts.append(
            (
                f"--{boundary}\r\n"
                f'Content-Disposition: form-data; name="{field}"; filename="{filename}"\r\n'
                f"Content-Type: {content_type}\r\n\r\n"
            ).encode("utf-8")
            + content
            + b"\r\n"
        )
        parts.append(f"--{boundary}--\r\n".encode("utf-8"))
        body = b"".join(parts)
        headers = {
            "Accept": "application/json",
            "Content-Type": f"multipart/form-data; boundary={boundary}",
        }
        return self._open(method, path, data=body, headers=headers, ok=ok)

    def _open(
        self,
        method: str,
        path: str,
        *,
        data: bytes | None,
        headers: dict[str, str],
        ok: tuple[int, ...],
    ) -> Any:
        req = urllib.request.Request(
            f"{self.base}{path}", data=data, headers=headers, method=method
        )
        try:
            with self.opener.open(req, timeout=120) as resp:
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
            "/api/v1/auth/login",
            {
                "strategy": "password",
                "credentials": {"email": OWNER_EMAIL, "password": OWNER_PASSWORD},
            },
            ok=(200,),
        )
        print(f"logged in as owner {user.get('email')}")
        return user
    except SystemExit:
        pass

    try:
        user = client.request(
            "POST",
            "/api/v1/auth/register",
            {
                "email": OWNER_EMAIL,
                "password": OWNER_PASSWORD,
                "display_name": OWNER_NAME,
                "family_name": FAMILY_NAME,
                "accept_terms": True,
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
            "/api/v1/auth/login",
            {
                "strategy": "password",
                "credentials": {"email": INVITEE_EMAIL, "password": INVITEE_PASSWORD},
            },
            ok=(200,),
        )
        print(f"invitee already exists: {user.get('email')}")
        return user
    except SystemExit:
        pass

    owner = owner_client.request("GET", "/api/v1/auth/me")
    invite = owner_client.request(
        "POST", "/api/v1/admin/invites", {"family_id": owner["family_id"]}
    )
    token = invite["token"]
    register_client = ApiClient(API)
    user = register_client.request(
        "POST",
        "/api/v1/auth/accept-invite",
        {
            "token": token,
            "email": INVITEE_EMAIL,
            "display_name": INVITEE_NAME,
            "accept_terms": True,
            "password": INVITEE_PASSWORD,
        },
    )
    print(f"registered invitee {user.get('email')}")
    return user


def ensure_babies(client: ApiClient) -> dict[str, int]:
    existing = client.request("GET", "/api/v1/babies")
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
                "/api/v1/babies",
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
    events = client.request("GET", f"/api/v1/babies/{baby_id}/events?limit=200")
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
        if spec.get("amount") is not None:
            body["amount"] = spec["amount"]
        if spec.get("amount_unit") is not None:
            body["amount_unit"] = spec["amount_unit"]
        client.request("POST", f"/api/v1/babies/{baby_id}/events", body)
        print(f"  + event {spec['kind']}")


def ensure_measurements(client: ApiClient, baby_id: int) -> None:
    rows = client.request("GET", f"/api/v1/babies/{baby_id}/measurements")
    notes_seen = {m.get("notes") for m in rows}
    for spec in DEMO_MEASUREMENTS:
        if spec["notes"] in notes_seen:
            continue
        recorded = (
            datetime.now(timezone.utc) - timedelta(days=int(spec["days_ago"]))
        ).isoformat().replace("+00:00", "Z")
        client.request(
            "POST",
            f"/api/v1/babies/{baby_id}/measurements",
            {
                "recorded_at": recorded,
                "weight_kg": spec["weight_kg"],
                "height_cm": spec["height_cm"],
                "notes": spec["notes"],
            },
        )
        print(f"  + measurement {spec['notes']}")


def _demo_jpeg(label: str, tone: tuple[int, int, int], variant: int = 0) -> bytes:
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError as exc:
        raise SystemExit(
            "Pillow is required to seed album photos (pip/uv install pillow)."
        ) from exc

    w, h = 960, 1200
    im = Image.new("RGB", (w, h), tone)
    draw = ImageDraw.Draw(im)
    # Simple geometric deco so pages look distinct in the album.
    inset = 40 + variant * 12
    draw.rectangle((inset, inset, w - inset, h - inset), outline=(255, 255, 255), width=6)
    draw.ellipse(
        (w // 4, h // 3, 3 * w // 4, 2 * h // 3),
        outline=(255, 255, 255),
        width=4,
    )
    try:
        font = ImageFont.truetype(
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 42
        )
    except OSError:
        font = ImageFont.load_default()
    text = f"{label} #{variant + 1}"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    draw.text(((w - tw) / 2, h - th - 64), text, fill=(255, 255, 255), font=font)
    buf = io.BytesIO()
    im.save(buf, format="JPEG", quality=88)
    return buf.getvalue()


def ensure_milestone(client: ApiClient, baby_id: int) -> int | None:
    """Back-compat single milestone; prefer ensure_album_milestones for photos."""
    rows = client.request("GET", f"/api/v1/babies/{baby_id}/milestones")
    for m in rows:
        if m.get("catalog_key") == DEMO_MILESTONE["catalog_key"] or m.get(
            "notes"
        ) == DEMO_MILESTONE["notes"]:
            print(f"milestone exists → {m['id']}")
            return int(m["id"])
    achieved = TODAY - timedelta(days=int(DEMO_MILESTONE["achieved_days_ago"]))
    m = client.request(
        "POST",
        f"/api/v1/babies/{baby_id}/milestones",
        {
            "title": DEMO_MILESTONE["title"],
            "catalog_key": DEMO_MILESTONE["catalog_key"],
            "achieved_at": achieved.isoformat(),
            "notes": DEMO_MILESTONE["notes"],
        },
    )
    print(f"created milestone → {m['id']}")
    return int(m["id"])


def ensure_album_milestones(client: ApiClient, baby_id: int) -> list[int]:
    """Create several milestones and attach synthetic JPEGs for album preview/export."""
    rows = client.request("GET", f"/api/v1/babies/{baby_id}/milestones")
    by_notes = {m.get("notes"): m for m in rows}
    ids: list[int] = []
    for spec in DEMO_ALBUM_MILESTONES:
        existing = by_notes.get(spec["notes"])
        if existing:
            mid = int(existing["id"])
            print(f"album milestone exists → {mid} ({spec['title']})")
        else:
            achieved = TODAY - timedelta(days=int(spec["achieved_days_ago"]))
            body: dict[str, Any] = {
                "title": spec["title"],
                "achieved_at": achieved.isoformat(),
                "notes": spec["notes"],
            }
            if spec.get("kind"):
                body["kind"] = spec["kind"]
            if spec.get("catalog_key"):
                body["catalog_key"] = spec["catalog_key"]
            m = client.request("POST", f"/api/v1/babies/{baby_id}/milestones", body)
            mid = int(m["id"])
            print(f"created album milestone → {mid} ({spec['title']})")
            existing = m

        media = existing.get("media") or []
        have = len(media)
        want = int(spec["photos"])
        for i in range(have, want):
            jpeg = _demo_jpeg(str(spec["title"]), tuple(spec["tone"]), variant=i)
            client.upload(
                "POST",
                f"/api/v1/babies/{baby_id}/milestones/{mid}/media",
                field="file",
                filename=f"demo-{mid}-{i + 1}.jpg",
                content=jpeg,
                content_type="image/jpeg",
            )
            print(f"  + photo {i + 1}/{want} for milestone {mid}")
        ids.append(mid)
    return ids


def _track_by_title(tracks: list[dict[str, Any]], title: str) -> dict[str, Any] | None:
    for track in tracks:
        if track.get("title") == title:
            return track
    return None


def ensure_external_track(client: ApiClient, spec: dict[str, str]) -> int:
    tracks = client.request("GET", "/api/v1/tracks")
    existing = _track_by_title(tracks, spec["title"])
    if existing is not None:
        print(f"track exists → {existing['id']}")
        return int(existing["id"])
    created = client.request(
        "POST",
        "/api/v1/tracks/external",
        {
            "title": spec["title"],
            "external_url": spec["external_url"],
        },
    )
    print(f"created external track → {created['id']}")
    return int(created["id"])


def ensure_upload_track(client: ApiClient) -> int:
    tracks = client.request("GET", "/api/v1/tracks")
    existing = _track_by_title(tracks, DEMO_UPLOAD_TRACK["title"])
    if existing is not None:
        print(f"track exists → {existing['id']}")
        return int(existing["id"])
    created = client.upload(
        "POST",
        "/api/v1/tracks/upload",
        field="file",
        filename=DEMO_UPLOAD_TRACK["filename"],
        content=b"ID3demo-local-lullaby",
        content_type="audio/mpeg",
        fields={"title": DEMO_UPLOAD_TRACK["title"]},
    )
    print(f"created upload track → {created['id']}")
    return int(created["id"])


def ensure_track(client: ApiClient) -> int | None:
    """Seed dummy YouTube, Spotify, upload, and fallback-link tracks for Music shots."""
    youtube_id = ensure_external_track(client, DEMO_YOUTUBE_TRACK)
    ensure_external_track(client, DEMO_SPOTIFY_TRACK)
    ensure_upload_track(client)
    ensure_external_track(client, DEMO_TRACK)
    return youtube_id


def ensure_admin_extras(client: ApiClient) -> None:
    """Second family, custom role, and pending invite for admin console shots."""
    roles = client.request("GET", "/api/v1/admin/roles")
    if not any(r["name"] == ADMIN_DEMO_ROLE for r in roles):
        client.request(
            "POST",
            "/api/v1/admin/roles",
            {
                "name": ADMIN_DEMO_ROLE,
                "description": "Fictional demo role: logs care, reads babies.",
                "permissions": ["babies:read", "care:read", "care:write"],
            },
        )
        print(f"created custom role {ADMIN_DEMO_ROLE}")

    families = client.request("GET", "/api/v1/admin/families")
    other = next((f for f in families if f["name"] == ADMIN_DEMO_FAMILY), None)
    if other is None:
        other = client.request(
            "POST", "/api/v1/admin/families", {"name": ADMIN_DEMO_FAMILY}
        )
        print(f"created family {ADMIN_DEMO_FAMILY}")

    users = client.request("GET", "/api/v1/admin/users")
    if not any(u["email"] == ADMIN_DEMO_SITTER_EMAIL for u in users):
        invite = client.request(
            "POST",
            "/api/v1/admin/invites",
            {"family_id": other["id"], "role": ADMIN_DEMO_ROLE},
        )
        ApiClient(API).request(
            "POST",
            "/api/v1/auth/accept-invite",
            {
                "token": invite["token"],
                "email": ADMIN_DEMO_SITTER_EMAIL,
                "display_name": "Demo Sitter",
                "accept_terms": True,
                "password": INVITEE_PASSWORD,
            },
        )
        print(f"registered {ADMIN_DEMO_SITTER_EMAIL}")

    invites = client.request("GET", "/api/v1/admin/invites")
    if not any(i["email"] == ADMIN_DEMO_PENDING_EMAIL for i in invites):
        client.request(
            "POST",
            "/api/v1/admin/invites",
            {"family_id": other["id"], "email": ADMIN_DEMO_PENDING_EMAIL},
        )
        print(f"created pending invite for {ADMIN_DEMO_PENDING_EMAIL}")


def ensure_waitlisted_request(client: ApiClient, previous: dict[str, Any]) -> str | None:
    """Reject a fictional beta request and join its waitlist; return the raw link token.

    The API stores only the token hash, so a re-run reuses the token from the last state.
    """
    requests = client.request("GET", "/api/v1/admin/beta-requests")
    if any(r["email"] == WAITLIST_DEMO_EMAIL for r in requests):
        return previous.get("waitlist_token")
    ApiClient(API).request(
        "POST",
        "/api/v1/auth/beta-requests",
        {"family_name": "The Avery family", "email": WAITLIST_DEMO_EMAIL, "locale": "en"},
    )
    requests = client.request("GET", "/api/v1/admin/beta-requests")
    row = next(r for r in requests if r["email"] == WAITLIST_DEMO_EMAIL)
    rejected = client.request("POST", f"/api/v1/admin/beta-requests/{row['id']}/reject")
    token = str(rejected.get("waitlist_path", "")).removeprefix("/waitlist/") or None
    if token:
        ApiClient(API).request("POST", f"/api/v1/auth/waitlist/{token}")
        print(f"waitlisted {WAITLIST_DEMO_EMAIL}")
    return token


def _previous_state() -> dict[str, Any]:
    try:
        return json.loads(STATE_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def ensure_prefs_en_light(client: ApiClient) -> None:
    """Prefer English + light for predictable PR Proof screenshots."""
    client.request(
        "PATCH",
        "/api/v1/me/preferences",
        {"locale": "en", "theme": "light"},
    )


def ensure_onboarding_complete(client: ApiClient) -> None:
    """Demo families are established, so skip first-run setup."""
    client.request(
        "PATCH",
        "/api/v1/family/preferences",
        {"onboarding_complete": True},
    )


def main() -> None:
    if len(OWNER_PASSWORD) < 8 or len(INVITEE_PASSWORD) < 8:
        raise SystemExit("demo passwords must be at least 8 characters")

    health = ApiClient(API).request("GET", "/api/v1/health")
    if health.get("status") != "ok":
        raise SystemExit(f"unexpected /api/v1/health: {health}")

    client = ApiClient(API)
    owner = ensure_owner(client)
    me = client.request("GET", "/api/v1/auth/me")
    if me.get("registration_status") == "pending":
        raise SystemExit(
            "demo owner is waiting for email confirmation, so signed-in pages "
            "will not open. Start the screenshot API with RESEND_API_KEY empty "
            "(scripts/pr_screenshots/demo.sh up does this)."
        )
    invitee = ensure_invitee(client)

    # Re-establish owner session after invitee registration.
    client.request(
        "POST",
        "/api/v1/auth/login",
        {
            "strategy": "password",
            "credentials": {"email": OWNER_EMAIL, "password": OWNER_PASSWORD},
        },
    )
    ensure_prefs_en_light(client)
    ensure_onboarding_complete(client)

    babies = ensure_babies(client)
    primary_id = babies.get("Demo Baby")
    if primary_id is None:
        raise SystemExit("Demo Baby missing after seed")

    print(f"seeding care data for baby id={primary_id}")
    ensure_events(client, primary_id)
    ensure_measurements(client, primary_id)
    album_ids = ensure_album_milestones(client, primary_id)
    milestone_id = album_ids[0] if album_ids else ensure_milestone(client, primary_id)
    track_id = ensure_track(client)
    waitlist_token = None
    if owner.get("is_app_admin") or "app:admin" in (owner.get("permissions") or []):
        ensure_admin_extras(client)
        waitlist_token = ensure_waitlisted_request(client, _previous_state())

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
        "waitlist_token": waitlist_token,
        "db_path": os.environ.get("TUMMYTIME_DEMO_DB", ""),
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
