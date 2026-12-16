"""Lupa OAuth (PKCE + Dynamic Client Registration / CIMD) against api.lupa.co.il."""

from __future__ import annotations

import hashlib
import secrets
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode, urlparse

import httpx

from tummytime.config import get_settings

AUTHORIZE_URL = "https://api.lupa.co.il/oauth/authorize"
TOKEN_URL = "https://api.lupa.co.il/oauth/token"
REGISTER_URL = "https://api.lupa.co.il/oauth/register"
REVOKE_URL = "https://api.lupa.co.il/oauth/revoke"
# RFC 8707 resource indicator — required by Lupa AS (missing → invalid_target).
DEFAULT_RESOURCE = "https://mcp.lupa.co.il/mcp"
CLIENT_METADATA_PATH = "/api/lupa/oauth/client-metadata"
CALLBACK_PATH = "/api/lupa/oauth/callback"


def default_redirect_uri() -> str:
    settings = get_settings()
    if settings.lupa_oauth_redirect_uri:
        return settings.lupa_oauth_redirect_uri.rstrip("/")
    # Prefer PUBLIC_BASE_URL (deploy-aware), then first CORS origin.
    base = settings.public_origin
    if not base:
        origins = settings.cors_origin_list
        base = origins[0] if origins else "http://127.0.0.1:8088"
    return f"{base.rstrip('/')}{CALLBACK_PATH}"


def is_loopback_redirect(redirect_uri: str) -> bool:
    """True for localhost / 127.0.0.1 / ::1 — the only hosts Lupa DCR allows freely."""
    host = (urlparse(redirect_uri).hostname or "").lower()
    return host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".localhost")


def client_metadata_document_url(redirect_uri: str | None = None) -> str:
    """HTTPS Client ID Metadata Document URL (CIMD) derived from the redirect origin."""
    redirect = redirect_uri or default_redirect_uri()
    parsed = urlparse(redirect)
    if not parsed.scheme or not parsed.netloc:
        raise RuntimeError(f"Cannot derive CIMD URL from redirect_uri={redirect!r}")
    return f"{parsed.scheme}://{parsed.netloc}{CLIENT_METADATA_PATH}"


def client_metadata_document(redirect_uri: str | None = None) -> dict[str, Any]:
    """RFC Client ID Metadata Document for tummytime as a public OAuth client."""
    redirect = redirect_uri or default_redirect_uri()
    client_id = client_metadata_document_url(redirect)
    return {
        "client_id": client_id,
        "client_name": "tummytime",
        "redirect_uris": [redirect],
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
        "token_endpoint_auth_method": "none",
    }


def resolve_client_id(redirect_uri: str) -> str:
    """Pick client_id: env override → DCR → CIMD fallback for rejected public redirects.

    Lupa ``POST /oauth/register`` returns ``invalid_redirect_uri`` ("A redirect URI is
    not allowed.") for non-loopback HTTPS callbacks (prod). Loopback still uses DCR.
    Public HTTPS tries DCR first (succeeds once the URI is allowlisted); on that
    specific rejection, fall back to a Client ID Metadata Document URL (CIMD), which
    Lupa advertises via ``client_id_metadata_document_supported``.
    """
    settings = get_settings()
    if settings.lupa_oauth_client_id.strip():
        return settings.lupa_oauth_client_id.strip()
    if is_loopback_redirect(redirect_uri):
        return register_public_client(redirect_uri)
    try:
        return register_public_client(redirect_uri)
    except httpx.HTTPStatusError as exc:
        if _is_redirect_uri_not_allowed(exc):
            return client_metadata_document_url(redirect_uri)
        raise


def _is_redirect_uri_not_allowed(exc: httpx.HTTPStatusError) -> bool:
    if exc.response is None or exc.response.status_code != 400:
        return False
    body = (exc.response.text or "").lower()
    return "invalid_redirect_uri" in body or "redirect uri is not allowed" in body

def make_pkce() -> tuple[str, str]:
    """Return (code_verifier, code_challenge) for S256."""
    verifier = secrets.token_urlsafe(64)
    challenge = (
        base64url(hashlib.sha256(verifier.encode("ascii")).digest())
    )
    return verifier, challenge


def base64url(data: bytes) -> str:
    import base64

    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def make_state() -> str:
    return secrets.token_urlsafe(24)


@dataclass
class TokenBundle:
    access_token: str
    refresh_token: str | None
    expires_at: datetime | None
    token_type: str = "Bearer"
    raw: dict[str, Any] | None = None


def register_public_client(redirect_uri: str, *, client_name: str = "tummytime") -> str:
    """Dynamic Client Registration — returns ``client_id`` (public client)."""
    payload = {
        "client_name": client_name,
        "token_endpoint_auth_method": "none",
        "grant_types": ["authorization_code", "refresh_token"],
        "response_types": ["code"],
        "redirect_uris": [redirect_uri],
    }
    with httpx.Client(timeout=30.0) as client:
        res = client.post(REGISTER_URL, json=payload)
        if res.is_error:
            detail = (res.text or "").strip()[:500]
            raise httpx.HTTPStatusError(
                f"Lupa DCR failed ({res.status_code}): {detail or res.reason_phrase}",
                request=res.request,
                response=res,
            )
        data = res.json()
    client_id = data.get("client_id")
    if not isinstance(client_id, str) or not client_id:
        raise RuntimeError("Lupa DCR did not return client_id")
    return client_id


def mcp_resource() -> str:
    settings = get_settings()
    return (settings.lupa_mcp_url or DEFAULT_RESOURCE).rstrip("/")


def authorization_url(
    *,
    client_id: str,
    redirect_uri: str,
    state: str,
    code_challenge: str,
    resource: str | None = None,
) -> str:
    query = urlencode(
        {
            "response_type": "code",
            "client_id": client_id,
            "redirect_uri": redirect_uri,
            "state": state,
            "code_challenge": code_challenge,
            "code_challenge_method": "S256",
            "resource": resource or mcp_resource(),
        }
    )
    return f"{AUTHORIZE_URL}?{query}"


def exchange_code(
    *,
    client_id: str,
    redirect_uri: str,
    code: str,
    code_verifier: str,
    resource: str | None = None,
) -> TokenBundle:
    data = {
        "grant_type": "authorization_code",
        "code": code,
        "redirect_uri": redirect_uri,
        "client_id": client_id,
        "code_verifier": code_verifier,
        "resource": resource or mcp_resource(),
    }
    with httpx.Client(timeout=30.0) as client:
        res = client.post(TOKEN_URL, data=data)
        res.raise_for_status()
        body = res.json()
    return _parse_token_response(body)


def refresh_access_token(
    *,
    client_id: str,
    refresh_token: str,
    resource: str | None = None,
) -> TokenBundle:
    data = {
        "grant_type": "refresh_token",
        "refresh_token": refresh_token,
        "client_id": client_id,
        "resource": resource or mcp_resource(),
    }
    with httpx.Client(timeout=30.0) as client:
        res = client.post(TOKEN_URL, data=data)
        res.raise_for_status()
        body = res.json()
    return _parse_token_response(body)


def revoke_token(*, client_id: str, token: str) -> None:
    data = {"token": token, "client_id": client_id}
    with httpx.Client(timeout=30.0) as client:
        # Best-effort; Lupa may return 200 even if already revoked.
        client.post(REVOKE_URL, data=data)


def _parse_token_response(body: dict[str, Any]) -> TokenBundle:
    access = body.get("access_token")
    if not isinstance(access, str) or not access:
        raise RuntimeError("token response missing access_token")
    refresh = body.get("refresh_token")
    if refresh is not None and not isinstance(refresh, str):
        refresh = None
    expires_at = None
    expires_in = body.get("expires_in")
    if isinstance(expires_in, (int, float)):
        expires_at = datetime.now(UTC) + timedelta(seconds=int(expires_in))
    return TokenBundle(
        access_token=access,
        refresh_token=refresh,
        expires_at=expires_at,
        token_type=str(body.get("token_type") or "Bearer"),
        raw=body,
    )
