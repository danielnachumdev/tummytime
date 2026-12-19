"""High-level Lupa MCP connect + album export helpers."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx
from sqlalchemy.orm import Session, joinedload

from ...config import get_settings
from ...db.models import LupaOAuthConnection, LupaOAuthPending, Milestone
from .client import LupaMcpClient, LupaMcpError
from .crypto import open_sealed, seal
from .oauth import (
    TokenBundle,
    authorization_url,
    default_redirect_uri,
    exchange_code,
    make_pkce,
    make_state,
    refresh_access_token,
    resolve_client_id,
    revoke_token,
)
from .upload import LocalImage, upload_images

# Lupa online/MCP books need enough photos; padding/variants are not used.
DEFAULT_PHOTOS_MIN = 24


class LupaMcpService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def connection_status(self, user_id: int) -> dict[str, Any]:
        settings = get_settings()
        available = settings.lupa_oauth_is_available
        row = (
            self.db.query(LupaOAuthConnection)
            .filter(LupaOAuthConnection.user_id == user_id)
            .one_or_none()
        )
        base = {
            "oauth_available": available,
            "availability": "available" if available else "tbd",
            "public_base_url": settings.public_origin,
        }
        if row is None:
            return {**base, "connected": False}
        return {
            **base,
            "connected": True,
            "connected_at": row.created_at.isoformat() if row.created_at else None,
            "updated_at": row.updated_at.isoformat() if row.updated_at else None,
            "expires_at": row.expires_at.isoformat() if row.expires_at else None,
        }

    def begin_oauth(self, user_id: int) -> dict[str, str]:
        if not get_settings().lupa_oauth_is_available:
            raise RuntimeError(
                "Lupa OAuth is TBD for this deployment host "
                "(PUBLIC_BASE_URL is not loopback; set LUPA_OAUTH_ENABLED=true after allowlist)"
            )
        redirect_uri = default_redirect_uri()
        client_id = resolve_client_id(redirect_uri)
        verifier, challenge = make_pkce()
        state = make_state()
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
        url = authorization_url(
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
        bundle = exchange_code(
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
        access = open_sealed(row.access_token_enc)
        refresh = (
            open_sealed(row.refresh_token_enc) if row.refresh_token_enc else None
        )
        try:
            if access:
                revoke_token(client_id=row.client_id, token=access)
            if refresh:
                revoke_token(client_id=row.client_id, token=refresh)
        except (OSError, httpx.HTTPError):
            # Best-effort revoke; local disconnect still proceeds.
            pass
        self.db.delete(row)
        self.db.commit()

    def _upsert_connection(
        self, user_id: int, client_id: str, bundle: TokenBundle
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
        row.access_token_enc = seal(bundle.access_token)
        if bundle.refresh_token:
            row.refresh_token_enc = seal(bundle.refresh_token)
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
        access = open_sealed(row.access_token_enc)
        if not access:
            raise LupaMcpError("Stored Lupa token could not be decrypted")
        # Refresh if expired (with 60s skew) when we have a refresh token.
        if row.expires_at is not None:
            exp = row.expires_at if row.expires_at.tzinfo else row.expires_at.replace(tzinfo=UTC)
            if exp <= datetime.now(UTC) + timedelta(seconds=60):
                refresh = (
                    open_sealed(row.refresh_token_enc)
                    if row.refresh_token_enc
                    else None
                )
                if refresh:
                    bundle = refresh_access_token(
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

    def export_album_online(
        self,
        user_id: int,
        *,
        baby_id: int,
        baby_name: str,
        format_hint: str = "classic",
    ) -> dict[str, Any]:
        """Create a Lupa online album, upload milestone photos via ticket API, finish.

        Uses the upload HTTP documented in ``start_album``'s ``upload_api`` payload
        (``POST …/upload/{album}/files`` + ``X-Upload-Ticket``). Ordering stays in Lupa.
        """
        # Fail fast on missing OAuth before touching media / remote MCP.
        client = self.mcp_client(user_id)

        images = self._milestone_images(baby_id)
        if not images:
            raise LupaMcpError("No milestone photos to upload — add images first")

        # Fail before creating a remote album when under the known minimum.
        if len(images) < DEFAULT_PHOTOS_MIN:
            raise LupaMcpError(
                f"This export path requires at least {DEFAULT_PHOTOS_MIN} images"
            )

        name = (baby_name or "Album").strip()[:28] or "Album"
        if len(name) < 2:
            name = "Album"

        started = _unwrap_tool_result(client.call_tool("start_album", {}))
        album = _dig_str(started, ("album", "album_id", "id"))
        ticket = _dig_str(started, ("upload_ticket", "ticket"))
        if not album or not ticket:
            raise LupaMcpError("Lupa start_album did not return album/upload_ticket")

        book_rules = started.get("book_rules") if isinstance(started, dict) else None
        photos_min = DEFAULT_PHOTOS_MIN
        if isinstance(book_rules, dict) and isinstance(book_rules.get("photos_min"), int):
            photos_min = book_rules["photos_min"]
        if len(images) < photos_min:
            raise LupaMcpError(f"This export path requires at least {photos_min} images")

        def refresh_ticket() -> str:
            refreshed = _unwrap_tool_result(
                client.call_tool("get_upload_link", {"album": album})
            )
            new_ticket = _dig_str(refreshed, ("upload_ticket", "ticket"))
            if not new_ticket:
                raise LupaMcpError("get_upload_link did not return a ticket")
            return new_ticket

        _, stats = upload_images(
            album=album,
            upload_ticket=ticket,
            images=images,
            folder_name=name,
            refresh_ticket=refresh_ticket,
        )
        if stats.uploaded < 1:
            raise LupaMcpError(
                "Could not upload any photos to Lupa"
                + (f": {stats.errors[0]}" if stats.errors else "")
            )

        try:
            client.call_tool("wait_for_upload", {"album": album})
        except LupaMcpError:
            pass

        finish_result = self._finish_album(
            client,
            album=album,
            name=name,
            format_hint=format_hint,
            photo_count=stats.uploaded,
            started=started if isinstance(started, dict) else {},
        )
        open_url = self._album_open_url(client, album=album)
        if not open_url and isinstance(started, dict):
            open_url = _dig_str(started, ("upload_url", "link", "url"))
        album_status = finish_result.get("album_status") or finish_result.get("status")
        closed = _album_is_closed(album_status, finish_result.get("album"))
        return {
            "ok": True,
            "album_id": album,
            "baby_name": name,
            "uploaded": stats.uploaded,
            "unique_photos": len(images),
            "skipped": stats.skipped,
            "upload_errors": stats.errors or [],
            "open_url": open_url,
            "album_status": album_status,
            "closed": closed,
            "finish": finish_result.get("finish"),
            "status": finish_result.get("status"),
            "finish_args_used": finish_result.get("finish_args_used"),
            "hint": (
                "Online album is ready — open it in Lupa to review and order."
                if closed
                else (
                    "Photos were uploaded. Open the album in Lupa to finish layout "
                    "and order (finish may still be processing)."
                )
            ),
        }

    def _milestone_images(self, baby_id: int) -> list[LocalImage]:
        root = Path(get_settings().media_local_root)
        rows = (
            self.db.query(Milestone)
            .options(joinedload(Milestone.media))
            .filter(Milestone.baby_id == baby_id, Milestone.achieved_at.is_not(None))
            .order_by(Milestone.achieved_at.asc(), Milestone.id.asc())
            .all()
        )
        images: list[LocalImage] = []
        for milestone in rows:
            media_rows = sorted(milestone.media, key=lambda m: (m.sort_index, m.id))
            for media in media_rows:
                if not media.include_in_album:
                    continue
                if not media.content_type.startswith("image/"):
                    continue
                path = root / media.storage_key
                if not path.is_file():
                    continue
                filename = media.original_filename or f"milestone-{media.id}.jpg"
                images.append(
                    LocalImage(
                        path=path,
                        content_type=media.content_type,
                        filename=filename,
                    )
                )
        return images

    def _album_open_url(self, client: LupaMcpClient, *, album: str) -> str | None:
        try:
            data = _unwrap_tool_result(client.call_tool("get_album", {"album": album}))
        except LupaMcpError:
            return None
        return _dig_str(data, ("link", "url", "upload_url", "open_url"))

    def _finish_album(
        self,
        client: LupaMcpClient,
        *,
        album: str,
        name: str,
        format_hint: str,
        photo_count: int,
        started: dict[str, Any],
    ) -> dict[str, Any]:
        formats = _unwrap_tool_result(client.call_tool("list_formats", {"album": album}))
        picked = _pick_format(
            formats, format_hint=format_hint, photo_count=photo_count
        )
        # Default RTL for Hebrew-leaning Classic Plus when direction missing.
        if "direction" not in picked:
            picked["direction"] = "RTL"
        themes = None
        if picked.get("cover_id") and picked.get("direction"):
            theme_args: dict[str, Any] = {
                "album": album,
                "cover_id": picked["cover_id"],
                "direction": picked["direction"],
            }
            if picked.get("density") is not None:
                theme_args["density"] = picked["density"]
            try:
                themes = _unwrap_tool_result(client.call_tool("list_themes", theme_args))
            except LupaMcpError:
                themes = None
        finish_args: dict[str, Any] = {"album": album, "name": name}
        for key in ("cover_id", "direction", "density"):
            if key in picked and picked[key] is not None:
                finish_args[key] = picked[key]
        theme = _pick_theme(themes)
        if theme:
            finish_args.update(theme)
        fixed = {}
        rules = started.get("book_rules")
        if isinstance(rules, dict) and isinstance(rules.get("fixed"), dict):
            fixed = rules["fixed"]
        for key in ("cover_id", "direction", "density", "theme"):
            if key in fixed and fixed[key] is not None and key not in finish_args:
                finish_args[key] = fixed[key]

        finished = _unwrap_tool_result(client.call_tool("finish_album", finish_args))
        status = None
        album_row = None
        try:
            status = _unwrap_tool_result(
                client.call_tool("get_album_status", {"album": album})
            )
        except LupaMcpError:
            status = None
        try:
            album_row = _unwrap_tool_result(
                client.call_tool("get_album", {"album": album})
            )
        except LupaMcpError:
            album_row = None
        return {
            "finish": finished,
            "status": status,
            "album": album_row,
            "album_status": (
                album_row.get("status") if isinstance(album_row, dict) else None
            ),
            "finish_args_used": {
                k: v for k, v in finish_args.items() if k != "album"
            },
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


def _pick_format(
    formats: Any, *, format_hint: str, photo_count: int
) -> dict[str, Any]:
    """Prefer Classic Plus cover/density whose imageMin..imageMax fits photo_count."""
    candidates = _format_candidates(formats)
    hint = format_hint.lower()
    classic_keys = ("classic", "קלאסי", "plus")

    def score(row: dict[str, Any]) -> tuple[int, int, int]:
        blob = f"{row.get('format', '')} {row.get('cover_id', '')}".lower()
        classic = 0 if (hint == "classic" and any(k in blob for k in classic_keys)) else 1
        dens = str(row.get("density") or "")
        # Prefer single-page density for milestone albums.
        dens_rank = 0 if dens == "single" else 1 if dens == "magazine" else 2
        return (classic, dens_rank, row.get("image_min") or 0)

    fitting = [
        c
        for c in candidates
        if (c.get("image_min") or 0) <= photo_count <= (c.get("image_max") or 10**9)
    ]
    pool = fitting or candidates
    if not pool:
        return {}
    best = min(pool, key=score)
    out: dict[str, Any] = {
        "cover_id": best["cover_id"],
        "density": best["density"],
        "direction": best.get("direction") or "RTL",
    }
    return out


def _format_candidates(formats: Any) -> list[dict[str, Any]]:
    """Flatten list_formats nested format→covers→densities into finish_album rows."""
    out: list[dict[str, Any]] = []
    root = formats
    format_rows = _as_list(root)
    if isinstance(root, dict) and "formats" in root:
        format_rows = root["formats"] if isinstance(root["formats"], list) else []
    for fmt in format_rows:
        if not isinstance(fmt, dict):
            continue
        format_name = str(fmt.get("format") or "")
        covers = fmt.get("covers") if isinstance(fmt.get("covers"), list) else []
        if not covers and ("cover_id" in fmt or "density" in fmt):
            # Already flat.
            out.append(
                {
                    "format": format_name,
                    "cover_id": fmt.get("cover_id") or fmt.get("cover"),
                    "density": fmt.get("density") or fmt.get("density_id"),
                    "direction": fmt.get("direction") or fmt.get("reading_direction"),
                    "image_min": fmt.get("imageMin") or fmt.get("image_min") or 0,
                    "image_max": fmt.get("imageMax") or fmt.get("image_max") or 10**9,
                }
            )
            continue
        for cover in covers:
            if not isinstance(cover, dict):
                continue
            cover_id = cover.get("cover_id") or cover.get("cover")
            densities = (
                cover.get("densities") if isinstance(cover.get("densities"), list) else []
            )
            for dens in densities:
                if not isinstance(dens, dict):
                    continue
                out.append(
                    {
                        "format": format_name,
                        "cover_id": cover_id,
                        "density": dens.get("density") or dens.get("density_id"),
                        "direction": dens.get("direction")
                        or cover.get("direction")
                        or "RTL",
                        "image_min": dens.get("imageMin") or dens.get("image_min") or 0,
                        "image_max": dens.get("imageMax")
                        or dens.get("image_max")
                        or 10**9,
                    }
                )
    return [c for c in out if c.get("cover_id") and c.get("density")]


def _pick_theme(themes: Any) -> dict[str, Any]:
    items = _as_list(themes)
    if not items:
        return {}
    item = items[0]
    if isinstance(item, dict):
        for key in ("theme", "theme_id", "id", "name"):
            if key in item and item[key] is not None:
                return {"theme": item[key]}
    return {}


def _as_list(payload: Any) -> list[Any]:
    if isinstance(payload, list):
        return payload
    if isinstance(payload, dict):
        for key in ("formats", "themes", "items", "options", "data", "albums"):
            val = payload.get(key)
            if isinstance(val, list):
                return val
    return []


def _album_is_closed(album_status: Any, album_row: Any) -> bool:
    status = album_status
    if isinstance(album_row, dict) and album_row.get("status"):
        status = album_row.get("status")
    if isinstance(status, dict):
        status = status.get("status") or status.get("text")
    if isinstance(status, str):
        upper = status.upper()
        return "CLOSED" in upper or "READY" in upper or "GENERAT" in upper
    return False


def _dig_str(payload: Any, keys: tuple[str, ...]) -> str | None:
    """Best-effort extract a string field from nested MCP tool payloads."""
    if isinstance(payload, dict):
        for key in keys:
            val = payload.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
        for nested_key in ("album", "data", "result"):
            nested = payload.get(nested_key)
            if isinstance(nested, str) and nested_key in keys and nested.strip():
                return nested.strip()
            found = _dig_str(nested, keys)
            if found:
                return found
    if isinstance(payload, list):
        for item in payload:
            found = _dig_str(item, keys)
            if found:
                return found
    return None
