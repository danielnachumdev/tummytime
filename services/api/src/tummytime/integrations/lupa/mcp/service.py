"""Lupa MCP connect, token refresh, and album export orchestration."""

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy.orm import Session

from ....config import Settings, get_settings
from ....db.models import LupaOAuthConnection, LupaOAuthPending
from ....gateways.lupa_mcp import LupaMcpError, LupaMcpGateway
from ....gateways.lupa_oauth import LupaOAuthGateway
from ....gateways.milestones import MilestoneGateway
from .album_export import LupaAlbumExporter
from .oauth_client import LupaOAuthClient
from .token_bundle import TokenBundle
from .token_cipher import LupaTokenCipher

LUPA_LOCALHOST_ONLY = (
    "Lupa connect only works when this site is deployed on localhost, "
    "because of how Lupa MCP works."
)
LUPA_OAUTH_UNAVAILABLE = "Lupa OAuth is not available for this deployment"


def lupa_connector_block_reason(settings: Settings | None = None) -> str | None:
    """Why Lupa MCP actions are refused, or None when the connector may run."""
    current = settings or get_settings()
    if not current.public_host_is_localhost:
        return LUPA_LOCALHOST_ONLY
    if not current.lupa_oauth_is_available:
        return LUPA_OAUTH_UNAVAILABLE
    return None


class LupaMcpService:
    def __init__(self, db: Session) -> None:
        self._gateway = LupaOAuthGateway(db)
        self._oauth = LupaOAuthClient()
        self._cipher = LupaTokenCipher()
        self._exporter = LupaAlbumExporter(MilestoneGateway(db))

    def connection_status(self, user_id: int) -> dict[str, Any]:
        settings = get_settings()
        available = settings.lupa_oauth_is_available
        if not settings.public_host_is_localhost:
            availability = "localhost_only"
        elif available:
            availability = "available"
        else:
            availability = "tbd"
        row = self._gateway.connection_for_user(user_id)
        base = {
            "oauth_available": available,
            "availability": availability,
            "public_base_url": settings.public_origin,
        }
        if row is None:
            return {**base, "connected": False}
        return {**base, **self._connected_fields(row)}

    def begin_oauth(self, user_id: int) -> dict[str, str]:
        self._require_connector_available()
        redirect_uri = self._oauth.default_redirect_uri()
        client_id = self._oauth.resolve_client_id(redirect_uri)
        verifier, challenge = self._oauth.make_pkce()
        state = self._oauth.make_state()
        self._store_pending(user_id, state, verifier, client_id, redirect_uri)
        url = self._oauth.authorization_url(
            client_id=client_id,
            redirect_uri=redirect_uri,
            state=state,
            code_challenge=challenge,
        )
        return {"authorize_url": url, "redirect_uri": redirect_uri}

    def complete_oauth(self, *, state: str, code: str) -> int:
        self._require_connector_available()
        pending = self._require_pending(state)
        bundle = self._oauth.exchange_code(
            client_id=pending.client_id,
            redirect_uri=pending.redirect_uri,
            code=code,
            code_verifier=pending.code_verifier,
        )
        user_id = pending.user_id
        self._upsert_connection(user_id, pending.client_id, bundle)
        self._gateway.delete(pending)
        self._gateway.commit()
        return user_id

    def disconnect(self, user_id: int) -> None:
        self._require_connector_available()
        row = self._gateway.connection_for_user(user_id)
        if row is None:
            return
        self._revoke_stored(row)
        self._gateway.delete(row)
        self._gateway.commit()

    def mcp_client(self, user_id: int) -> LupaMcpGateway:
        self._require_connector_available()
        token, _ = self._access_token(user_id)
        return LupaMcpGateway(token, mcp_url=get_settings().lupa_mcp_url)

    def list_remote_tools(self, user_id: int) -> list[str]:
        names: list[str] = []
        for tool in self.mcp_client(user_id).list_tools():
            if isinstance(tool, dict) and isinstance(tool.get("name"), str):
                names.append(tool["name"])
        return names

    def export_album_online(
        self,
        user_id: int,
        *,
        baby_id: int,
        baby_name: str,
        format_hint: str = "classic",
    ) -> dict[str, Any]:
        client = self.mcp_client(user_id)
        return self._exporter.export(
            client, baby_id=baby_id, baby_name=baby_name, format_hint=format_hint
        )

    def _connected_fields(self, row: LupaOAuthConnection) -> dict[str, Any]:
        return {
            "connected": True,
            "connected_at": row.created_at.isoformat() if row.created_at else None,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
            "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        }

    @staticmethod
    def _require_connector_available() -> None:
        reason = lupa_connector_block_reason()
        if reason is None:
            return
        raise LupaMcpError(reason)

    def _store_pending(
        self,
        user_id: int,
        state: str,
        verifier: str,
        client_id: str,
        redirect_uri: str,
    ) -> None:
        self._gateway.delete_pendings_for_user(user_id)
        self._gateway.add(
            LupaOAuthPending(
                user_id=user_id,
                state=state,
                code_verifier=verifier,
                client_id=client_id,
                redirect_uri=redirect_uri,
                expires_at=datetime.now(UTC) + timedelta(minutes=15),
            )
        )
        self._gateway.commit()

    def _require_pending(self, state: str) -> LupaOAuthPending:
        pending = self._gateway.pending_for_state(state)
        if pending is None:
            raise ValueError("Unknown or expired OAuth state")
        expires = pending.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        if expires < datetime.now(UTC):
            self._gateway.delete(pending)
            self._gateway.commit()
            raise ValueError("OAuth state expired — start Connect again")
        return pending

    def _revoke_stored(self, row: LupaOAuthConnection) -> None:
        access = self._cipher.open(row.access_token_enc)
        refresh = self._cipher.open(row.refresh_token_enc) if row.refresh_token_enc else None
        try:
            if access:
                self._oauth.revoke_token(client_id=row.client_id, token=access)
            if refresh:
                self._oauth.revoke_token(client_id=row.client_id, token=refresh)
        except (OSError, httpx.HTTPError):
            pass

    def _upsert_connection(
        self, user_id: int, client_id: str, bundle: TokenBundle
    ) -> LupaOAuthConnection:
        row = self._gateway.connection_for_user(user_id)
        if row is None:
            row = LupaOAuthConnection(user_id=user_id, client_id=client_id)
        row.client_id = client_id
        row.access_token_enc = self._cipher.seal(bundle.access_token)
        if bundle.refresh_token:
            row.refresh_token_enc = self._cipher.seal(bundle.refresh_token)
        row.expires_at = bundle.expires_at
        row.updated_at = datetime.now(UTC)
        if row.id is None:
            self._gateway.add(row)
        self._gateway.commit()
        self._gateway.refresh(row)
        return row

    def _access_token(self, user_id: int) -> tuple[str, LupaOAuthConnection]:
        row = self._gateway.connection_for_user(user_id)
        if row is None:
            raise LupaMcpError("Lupa is not connected — connect in Settings first")
        access = self._cipher.open(row.access_token_enc)
        if not access:
            raise LupaMcpError("Stored Lupa token could not be decrypted")
        refreshed = self._refresh_if_needed(user_id, row, access)
        return refreshed

    def _refresh_if_needed(
        self, user_id: int, row: LupaOAuthConnection, access: str
    ) -> tuple[str, LupaOAuthConnection]:
        if row.expires_at is None or not self._expires_soon(row.expires_at):
            return access, row
        refresh = self._cipher.open(row.refresh_token_enc) if row.refresh_token_enc else None
        if not refresh:
            return access, row
        bundle = self._oauth.refresh_access_token(client_id=row.client_id, refresh_token=refresh)
        row = self._upsert_connection(user_id, row.client_id, bundle)
        return bundle.access_token, row

    @staticmethod
    def _expires_soon(expires_at: datetime) -> bool:
        expires = expires_at if expires_at.tzinfo else expires_at.replace(tzinfo=UTC)
        return expires <= datetime.now(UTC) + timedelta(seconds=60)
