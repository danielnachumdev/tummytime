"""High-level Lupa MCP connect + album export helpers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

import httpx
from sqlalchemy.orm import Session

from tummytime.lupa_mcp import crypto, oauth
from tummytime.lupa_mcp.client import LupaMcpClient, LupaMcpError
from tummytime.models import LupaOAuthConnection, LupaOAuthPending


class LupaMcpService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def connection_status(self, user_id: int) -> dict[str, Any]:
        row = (
            self.db.query(LupaOAuthConnection)
            .filter(LupaOAuthConnection.user_id == user_id)
            .one_or_none()
        )
        if row is None:
            return {"connected": False}
        return {
            "connected": True,
            "connected_at": row.created_at.isoformat() if row.created_at else None,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
            "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        }

    def begin_oauth(self, user_id: int) -> dict[str, str]:
        redirect_uri = oauth.default_redirect_uri()
        client_id = oauth.register_public_client(redirect_uri)
        verifier, challenge = oauth.make_pkce()
        state = oauth.make_state()
        # Drop stale pendings for this user.
        self.db.query(LupaOAuthPending).filter(LupaOAuthPending.user_id == user_id).delete()
        pending = LupaOAuthPending(
            user_id=user_id,
            state=state,
            code_verifier=verifier,
            client_id=client_id,
            redirect_uri=redirect_uri,
            expires_at=datetime.now(UTC) + timedelta(minutes=15),
        )
        self.db.add(pending)
        self.db.commit()
        url = oauth.authorization_url(
            client_id=client_id,
            redirect_uri=redirect_uri,
            state=state,
            code_challenge=challenge,
        )
        return {"authorize_url": url, "redirect_uri": redirect_uri}

    def complete_oauth(self, *, state: str, code: str) -> int:
        pending = (
            self.db.query(LupaOAuthPending)
            .filter(LupaOAuthPending.state == state)
            .one_or_none()
        )
        if pending is None:
            raise ValueError("Unknown or expired OAuth state")
        exp = pending.expires_at
        if exp.tzinfo is None:
            exp = exp.replace(tzinfo=UTC)
        if exp < datetime.now(UTC):
            self.db.delete(pending)
            self.db.commit()
            raise ValueError("OAuth state expired — start Connect again")
        bundle = oauth.exchange_code(
            client_id=pending.client_id,
            redirect_uri=pending.redirect_uri,
            code=code,
            code_verifier=pending.code_verifier,
        )
        user_id = pending.user_id
        self._upsert_connection(user_id, pending.client_id, bundle)
        self.db.delete(pending)
        self.db.commit()
        return user_id

    def disconnect(self, user_id: int) -> None:
        row = (
            self.db.query(LupaOAuthConnection)
            .filter(LupaOAuthConnection.user_id == user_id)
            .one_or_none()
        )
        if row is None:
            return
        access = crypto.open_sealed(row.access_token_enc)
        refresh = (
            crypto.open_sealed(row.refresh_token_enc) if row.refresh_token_enc else None
        )
        try:
            if access:
                oauth.revoke_token(client_id=row.client_id, token=access)
            if refresh:
                oauth.revoke_token(client_id=row.client_id, token=refresh)
        except (OSError, httpx.HTTPError):
            # Best-effort revoke; local disconnect still proceeds.
            pass
        self.db.delete(row)
        self.db.commit()

    def _upsert_connection(
        self, user_id: int, client_id: str, bundle: oauth.TokenBundle
    ) -> LupaOAuthConnection:
        row = (
            self.db.query(LupaOAuthConnection)
            .filter(LupaOAuthConnection.user_id == user_id)
            .one_or_none()
        )
        if row is None:
            row = LupaOAuthConnection(user_id=user_id, client_id=client_id)
            self.db.add(row)
        row.client_id = client_id
        row.access_token_enc = crypto.seal(bundle.access_token)
        if bundle.refresh_token:
            row.refresh_token_enc = crypto.seal(bundle.refresh_token)
        row.expires_at = bundle.expires_at
        row.updated_at = datetime.now(UTC)
        self.db.commit()
        self.db.refresh(row)
        return row

    def _access_token(self, user_id: int) -> tuple[str, LupaOAuthConnection]:
        row = (
            self.db.query(LupaOAuthConnection)
            .filter(LupaOAuthConnection.user_id == user_id)
            .one_or_none()
        )
        if row is None:
            raise LupaMcpError("Lupa is not connected — connect in Settings first")
        access = crypto.open_sealed(row.access_token_enc)
        if not access:
            raise LupaMcpError("Stored Lupa token could not be decrypted")
        # Refresh if expired (with 60s skew) when we have a refresh token.
        if row.expires_at is not None:
            exp = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
            if exp <= datetime.now(UTC) + timedelta(seconds=60):
                refresh = (
                    crypto.open_sealed(row.refresh_token_enc)
                    if row.refresh_token_enc
                    else None
                )
                if refresh:
                    bundle = oauth.refresh_access_token(
                        client_id=row.client_id, refresh_token=refresh
                    )
                    row = self._upsert_connection(user_id, row.client_id, bundle)
                    access = bundle.access_token
        return access, row

    def mcp_client(self, user_id: int) -> LupaMcpClient:
        token, _ = self._access_token(user_id)
        return LupaMcpClient(token)

    def list_remote_tools(self, user_id: int) -> list[str]:
        client = self.mcp_client(user_id)
        tools = client.list_tools()
        names: list[str] = []
        for tool in tools:
            if isinstance(tool, dict) and isinstance(tool.get("name"), str):
                names.append(tool["name"])
        return names

    def start_album_export(self, user_id: int, *, baby_name: str) -> dict[str, Any]:
        """Create a Lupa app album and return the upload link for milestone photos.

        Upload HTTP for tickets is not publicly documented — tummytime returns the
        official upload link so the parent finishes photos in Lupa, then can call
        ``finish_album_export`` after confirming.
        """
        client = self.mcp_client(user_id)
        result = client.call_tool("start_album", {})
        parsed = _unwrap_tool_result(result)
        # Live start_album returns {"album": "<id>", "upload_url": "...", ...}.
        album_id = _dig_str(parsed, ("album_id", "album", "id", "albumId"))
        upload_url = _dig_str(
            parsed,
            ("upload_url", "upload_link", "url", "link", "photo_upload_url"),
        )
        return {
            "ok": True,
            "baby_name": baby_name[:28] or "Album",
            "album_id": album_id,
            "upload_url": upload_url,
            "mcp": parsed,
            "hint": (
                "Open the upload link while signed into Lupa, add milestone photos, "
                "then confirm Finish in tummytime. Ordering stays in the Lupa app."
            ),
        }

    def finish_album_export(
        self,
        user_id: int,
        *,
        album_id: str,
        name: str,
        confirmed: bool,
        format_hint: str = "classic",
    ) -> dict[str, Any]:
        if not confirmed:
            raise ValueError("Finish requires explicit confirmation")
        name = name.strip()[:28]
        if len(name) < 2:
            raise ValueError("Album name must be 2–28 characters")
        client = self.mcp_client(user_id)
        # Best-effort wait; ignore failures if photos already present.
        try:
            client.call_tool("wait_for_upload", {"album_id": album_id})
        except LupaMcpError:
            pass
        formats = _unwrap_tool_result(
            client.call_tool("list_formats", {"album_id": album_id})
        )
        themes = None
        try:
            themes = _unwrap_tool_result(
                client.call_tool("list_themes", {"album_id": album_id})
            )
        except LupaMcpError:
            themes = None
        finish_args: dict[str, Any] = {
            "album_id": album_id,
            "name": name,
        }
        # Soft-map Classic Plus / RTL when list payloads expose obvious strings.
        picked = _pick_format(formats, format_hint=format_hint)
        if picked:
            finish_args.update(picked)
        theme = _pick_theme(themes)
        if theme:
            finish_args.update(theme)
        finished = _unwrap_tool_result(client.call_tool("finish_album", finish_args))
        status = None
        try:
            status = _unwrap_tool_result(
                client.call_tool("get_album_status", {"album_id": album_id})
            )
        except LupaMcpError:
            status = None
        return {
            "ok": True,
            "finish": finished,
            "status": status,
            "finish_args_used": {k: v for k, v in finish_args.items() if k != "album_id"},
        }


def _unwrap_tool_result(result: Any) -> Any:
    """Normalize MCP tools/call result (often ``{content:[{type,text|json}]}``)."""
    if not isinstance(result, dict):
        return result
    content = result.get("content")
    if isinstance(content, list) and content:
        texts: list[str] = []
        for part in content:
            if not isinstance(part, dict):
                continue
            if part.get("type") == "text" and isinstance(part.get("text"), str):
                texts.append(part["text"])
            elif "json" in part:
                return part["json"]
        if len(texts) == 1:
            text = texts[0]
            try:
                import json

                return json.loads(text)
            except (json.JSONDecodeError, TypeError):
                return {"text": text}
        if texts:
            return {"text": "\n".join(texts)}
    structured = result.get("structuredContent")
    if structured is not None:
        return structured
    return result


def _pick_format(formats: Any, *, format_hint: str) -> dict[str, Any]:
    """Heuristic: prefer Classic Plus / קלאסי when present in list_formats payload."""
    items = _as_list(formats)
    hint = format_hint.lower()
    classic_keys = ("classic", "קלאסי", "plus", "22.5", "29")
    for item in items:
        blob = str(item).lower()
        if hint == "classic" and any(k in blob for k in classic_keys):
            return _format_fields(item)
    if items:
        return _format_fields(items[0])
    return {}


def _pick_theme(themes: Any) -> dict[str, Any]:
    items = _as_list(themes)
    if not items:
        return {}
    item = items[0]
    if isinstance(item, dict):
        for key in ("theme", "theme_id", "id", "name"):
            if key in item:
                return {"theme": item[key]}
    return {}


def _format_fields(item: Any) -> dict[str, Any]:
    if not isinstance(item, dict):
        return {"format": item}
    out: dict[str, Any] = {}
    for src, dest in (
        ("format", "format"),
        ("format_id", "format"),
        ("id", "format"),
        ("density", "density"),
        ("direction", "direction"),
        ("reading_direction", "direction"),
        ("cover", "cover"),
    ):
        if src in item and dest not in out:
            out[dest] = item[src]
    return out


def _as_list(payload: Any) -> list[Any]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for key in ("formats", "themes", "items", "options", "data"):
            val = payload.get(key)
            if isinstance(val, list):
                return val
    return []


def _dig_str(payload: Any, keys: tuple[str, ...]) -> str | None:
    """Best-effort extract a string field from nested MCP tool payloads."""
    if isinstance(payload, dict):
        for key in keys:
            val = payload.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
        for nested_key in ("album", "data", "result"):
            nested = payload.get(nested_key)
            found = _dig_str(nested, keys)
            if found:
                return found
    if isinstance(payload, list):
        for item in payload:
            found = _dig_str(item, keys)
            if found:
                return found
    return None
