"""Lupa official MCP — OAuth connect + album export helpers."""

from __future__ import annotations

from pathlib import Path
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload

from tummytime.album_export import (
    AlbumExportCatalog,
    AlbumExportRequest,
    OnlineAlbumExport,
)
from tummytime.auth.rbac.permissions import Permission
from tummytime.config import get_settings
from tummytime.deps import AuthContext, family_baby, get_db, require
from tummytime.lupa_mcp import oauth as lupa_oauth
from tummytime.lupa_mcp.client import LupaMcpError
from tummytime.lupa_mcp.service import LupaMcpService
from tummytime.models import Baby, Milestone
from tummytime.schemas import AlbumPhotoSummaryOut

router = APIRouter(prefix="/api/lupa", tags=["lupa"])


class LupaStatusOut(BaseModel):
    connected: bool
    oauth_available: bool = True
    availability: str = "available"
    public_base_url: str | None = None
    connected_at: str | None = None
    updated_at: str | None = None
    expires_at: str | None = None


class LupaAuthorizeOut(BaseModel):
    authorize_url: str
    redirect_uri: str


@router.get("/status", response_model=LupaStatusOut)
def lupa_status(
    ctx: AuthContext = Depends(require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> LupaStatusOut:
    return LupaStatusOut(**LupaMcpService(db).connection_status(ctx.user.id))


@router.get("/oauth/client-metadata")
def lupa_oauth_client_metadata() -> dict:
    """Public Client ID Metadata Document (CIMD) for Lupa's authorization server.

    No auth — the AS fetches this URL when ``client_id`` is the document URL.
    """
    return lupa_oauth.client_metadata_document()


@router.post("/oauth/start", response_model=LupaAuthorizeOut)
def lupa_oauth_start(
    ctx: AuthContext = Depends(require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> LupaAuthorizeOut:
    if not get_settings().lupa_oauth_is_available:
        raise HTTPException(
            status_code=503,
            detail="Lupa OAuth is TBD for this deployment until the redirect URI is allowlisted",
        )
    try:
        data = LupaMcpService(db).begin_oauth(ctx.user.id)
    except (httpx.HTTPError, RuntimeError, OSError) as exc:
        raise HTTPException(status_code=502, detail=f"Could not start Lupa OAuth: {exc}") from exc
    return LupaAuthorizeOut(**data)


@router.get("/oauth/callback")
def lupa_oauth_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
):
    """Browser redirect from Lupa AS — exchanges code then sends user to Settings."""
    if error:
        return RedirectResponse(
            url=f"/settings?lupa=error&detail={quote(error)[:200]}",
            status_code=302,
        )
    if not code or not state:
        return RedirectResponse(url="/settings?lupa=error&detail=missing_code", status_code=302)
    try:
        LupaMcpService(db).complete_oauth(state=state, code=code)
    except (ValueError, RuntimeError, OSError, httpx.HTTPError) as exc:
        return RedirectResponse(
            url=f"/settings?lupa=error&detail={quote(str(exc))[:200]}",
            status_code=302,
        )
    return RedirectResponse(url="/settings?lupa=connected", status_code=302)


@router.post("/oauth/disconnect")
def lupa_oauth_disconnect(
    ctx: AuthContext = Depends(require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    LupaMcpService(db).disconnect(ctx.user.id)
    return {"status": "ok"}


@router.get("/tools")
def lupa_list_tools(
    ctx: AuthContext = Depends(require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> dict[str, list[str]]:
    try:
        names = LupaMcpService(db).list_remote_tools(ctx.user.id)
    except LupaMcpError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (httpx.HTTPError, RuntimeError, OSError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"tools": names}


@router.post("/babies/{baby_id}/album/export")
def lupa_album_export(
    baby_id: int,
    baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """Start Lupa album, upload milestone photos via ticket API, and finish."""
    strategy = AlbumExportCatalog.default().get("lupa_mcp")
    try:
        outcome = strategy.export(
            AlbumExportRequest(
                db=db,
                user_id=ctx.user.id,
                baby_id=baby.id,
                baby_name=baby.name,
                media_root=Path(get_settings().media_local_root),
                avatar_storage_key=baby.avatar_storage_key,
            )
        )
    except LupaMcpError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except (httpx.HTTPError, RuntimeError, OSError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    if not isinstance(outcome, OnlineAlbumExport):
        raise HTTPException(status_code=500, detail="Unexpected export outcome")
    return outcome.payload


@router.get("/babies/{baby_id}/album/photo-summary", response_model=AlbumPhotoSummaryOut)
def lupa_album_photo_summary(
    baby_id: int,
    _baby: Baby = Depends(family_baby),
    ctx: AuthContext = Depends(require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> AlbumPhotoSummaryOut:
    """Count image media so the UI can set expectations before MCP upload."""
    rows = (
        db.query(Milestone)
        .options(joinedload(Milestone.media))
        .filter(Milestone.baby_id == baby_id, Milestone.achieved_at.is_not(None))
        .all()
    )
    images = 0
    for m in rows:
        for media in m.media:
            if not media.include_in_album:
                continue
            if media.content_type.startswith("image/"):
                images += 1
    return AlbumPhotoSummaryOut(milestone_count=len(rows), image_count=images)
