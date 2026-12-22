from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.models import Baby, ShareLink
from ...db.session import get_db
from ...schemas.shares import PublicCelebrationShareOut, ShareCreate, ShareCreatedOut, ShareOut
from ...services.celebration_shares import CelebrationShareService
from ...services.shares import SHARE_KIND_CELEBRATION, ShareLinkService

router = APIRouter(tags=["shares"])


def _share_out(link: ShareLink, service: ShareLinkService) -> ShareOut:
    return ShareOut(
        id=link.id,
        baby_id=link.baby_id,
        kind=link.kind,
        resource_key=link.resource_key,
        name=link.name,
        token_prefix=link.token_prefix,
        expires_at=link.expires_at,
        revoked_at=link.revoked_at,
        created_at=link.created_at,
        active=service.is_active(link),
    )


@router.get(
    "/babies/{baby_id}/celebrations/{key}/shares",
    response_model=list[ShareOut],
)
def list_celebration_shares(
    baby_id: int,
    key: str,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_READ)),
    db: Session = Depends(get_db),
) -> list[ShareOut]:
    CelebrationShareService(db).require_reached(baby, key)
    service = ShareLinkService(db)
    rows = service.list_for_scope(
        baby_id=baby.id,
        family_id=baby.family_id,
        kind=SHARE_KIND_CELEBRATION,
        resource_key=key,
    )
    return [_share_out(link, service) for link in rows]


@router.post(
    "/babies/{baby_id}/celebrations/{key}/shares",
    response_model=ShareCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
def create_celebration_share(
    baby_id: int,
    key: str,
    body: ShareCreate,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> ShareCreatedOut:
    CelebrationShareService(db).require_reached(baby, key)
    service = ShareLinkService(db)
    minted = service.mint(
        baby=baby,
        created_by_user_id=ctx.user.id,
        kind=SHARE_KIND_CELEBRATION,
        resource_key=key,
        name=body.name,
        expires_at=body.expires_at,
    )
    lang = service.normalize_lang(body.lang)
    base = _share_out(minted.record, service)
    return ShareCreatedOut(
        **base.model_dump(),
        token=minted.raw_token,
        share_path=service.share_path(SHARE_KIND_CELEBRATION, minted.raw_token, lang),
    )


@router.post(
    "/babies/{baby_id}/celebrations/{key}/shares/{share_id}/revoke",
    response_model=ShareOut,
)
def revoke_celebration_share(
    baby_id: int,
    key: str,
    share_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.CARE_WRITE)),
    db: Session = Depends(get_db),
) -> ShareOut:
    service = ShareLinkService(db)
    link = service.revoke(
        share_id=share_id,
        baby_id=baby.id,
        family_id=baby.family_id,
        kind=SHARE_KIND_CELEBRATION,
        resource_key=key,
    )
    return _share_out(link, service)


@router.get(
    "/public/celebration-shares/{token}",
    response_model=PublicCelebrationShareOut,
)
def public_celebration_share(
    token: str,
    lang: str | None = Query(default=None),
    tz_offset_minutes: int = Query(default=0, ge=-840, le=840),
    db: Session = Depends(get_db),
) -> PublicCelebrationShareOut:
    return CelebrationShareService(db).public_share(
        token,
        lang=lang,
        tz_offset_minutes=tz_offset_minutes,
    )


@router.get("/public/celebration-shares/{token}/avatar")
def public_celebration_share_avatar(token: str, db: Session = Depends(get_db)):
    return CelebrationShareService(db).avatar_response(token)


@router.get(
    "/public/celebration-shares/{token}/milestones/{milestone_id}/media/{media_id}/content"
)
def public_celebration_share_content(
    token: str,
    milestone_id: int,
    media_id: int,
    db: Session = Depends(get_db),
):
    return CelebrationShareService(db).content_response(token, milestone_id, media_id)


@router.get(
    "/public/celebration-shares/{token}/milestones/{milestone_id}/media/{media_id}/thumb"
)
def public_celebration_share_thumb(
    token: str,
    milestone_id: int,
    media_id: int,
    db: Session = Depends(get_db),
):
    return CelebrationShareService(db).thumb_response(token, milestone_id, media_id)
