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
        "item_key",
    ):
        out = out.replace("{" + name + "}", "1")
    out = out.replace("{token}", "probe-token")
    return out


ROUTE_MATRIX: tuple[RouteSpec, ...] = (
    RouteSpec('GET', '/api/admin/backup/export', 'required', 'app:admin', False, False),
    RouteSpec('POST', '/api/admin/backup/import', 'required', 'app:admin', True, False),
    RouteSpec('GET', '/api/admin/families', 'required', 'app:admin', False, False),
    RouteSpec('POST', '/api/admin/families', 'required', 'app:admin', True, False),
    RouteSpec('DELETE', '/api/admin/families/{family_id}', 'required', 'app:admin', True, False),
    RouteSpec('PATCH', '/api/admin/families/{family_id}', 'required', 'app:admin', True, False),
    RouteSpec('GET', '/api/admin/invites', 'required', 'app:admin', False, False),
    RouteSpec('POST', '/api/admin/invites', 'required', 'app:admin', True, False),
    RouteSpec('DELETE', '/api/admin/invites/{invite_id}', 'required', 'app:admin', True, False),
    RouteSpec('GET', '/api/admin/permissions', 'required', 'app:admin', False, False),
    RouteSpec('GET', '/api/admin/roles', 'required', 'app:admin', False, False),
    RouteSpec('POST', '/api/admin/roles', 'required', 'app:admin', True, False),
    RouteSpec('DELETE', '/api/admin/roles/{role_id}', 'required', 'app:admin', True, False),
    RouteSpec('PATCH', '/api/admin/roles/{role_id}', 'required', 'app:admin', True, False),
    RouteSpec('GET', '/api/admin/users', 'required', 'app:admin', False, False),
    RouteSpec('PATCH', '/api/admin/users/{user_id}/app-admin', 'required', 'app:admin', True, False),
    RouteSpec('POST', '/api/admin/users/{user_id}/disable', 'required', 'app:admin', True, False),
    RouteSpec('POST', '/api/admin/users/{user_id}/enable', 'required', 'app:admin', True, False),
    RouteSpec('DELETE', '/api/admin/users/{user_id}/membership', 'required', 'app:admin', True, False),
    RouteSpec('POST', '/api/admin/users/{user_id}/move', 'required', 'app:admin', True, False),
    RouteSpec('PATCH', '/api/admin/users/{user_id}/role', 'required', 'app:admin', True, False),
    RouteSpec('POST', '/api/auth/accept-invite', 'public', '-', True, False),
    RouteSpec('GET', '/api/auth/invites/{token}', 'public', '-', False, False),
    RouteSpec('POST', '/api/auth/login', 'public', '-', True, False),
    RouteSpec('POST', '/api/auth/logout', 'public', '-', False, False),
    RouteSpec('GET', '/api/auth/me', 'optional', '-', False, False),
    RouteSpec('POST', '/api/auth/register', 'public', '-', True, False),
    RouteSpec('GET', '/api/auth/registration-open', 'public', '-', False, False),
    RouteSpec('GET', '/api/babies', 'required', 'babies:read', False, False),
    RouteSpec('POST', '/api/babies', 'required', 'babies:write', True, False),
    RouteSpec('GET', '/api/babies/{baby_id}', 'required', 'babies:read', False, True),
    RouteSpec('PATCH', '/api/babies/{baby_id}', 'required', 'babies:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/album/export.epb', 'required', 'milestones:read', False, True),
    RouteSpec('GET', '/api/babies/{baby_id}/album/shares', 'required', 'milestones:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/album/shares', 'required', 'milestones:write', True, True),
    RouteSpec('POST', '/api/babies/{baby_id}/album/shares/{share_id}/revoke', 'required', 'milestones:write', True, True),
    RouteSpec('DELETE', '/api/babies/{baby_id}/avatar', 'required', 'babies:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/avatar', 'required', 'babies:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/avatar', 'required', 'babies:write', True, True),
    RouteSpec('PUT', '/api/babies/{baby_id}/avatar', 'required', 'babies:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/brief', 'required', 'care:read', False, True),
    RouteSpec('GET', '/api/babies/{baby_id}/events', 'required', 'care:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/events', 'required', 'care:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/events/export.csv', 'required', 'care:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/events/import', 'required', 'care:write', True, True),
    RouteSpec('DELETE', '/api/babies/{baby_id}/events/{event_id}', 'required', 'care:write', True, True),
    RouteSpec('PATCH', '/api/babies/{baby_id}/events/{event_id}', 'required', 'care:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/measurements', 'required', 'growth:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/measurements', 'required', 'growth:write', True, True),
    RouteSpec('DELETE', '/api/babies/{baby_id}/measurements/{measurement_id}', 'required', 'growth:write', True, True),
    RouteSpec('PATCH', '/api/babies/{baby_id}/measurements/{measurement_id}', 'required', 'growth:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/milestones', 'required', 'milestones:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/milestones', 'required', 'milestones:write', True, True),
    RouteSpec('DELETE', '/api/babies/{baby_id}/milestones/{milestone_id}', 'required', 'milestones:write', True, True),
    RouteSpec('PATCH', '/api/babies/{baby_id}/milestones/{milestone_id}', 'required', 'milestones:write', True, True),
    RouteSpec('POST', '/api/babies/{baby_id}/milestones/{milestone_id}/media', 'required', 'milestones:write', True, True),
    RouteSpec('PUT', '/api/babies/{baby_id}/milestones/{milestone_id}/media/reorder', 'required', 'milestones:write', True, True),
    RouteSpec('DELETE', '/api/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}', 'required', 'milestones:write', True, True),
    RouteSpec('PATCH', '/api/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}', 'required', 'milestones:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/content', 'required', 'milestones:read', False, True),
    RouteSpec('GET', '/api/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/thumb', 'required', 'milestones:read', False, True),
    RouteSpec('GET', '/api/babies/{baby_id}/routine/today', 'required', 'milestones:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/routine/today/{item_key}/check', 'required', 'milestones:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/stats', 'required', 'care:read', False, True),
    RouteSpec('GET', '/api/babies/{baby_id}/tips', 'required', 'milestones:read', False, True),
    RouteSpec('GET', '/api/babies/{baby_id}/tips/today', 'required', 'milestones:read', False, True),
    RouteSpec('GET', '/api/babies/{baby_id}/tummytime-timer', 'required', 'care:read', False, True),
    RouteSpec('POST', '/api/babies/{baby_id}/tummytime-timer/start', 'required', 'care:write', True, True),
    RouteSpec('POST', '/api/babies/{baby_id}/tummytime-timer/stop', 'required', 'care:write', True, True),
    RouteSpec('GET', '/api/babies/{baby_id}/wrapped', 'required', 'care:read', False, True),
    RouteSpec('GET', '/api/health', 'public', '-', False, False),
    RouteSpec('POST', '/api/lupa/babies/{baby_id}/album/export', 'required', 'milestones:read', True, True),
    RouteSpec('GET', '/api/lupa/babies/{baby_id}/album/photo-summary', 'required', 'milestones:read', False, True),
    RouteSpec('GET', '/api/lupa/oauth/callback', 'public', '-', False, False),
    RouteSpec('GET', '/api/lupa/oauth/client-metadata', 'public', '-', False, False),
    RouteSpec('POST', '/api/lupa/oauth/disconnect', 'required', 'authenticated', True, False),
    RouteSpec('POST', '/api/lupa/oauth/start', 'required', 'authenticated', True, False),
    RouteSpec('GET', '/api/lupa/status', 'required', 'authenticated', False, False),
    RouteSpec('GET', '/api/lupa/tools', 'required', 'authenticated', False, False),
    RouteSpec('GET', '/api/me/nudges', 'required', 'authenticated', False, False),
    RouteSpec('PATCH', '/api/me/preferences', 'required', 'authenticated', True, False),
    RouteSpec('GET', '/api/me/push/subscriptions', 'required', 'push:manage', False, False),
    RouteSpec('POST', '/api/me/push/subscriptions', 'required', 'push:manage', True, False),
    RouteSpec('DELETE', '/api/me/push/subscriptions/{subscription_id}', 'required', 'push:manage', True, False),
    RouteSpec('GET', '/api/memory-catalog', 'public', '-', False, False),
    RouteSpec('GET', '/api/milestone-catalog', 'public', '-', False, False),
    RouteSpec('GET', '/api/notifications', 'required', 'reminders:manage', False, False),
    RouteSpec('GET', '/api/public/album-shares/{token}', 'public', '-', False, False),
    RouteSpec('GET', '/api/public/album-shares/{token}/avatar', 'public', '-', False, False),
    RouteSpec('GET', '/api/public/album-shares/{token}/media/{media_id}/content', 'public', '-', False, False),
    RouteSpec('GET', '/api/public/album-shares/{token}/media/{media_id}/thumb', 'public', '-', False, False),
    RouteSpec('GET', '/api/push/vapid-public-key', 'public', '-', False, False),
    RouteSpec('GET', '/api/reminders', 'required', 'reminders:manage', False, False),
    RouteSpec('POST', '/api/reminders', 'required', 'reminders:manage', True, False),
    RouteSpec('DELETE', '/api/reminders/{rule_id}', 'required', 'reminders:manage', True, False),
    RouteSpec('PATCH', '/api/reminders/{rule_id}', 'required', 'reminders:manage', True, False),
    RouteSpec('GET', '/api/tokens', 'required', 'tokens:manage', False, False),
    RouteSpec('POST', '/api/tokens', 'required', 'tokens:manage', True, False),
    RouteSpec('GET', '/api/tokens/roles', 'required', 'tokens:manage', False, False),
    RouteSpec('POST', '/api/tokens/{token_id}/revoke', 'required', 'tokens:manage', True, False),
    RouteSpec('GET', '/api/tracks', 'required', 'music:read', False, False),
    RouteSpec('POST', '/api/tracks/external', 'required', 'music:write', True, False),
    RouteSpec('POST', '/api/tracks/upload', 'required', 'music:write', True, False),
    RouteSpec('DELETE', '/api/tracks/{track_id}', 'required', 'music:write', True, False),
    RouteSpec('GET', '/api/tracks/{track_id}/content', 'required', 'music:read', False, False),
    RouteSpec('GET', '/api/version', 'public', '-', False, False),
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
