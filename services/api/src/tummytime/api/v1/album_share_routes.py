from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.models import AlbumShareLink, Baby, Milestone, MilestoneMedia
from ...db.session import get_db
from ...schemas import (
    AlbumShareCreate,
    AlbumShareCreatedOut,
    AlbumShareOut,
    MilestoneKind,
    MilestoneMediaOut,
    MilestoneOut,
    PublicAlbumShareBabyOut,
    PublicAlbumShareOut,
)
from ...services.album_shares import AlbumShareService
from ...services.shares import SHARE_KIND_ALBUM, ShareLinkService

router = APIRouter(tags=["album-shares"])


def _public_media_url(raw_token: str, media_id: int) -> str:
    return f"/api/v1/public/album-shares/{raw_token}/media/{media_id}/content"


def _public_thumb_url(raw_token: str, media_id: int) -> str:
    return f"/api/v1/public/album-shares/{raw_token}/media/{media_id}/thumb"


def _public_avatar_url(raw_token: str, baby: Baby) -> str | None:
    if not baby.avatar_storage_key:
        return None
    version = baby.avatar_storage_key.rsplit("/", 1)[-1]
    return f"/api/v1/public/album-shares/{raw_token}/avatar?v={version}"


def _share_out(link: AlbumShareLink, service: AlbumShareService) -> AlbumShareOut:
    return AlbumShareOut(
        id=link.id,
        baby_id=link.baby_id,
        name=link.name,
        token_prefix=link.token_prefix,
        expires_at=link.expires_at,
        revoked_at=link.revoked_at,
        created_at=link.created_at,
        active=service.is_active(link),
    )


def _media_out(raw_token: str, media: MilestoneMedia) -> MilestoneMediaOut:
    is_image = media.content_type.startswith("image/")
    return MilestoneMediaOut(
        id=media.id,
        milestone_id=media.milestone_id,
        content_type=media.content_type,
        original_filename=media.original_filename,
        content_url=_public_media_url(raw_token, media.id),
        thumb_url=_public_thumb_url(raw_token, media.id) if is_image else None,
        taken_at=media.taken_at,
        width=media.width,
        height=media.height,
        sort_index=media.sort_index,
        include_in_album=media.include_in_album,
        created_at=media.created_at,
    )


def _milestone_out(raw_token: str, milestone: Milestone) -> MilestoneOut:
    media_rows = sorted(
        (row for row in milestone.media if row.include_in_album),
        key=lambda row: (row.sort_index, row.id),
    )
    kind: MilestoneKind = "memory" if milestone.kind == "memory" else "developmental"
    return MilestoneOut(
        id=milestone.id,
        baby_id=milestone.baby_id,
        kind=kind,
        catalog_key=milestone.catalog_key,
        title=milestone.title,
        achieved_at=milestone.achieved_at,
        notes=milestone.notes,
        album_layout=milestone.album_layout,
        media=[_media_out(raw_token, row) for row in media_rows],
    )


@router.get(
    "/babies/{baby_id}/album/shares",
    response_model=list[AlbumShareOut],
)
def list_album_shares(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> list[AlbumShareOut]:
    service = AlbumShareService(db)
    return [_share_out(link, service) for link in service.list_for_baby(baby.id, baby.family_id)]


@router.post(
    "/babies/{baby_id}/album/shares",
    response_model=AlbumShareCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
def create_album_share(
    baby_id: int,
    body: AlbumShareCreate,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> AlbumShareCreatedOut:
    service = AlbumShareService(db)
    minted = service.mint(
        baby=baby,
        created_by_user_id=ctx.user.id,
        name=body.name,
        expires_at=body.expires_at,
    )
    lang = ShareLinkService.normalize_lang(body.lang)
    base = _share_out(minted.record, service)
    return AlbumShareCreatedOut(
        **base.model_dump(),
        token=minted.raw_token,
        share_path=ShareLinkService.share_path(SHARE_KIND_ALBUM, minted.raw_token, lang),
    )


@router.post(
    "/babies/{baby_id}/album/shares/{share_id}/revoke",
    response_model=AlbumShareOut,
)
def revoke_album_share(
    baby_id: int,
    share_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> AlbumShareOut:
    service = AlbumShareService(db)
    link = service.revoke(share_id=share_id, baby_id=baby.id, family_id=baby.family_id)
    return _share_out(link, service)


@router.get(
    "/public/album-shares/{token}",
    response_model=PublicAlbumShareOut,
)
def public_album_share(
    token: str,
    db: Session = Depends(get_db),
) -> PublicAlbumShareOut:
    service = AlbumShareService(db)
    link = service.resolve_active(token)
    baby = service.get_baby(link.baby_id)
    milestones = service.list_milestones(baby.id)
    return PublicAlbumShareOut(
        share_name=link.name,
        baby=PublicAlbumShareBabyOut(
            id=baby.id,
            name=baby.name,
            name_en=baby.name_en,
            name_he=baby.name_he,
            birth_date=baby.birth_date,
            sex=baby.sex,
            avatar_url=_public_avatar_url(token, baby),
        ),
        milestones=[_milestone_out(token, row) for row in milestones],
    )


@router.get("/public/album-shares/{token}/avatar")
def public_album_share_avatar(token: str, db: Session = Depends(get_db)):
    service = AlbumShareService(db)
    link = service.resolve_active(token)
    baby = service.get_baby(link.baby_id)
    if not baby.avatar_storage_key:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Avatar not found")
    path = AlbumShareService.media_root() / baby.avatar_storage_key
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File missing on disk")
    return FileResponse(
        path,
        media_type=baby.avatar_content_type or "application/octet-stream",
    )


@router.get("/public/album-shares/{token}/media/{media_id}/content")
def public_album_share_media(
    token: str,
    media_id: int,
    db: Session = Depends(get_db),
):
    service = AlbumShareService(db)
    link = service.resolve_active(token)
    media = service.get_media(link.baby_id, media_id)
    path = AlbumShareService.media_root() / media.storage_key
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File missing on disk")
    filename = media.original_filename or f"milestone-{media.id}"
    return FileResponse(
        path,
        media_type=media.content_type,
        filename=filename,
    )


@router.get("/public/album-shares/{token}/media/{media_id}/thumb")
def public_album_share_media_thumb(
    token: str,
    media_id: int,
    db: Session = Depends(get_db),
):
    service = AlbumShareService(db)
    link = service.resolve_active(token)
    media = service.get_media(link.baby_id, media_id)
    if not media.content_type.startswith("image/"):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No thumbnail for this media")
    path = service.resolve_thumb_path(media)
    if path is None or not path.is_file():
        original = AlbumShareService.media_root() / media.storage_key
        if not original.is_file():
            raise HTTPException(status.HTTP_404_NOT_FOUND, "File missing on disk")
        filename = media.original_filename or f"milestone-{media.id}"
        return FileResponse(
            original,
            media_type=media.content_type,
            filename=filename,
        )
    return FileResponse(
        path,
        media_type="image/jpeg",
        filename=f"milestone-{media.id}-thumb.jpg",
    )
