"""Lupa OAuth (PKCE + Dynamic Client Registration / CIMD) business rules."""

import base64
import hashlib
import secrets
from datetime import UTC, datetime, timedelta
from typing import Any
from urllib.parse import urlencode, urlparse

import httpx

from ....config import get_settings
from ....gateways.lupa_auth import (
    AUTHORIZE_URL,
    REGISTER_URL,
    REVOKE_URL,
    TOKEN_URL,
    LupaAuthGateway,
)
from .token_bundle import TokenBundle

DEFAULT_RESOURCE = "https://mcp.lupa.co.il/mcp"
CLIENT_METADATA_PATH = "/api/v1/lupa/oauth/client-metadata"
CALLBACK_PATH = "/api/v1/lupa/oauth/callback"


class LupaOAuthClient:
    """Compose Lupa OAuth HTTP with tummytime redirect, PKCE, and CIMD rules."""

    def __init__(self, gateway: LupaAuthGateway | None = None) -> None:
        self._gateway = gateway or LupaAuthGateway()

    def default_redirect_uri(self) -> str:
        settings = get_settings()
        if settings.lupa_oauth_redirect_uri:
            return settings.lupa_oauth_redirect_uri.rstrip("/")
        base = settings.public_origin or self._fallback_origin(settings)
        return f"{base.rstrip('/')}{CALLBACK_PATH}"

    def client_metadata_document(self, redirect_uri: str | None = None) -> dict[str, Any]:
        """RFC Client ID Metadata Document for tummytime as a public OAuth client."""
        redirect = redirect_uri or self.default_redirect_uri()
        return {
            "client_id": self.client_metadata_document_url(redirect),
            "client_name": "tummytime",
            "redirect_uris": [redirect],
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "token_endpoint_auth_method": "none",
        }

    def client_metadata_document_url(self, redirect_uri: str | None = None) -> str:
        redirect = redirect_uri or self.default_redirect_uri()
        parsed = urlparse(redirect)
        if not parsed.scheme or not parsed.netloc:
            raise RuntimeError(f"Cannot derive CIMD URL from redirect_uri={redirect!r}")
        return f"{parsed.scheme}://{parsed.netloc}{CLIENT_METADATA_PATH}"

    def resolve_client_id(self, redirect_uri: str) -> str:
        """Pick client_id: env override → DCR → CIMD fallback for rejected public redirects."""
        settings = get_settings()
        if settings.lupa_oauth_client_id.strip():
            return settings.lupa_oauth_client_id.strip()
        if self.is_loopback_redirect(redirect_uri):
            return self.register_public_client(redirect_uri)
        return self._register_or_cimd(redirect_uri)

    def register_public_client(self, redirect_uri: str, *, client_name: str = "tummytime") -> str:
        """Dynamic Client Registration — returns ``client_id`` (public client)."""
        response = self._gateway.post(
            REGISTER_URL, json=self._register_payload(redirect_uri, client_name)
        )
        self._raise_for_register(response)
        client_id = response.json().get("client_id")
        if not isinstance(client_id, str) or not client_id:
            raise RuntimeError("Lupa DCR did not return client_id")
        return client_id

    def authorization_url(
        self,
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
                "resource": resource or self.mcp_resource(),
            }
        )
        return f"{AUTHORIZE_URL}?{query}"

    def exchange_code(
        self,
        *,
        client_id: str,
        redirect_uri: str,
        code: str,
        code_verifier: str,
        resource: str | None = None,
    ) -> TokenBundle:
        return self._token(
            {
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri,
                "client_id": client_id,
                "code_verifier": code_verifier,
                "resource": resource or self.mcp_resource(),
            }
        )

    def refresh_access_token(
        self,
        *,
        client_id: str,
        refresh_token: str,
        resource: str | None = None,
    ) -> TokenBundle:
        return self._token(
            {
                "grant_type": "refresh_token",
                "refresh_token": refresh_token,
                "client_id": client_id,
                "resource": resource or self.mcp_resource(),
            }
        )

    def revoke_token(self, *, client_id: str, token: str) -> None:
        self._gateway.post(REVOKE_URL, data={"token": token, "client_id": client_id})

    def make_pkce(self) -> tuple[str, str]:
        verifier = secrets.token_urlsafe(64)
        challenge = self.base64url(hashlib.sha256(verifier.encode("ascii")).digest())
        return verifier, challenge

    def make_state(self) -> str:
        return secrets.token_urlsafe(24)

    @staticmethod
    def base64url(data: bytes) -> str:
        return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")

    @staticmethod
    def is_loopback_redirect(redirect_uri: str) -> bool:
        host = (urlparse(redirect_uri).hostname or "").lower()
        return host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".localhost")

    def mcp_resource(self) -> str:
        settings = get_settings()
        return (settings.lupa_mcp_url or DEFAULT_RESOURCE).rstrip("/")

    def _register_or_cimd(self, redirect_uri: str) -> str:
        try:
            return self.register_public_client(redirect_uri)
        except httpx.HTTPStatusError as exc:
            if self._is_redirect_uri_not_allowed(exc):
                return self.client_metadata_document_url(redirect_uri)
            raise

    def _token(self, data: dict[str, str]) -> TokenBundle:
        response = self._gateway.post(TOKEN_URL, data=data)
        response.raise_for_status()
        return self._parse_token_response(response.json())

    @staticmethod
    def _fallback_origin(settings: Any) -> str:
        origins = settings.cors_origin_list
        return origins[0] if origins else "http://127.0.0.1:8088"

    @staticmethod
    def _register_payload(redirect_uri: str, client_name: str) -> dict[str, Any]:
        return {
            "client_name": client_name,
            "token_endpoint_auth_method": "none",
            "grant_types": ["authorization_code", "refresh_token"],
            "response_types": ["code"],
            "redirect_uris": [redirect_uri],
        }

    @staticmethod
    def _raise_for_register(response: httpx.Response) -> None:
        if not response.is_error:
            return
        detail = (response.text or "").strip()[:500]
        raise httpx.HTTPStatusError(
            f"Lupa DCR failed ({response.status_code}): {detail or response.reason_phrase}",
            request=response.request,
            response=response,
        )

    @staticmethod
    def _is_redirect_uri_not_allowed(exc: httpx.HTTPStatusError) -> bool:
        if exc.response is None or exc.response.status_code != 400:
            return False
        body = (exc.response.text or "").lower()
        return "invalid_redirect_uri" in body or "redirect uri is not allowed" in body

    @staticmethod
    def _parse_token_response(body: dict[str, Any]) -> TokenBundle:
        access = body.get("access_token")
        if not isinstance(access, str) or not access:
            raise RuntimeError("token response missing access_token")
        refresh = body.get("refresh_token")
        if refresh is not None and not isinstance(refresh, str):
            refresh = None
        return TokenBundle(
            access_token=access,
            refresh_token=refresh,
            expires_at=LupaOAuthClient._expires_at(body.get("expires_in")),
            token_type=str(body.get("token_type") or "Bearer"),
            raw=body,
        )

    @staticmethod
    def _expires_at(expires_in: Any) -> datetime | None:
        if isinstance(expires_in, (int, float)):
            return datetime.now(UTC) + timedelta(seconds=int(expires_in))
        return None
