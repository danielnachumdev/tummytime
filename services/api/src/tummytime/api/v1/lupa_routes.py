"""Lupa official MCP — OAuth connect + album export helpers."""

from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.models import Baby
from ...db.session import get_db
from ...gateways.lupa_mcp import LupaMcpError
from ...integrations.lupa.mcp import (
    LUPA_LOCALHOST_ONLY,
    LupaMcpService,
    LupaOAuthClient,
    lupa_connector_block_reason,
)
from ...schemas import AlbumPhotoSummaryOut, LupaAuthorizeOut, LupaStatusOut
from ...services.milestones import MilestoneAlbumService

router = APIRouter(prefix="/lupa", tags=["lupa"])


def _require_lupa_connector() -> None:
    reason = lupa_connector_block_reason()
    if reason is None:
        return
    status = 403 if reason == LUPA_LOCALHOST_ONLY else 503
    raise HTTPException(status_code=status, detail=reason)


def _connector_http_error(exc: LupaMcpError) -> HTTPException:
    detail = str(exc)
    if detail == LUPA_LOCALHOST_ONLY:
        return HTTPException(status_code=403, detail=detail)
    return HTTPException(status_code=400, detail=detail)


@router.get("/status", response_model=LupaStatusOut)
def lupa_status(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> LupaStatusOut:
    return LupaStatusOut(**LupaMcpService(db).connection_status(ctx.user.id))


@router.get("/oauth/client-metadata")
def lupa_oauth_client_metadata() -> dict:
    """Public Client ID Metadata Document (CIMD) for Lupa's authorization server.

    No auth — the AS fetches this URL when ``client_id`` is the document URL.
    """
    return LupaOAuthClient().client_metadata_document()


@router.post("/oauth/start", response_model=LupaAuthorizeOut)
def lupa_oauth_start(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> LupaAuthorizeOut:
    _require_lupa_connector()
    try:
        data = LupaMcpService(db).begin_oauth(ctx.user.id)
    except LupaMcpError as exc:
        raise _connector_http_error(exc) from exc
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
    reason = lupa_connector_block_reason()
    if reason is not None:
        return RedirectResponse(
            url=f"/settings?lupa=error&detail={quote(reason)[:200]}",
            status_code=302,
        )
    if error:
        return RedirectResponse(
            url=f"/settings?lupa=error&detail={quote(error)[:200]}",
            status_code=302,
        )
    if not code or not state:
        return RedirectResponse(url="/settings?lupa=error&detail=missing_code", status_code=302)
    try:
        LupaMcpService(db).complete_oauth(state=state, code=code)
    except (LupaMcpError, ValueError, RuntimeError, OSError, httpx.HTTPError) as exc:
        return RedirectResponse(
            url=f"/settings?lupa=error&detail={quote(str(exc))[:200]}",
            status_code=302,
        )
    return RedirectResponse(url="/settings?lupa=connected", status_code=302)


@router.post("/oauth/disconnect")
def lupa_oauth_disconnect(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    _require_lupa_connector()
    try:
        LupaMcpService(db).disconnect(ctx.user.id)
    except LupaMcpError as exc:
        raise _connector_http_error(exc) from exc
    return {"status": "ok"}


@router.get("/tools")
def lupa_list_tools(
    ctx: AuthContext = Depends(AuthDeps.require(Permission.FAMILY_READ)),
    db: Session = Depends(get_db),
) -> dict[str, list[str]]:
    _require_lupa_connector()
    try:
        names = LupaMcpService(db).list_remote_tools(ctx.user.id)
    except LupaMcpError as exc:
        raise _connector_http_error(exc) from exc
    except (httpx.HTTPError, RuntimeError, OSError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
    return {"tools": names}


@router.post("/babies/{baby_id}/album/export")
def lupa_album_export(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> dict:
    """Start Lupa album, upload milestone photos via ticket API, and finish."""
    _require_lupa_connector()
    try:
        return MilestoneAlbumService(db).export_album_lupa_mcp(baby=baby, user_id=ctx.user.id)
    except LupaMcpError as exc:
        raise _connector_http_error(exc) from exc
    except (httpx.HTTPError, RuntimeError, OSError, ValueError) as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/babies/{baby_id}/album/photo-summary", response_model=AlbumPhotoSummaryOut)
def lupa_album_photo_summary(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> AlbumPhotoSummaryOut:
    return MilestoneAlbumService(db).album_photo_summary(baby_id)
