from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class RouteSpec:
    """One FastAPI route inventory row for Authn / Authz / Db coverage."""

    method: str
    path: str
    authn: str  # public | optional | required
    perm: str  # permission code, app:admin, authenticated, or -
    mutates_db: bool
    baby_scoped: bool


def probe_path(path: str) -> str:
    """Replace path params with dummy ids for anonymous probes."""
    out = path
    for name in (
        "baby_id",
        "event_id",
        "milestone_id",
        "media_id",
        "measurement_id",
        "share_id",
        "subscription_id",
        "rule_id",
        "token_id",
        "track_id",
        "family_id",
        "user_id",
        "role_id",
        "invite_id",
        "request_id",
        "session_id",
        "item_key",
        "key",
    ):
        out = out.replace("{" + name + "}", "week1" if name == "key" else "1")
    out = out.replace("{token}", "probe-token")
    return out


ROUTE_MATRIX: tuple[RouteSpec, ...] = (
    RouteSpec("GET", "/api/v1/admin/backup/export", "required", "app:admin", False, False),
    RouteSpec("POST", "/api/v1/admin/backup/import", "required", "app:admin", True, False),
    RouteSpec("GET", "/api/v1/admin/families", "required", "app:admin", False, False),
    RouteSpec("POST", "/api/v1/admin/families", "required", "app:admin", True, False),
    RouteSpec("DELETE", "/api/v1/admin/families/{family_id}", "required", "app:admin", True, False),
    RouteSpec("PATCH", "/api/v1/admin/families/{family_id}", "required", "app:admin", True, False),
    RouteSpec("GET", "/api/v1/admin/beta-requests", "required", "app:admin", False, False),
    RouteSpec(
        "POST",
        "/api/v1/admin/beta-requests/{request_id}/approve",
        "required",
        "app:admin",
        True,
        False,
    ),
    RouteSpec(
        "POST",
        "/api/v1/admin/beta-requests/{request_id}/reject",
        "required",
        "app:admin",
        True,
        False,
    ),
    RouteSpec("GET", "/api/v1/admin/invites", "required", "app:admin", False, False),
    RouteSpec("POST", "/api/v1/admin/invites", "required", "app:admin", True, False),
    RouteSpec("POST", "/api/v1/admin/invites/new-family", "required", "app:admin", True, False),
    RouteSpec("DELETE", "/api/v1/admin/invites/{invite_id}", "required", "app:admin", True, False),
    RouteSpec(
        "POST", "/api/v1/admin/invites/{invite_id}/resend", "required", "app:admin", True, False
    ),
    RouteSpec("GET", "/api/v1/admin/permissions", "required", "app:admin", False, False),
    RouteSpec("GET", "/api/v1/admin/roles", "required", "app:admin", False, False),
    RouteSpec("POST", "/api/v1/admin/roles", "required", "app:admin", True, False),
    RouteSpec("DELETE", "/api/v1/admin/roles/{role_id}", "required", "app:admin", True, False),
    RouteSpec("PATCH", "/api/v1/admin/roles/{role_id}", "required", "app:admin", True, False),
    RouteSpec("GET", "/api/v1/admin/usage", "required", "app:admin", False, False),
    RouteSpec("GET", "/api/v1/admin/users", "required", "app:admin", False, False),
    RouteSpec(
        "PATCH", "/api/v1/admin/users/{user_id}/app-admin", "required", "app:admin", True, False
    ),
    RouteSpec(
        "POST", "/api/v1/admin/users/{user_id}/disable", "required", "app:admin", True, False
    ),
    RouteSpec("POST", "/api/v1/admin/users/{user_id}/enable", "required", "app:admin", True, False),
    RouteSpec(
        "DELETE", "/api/v1/admin/users/{user_id}/membership", "required", "app:admin", True, False
    ),
    RouteSpec("POST", "/api/v1/admin/users/{user_id}/move", "required", "app:admin", True, False),
    RouteSpec("PATCH", "/api/v1/admin/users/{user_id}/role", "required", "app:admin", True, False),
    RouteSpec("POST", "/api/v1/auth/accept-invite", "public", "-", True, False),
    RouteSpec("POST", "/api/v1/auth/email/confirm", "required", "authenticated", True, False),
    RouteSpec("POST", "/api/v1/auth/email/resend", "required", "authenticated", True, False),
    RouteSpec("GET", "/api/v1/auth/invites/{token}", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/auth/login-strategies", "public", "-", False, False),
    RouteSpec("POST", "/api/v1/auth/login", "public", "-", True, False),
    RouteSpec("POST", "/api/v1/auth/logout", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/auth/me", "optional", "-", False, False),
    RouteSpec("POST", "/api/v1/auth/register", "public", "-", True, False),
    RouteSpec("GET", "/api/v1/auth/registration-open", "public", "-", False, False),
    RouteSpec("POST", "/api/v1/auth/beta-requests", "public", "-", True, False),
    RouteSpec("POST", "/api/v1/auth/waitlist/{token}", "public", "-", True, False),
    RouteSpec("DELETE", "/api/v1/family", "required", "authenticated", True, False),
    RouteSpec("GET", "/api/v1/family/preferences", "required", "family:read", False, False),
    RouteSpec("PATCH", "/api/v1/family/preferences", "required", "authenticated", True, False),
    RouteSpec("GET", "/api/v1/family/archive", "required", "authenticated", False, False),
    RouteSpec("GET", "/api/v1/family/archive/export", "required", "authenticated", False, False),
    RouteSpec("POST", "/api/v1/family/archive/import", "required", "authenticated", True, False),
    RouteSpec("POST", "/api/v1/family/delete-code", "required", "authenticated", True, False),
    RouteSpec(
        "GET", "/api/v1/family/migration/template", "required", "authenticated", False, False
    ),
    RouteSpec("POST", "/api/v1/family/migration/import", "required", "authenticated", True, False),
    RouteSpec("GET", "/api/v1/family/invites", "required", "family:invite", False, False),
    RouteSpec("POST", "/api/v1/family/invites", "required", "family:invite", True, False),
    RouteSpec(
        "POST",
        "/api/v1/family/invites/{invite_id}/resend",
        "required",
        "family:invite",
        True,
        False,
    ),
    RouteSpec(
        "DELETE", "/api/v1/family/invites/{invite_id}", "required", "family:invite", True, False
    ),
    RouteSpec("GET", "/api/v1/babies", "required", "babies:read", False, False),
    RouteSpec("POST", "/api/v1/babies", "required", "babies:write", True, False),
    RouteSpec("GET", "/api/v1/babies/{baby_id}", "required", "babies:read", False, True),
    RouteSpec("PATCH", "/api/v1/babies/{baby_id}", "required", "babies:write", True, True),
    RouteSpec(
        "GET",
        "/api/v1/babies/{baby_id}/album/export-options",
        "required",
        "milestones:read",
        False,
        True,
    ),
    RouteSpec(
        "GET",
        "/api/v1/babies/{baby_id}/album/export.epb",
        "required",
        "milestones:read",
        False,
        True,
    ),
    RouteSpec(
        "GET", "/api/v1/babies/{baby_id}/album/shares", "required", "milestones:read", False, True
    ),
    RouteSpec(
        "POST", "/api/v1/babies/{baby_id}/album/shares", "required", "milestones:write", True, True
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/album/shares/{share_id}/revoke",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec("DELETE", "/api/v1/babies/{baby_id}/avatar", "required", "babies:write", True, True),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/avatar", "required", "babies:read", False, True),
    RouteSpec("POST", "/api/v1/babies/{baby_id}/avatar", "required", "babies:write", True, True),
    RouteSpec("PUT", "/api/v1/babies/{baby_id}/avatar", "required", "babies:write", True, True),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/brief", "required", "care:read", False, True),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/events", "required", "care:read", False, True),
    RouteSpec("POST", "/api/v1/babies/{baby_id}/events", "required", "care:write", True, True),
    RouteSpec(
        "GET", "/api/v1/babies/{baby_id}/events/export.csv", "required", "care:read", False, True
    ),
    RouteSpec(
        "POST", "/api/v1/babies/{baby_id}/events/import", "required", "care:write", True, True
    ),
    RouteSpec(
        "DELETE", "/api/v1/babies/{baby_id}/events/{event_id}", "required", "care:write", True, True
    ),
    RouteSpec(
        "PATCH", "/api/v1/babies/{baby_id}/events/{event_id}", "required", "care:write", True, True
    ),
    RouteSpec(
        "GET", "/api/v1/babies/{baby_id}/measurements", "required", "growth:read", False, True
    ),
    RouteSpec(
        "POST", "/api/v1/babies/{baby_id}/measurements", "required", "growth:write", True, True
    ),
    RouteSpec(
        "DELETE",
        "/api/v1/babies/{baby_id}/measurements/{measurement_id}",
        "required",
        "growth:write",
        True,
        True,
    ),
    RouteSpec(
        "PATCH",
        "/api/v1/babies/{baby_id}/measurements/{measurement_id}",
        "required",
        "growth:write",
        True,
        True,
    ),
    RouteSpec(
        "GET", "/api/v1/babies/{baby_id}/milestones", "required", "milestones:read", False, True
    ),
    RouteSpec(
        "POST", "/api/v1/babies/{baby_id}/milestones", "required", "milestones:write", True, True
    ),
    RouteSpec(
        "DELETE",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec(
        "PATCH",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}/media",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec(
        "PUT",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}/media/reorder",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec(
        "DELETE",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec(
        "PATCH",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec(
        "GET",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/content",
        "required",
        "milestones:read",
        False,
        True,
    ),
    RouteSpec(
        "GET",
        "/api/v1/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/thumb",
        "required",
        "milestones:read",
        False,
        True,
    ),
    RouteSpec(
        "GET", "/api/v1/babies/{baby_id}/routine/today", "required", "milestones:read", False, True
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/routine/today/{item_key}/check",
        "required",
        "milestones:write",
        True,
        True,
    ),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/stats", "required", "care:read", False, True),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/tips", "required", "milestones:read", False, True),
    RouteSpec(
        "GET", "/api/v1/babies/{baby_id}/tips/today", "required", "milestones:read", False, True
    ),
    RouteSpec(
        "GET", "/api/v1/babies/{baby_id}/tummytime-timer", "required", "care:read", False, True
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/tummytime-timer/start",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/tummytime-timer/stop",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/sleep-timer", "required", "care:read", False, True),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/sleep-timer/start",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/sleep-timer/stop",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/sleep-timer/cancel",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/feed-timer", "required", "care:read", False, True),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/feed-timer/start",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/feed-timer/stop",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/feed-timer/cancel",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/celebrations", "required", "care:read", True, True),
    RouteSpec(
        "GET",
        "/api/v1/babies/{baby_id}/celebrations/{key}/shares",
        "required",
        "care:read",
        False,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/celebrations/{key}/shares",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec(
        "POST",
        "/api/v1/babies/{baby_id}/celebrations/{key}/shares/{share_id}/revoke",
        "required",
        "care:write",
        True,
        True,
    ),
    RouteSpec(
        "GET",
        "/api/v1/babies/{baby_id}/celebrations/{key}/wrapped",
        "required",
        "care:read",
        False,
        True,
    ),
    RouteSpec("GET", "/api/v1/babies/{baby_id}/wrapped", "required", "care:read", False, True),
    RouteSpec("GET", "/api/v1/health", "public", "-", False, False),
    RouteSpec(
        "POST",
        "/api/v1/lupa/babies/{baby_id}/album/export",
        "required",
        "milestones:read",
        True,
        True,
    ),
    RouteSpec(
        "GET",
        "/api/v1/lupa/babies/{baby_id}/album/photo-summary",
        "required",
        "milestones:read",
        False,
        True,
    ),
    RouteSpec("GET", "/api/v1/lupa/oauth/callback", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/lupa/oauth/client-metadata", "public", "-", False, False),
    RouteSpec("POST", "/api/v1/lupa/oauth/disconnect", "required", "authenticated", True, False),
    RouteSpec("POST", "/api/v1/lupa/oauth/start", "required", "authenticated", True, False),
    RouteSpec("GET", "/api/v1/lupa/status", "required", "authenticated", False, False),
    RouteSpec("GET", "/api/v1/lupa/tools", "required", "authenticated", False, False),
    RouteSpec("GET", "/api/v1/me/nudges", "required", "authenticated", False, False),
    RouteSpec("PATCH", "/api/v1/me/preferences", "required", "authenticated", True, False),
    RouteSpec("GET", "/api/v1/me/push/subscriptions", "required", "push:manage", False, False),
    RouteSpec("POST", "/api/v1/me/push/subscriptions", "required", "push:manage", True, False),
    RouteSpec(
        "DELETE",
        "/api/v1/me/push/subscriptions/{subscription_id}",
        "required",
        "push:manage",
        True,
        False,
    ),
    RouteSpec("GET", "/api/v1/memory-catalog", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/milestone-catalog", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/notifications", "required", "reminders:manage", False, False),
    RouteSpec("GET", "/api/v1/public/album-shares/{token}", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/public/celebration-shares/{token}", "public", "-", False, False),
    RouteSpec(
        "GET",
        "/api/v1/public/celebration-shares/{token}/milestones/{milestone_id}/media/{media_id}/content",
        "public",
        "-",
        False,
        False,
    ),
    RouteSpec(
        "GET",
        "/api/v1/public/celebration-shares/{token}/milestones/{milestone_id}/media/{media_id}/thumb",
        "public",
        "-",
        False,
        False,
    ),
    RouteSpec(
        "GET",
        "/api/v1/public/celebration-shares/{token}/avatar",
        "public",
        "-",
        False,
        False,
    ),
    RouteSpec("GET", "/api/v1/public/album-shares/{token}/avatar", "public", "-", False, False),
    RouteSpec(
        "GET",
        "/api/v1/public/album-shares/{token}/media/{media_id}/content",
        "public",
        "-",
        False,
        False,
    ),
    RouteSpec(
        "GET",
        "/api/v1/public/album-shares/{token}/media/{media_id}/thumb",
        "public",
        "-",
        False,
        False,
    ),
    RouteSpec("GET", "/api/v1/pump-sessions", "required", "care:read", False, False),
    RouteSpec("POST", "/api/v1/pump-sessions", "required", "care:write", True, False),
    RouteSpec("PATCH", "/api/v1/pump-sessions/{session_id}", "required", "care:write", True, False),
    RouteSpec(
        "DELETE", "/api/v1/pump-sessions/{session_id}", "required", "care:write", True, False
    ),
    RouteSpec("GET", "/api/v1/push/vapid-public-key", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/reminders", "required", "reminders:manage", False, False),
    RouteSpec("POST", "/api/v1/reminders", "required", "reminders:manage", True, False),
    RouteSpec("DELETE", "/api/v1/reminders/{rule_id}", "required", "reminders:manage", True, False),
    RouteSpec("PATCH", "/api/v1/reminders/{rule_id}", "required", "reminders:manage", True, False),
    RouteSpec("GET", "/api/v1/tokens", "required", "tokens:manage", False, False),
    RouteSpec("POST", "/api/v1/tokens", "required", "tokens:manage", True, False),
    RouteSpec("GET", "/api/v1/tokens/roles", "required", "tokens:manage", False, False),
    RouteSpec("POST", "/api/v1/tokens/{token_id}/revoke", "required", "tokens:manage", True, False),
    RouteSpec("GET", "/api/v1/tracks", "required", "music:read", False, False),
    RouteSpec("POST", "/api/v1/tracks/external", "required", "music:write", True, False),
    RouteSpec("POST", "/api/v1/tracks/upload", "required", "music:write", True, False),
    RouteSpec("DELETE", "/api/v1/tracks/{track_id}", "required", "music:write", True, False),
    RouteSpec("GET", "/api/v1/tracks/{track_id}/content", "required", "music:read", False, False),
    RouteSpec("GET", "/api/v1/site-info", "public", "-", False, False),
    RouteSpec("GET", "/api/v1/version", "public", "-", False, False),
)


def required_routes() -> tuple[RouteSpec, ...]:
    return tuple(r for r in ROUTE_MATRIX if r.authn == "required")


def public_routes() -> tuple[RouteSpec, ...]:
    return tuple(r for r in ROUTE_MATRIX if r.authn in {"public", "optional"})


def mutating_routes() -> tuple[RouteSpec, ...]:
    return tuple(r for r in ROUTE_MATRIX if r.mutates_db)


def baby_scoped_routes() -> tuple[RouteSpec, ...]:
    return tuple(r for r in ROUTE_MATRIX if r.baby_scoped)


def routes_requiring(perm: str) -> tuple[RouteSpec, ...]:
    return tuple(r for r in ROUTE_MATRIX if r.perm == perm)
