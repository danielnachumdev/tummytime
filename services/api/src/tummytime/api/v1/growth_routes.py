from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from ...auth.deps import AuthContext, AuthDeps
from ...auth.rbac.permissions import Permission
from ...db.models import Baby
from ...db.session import get_db
from ...schemas import (
    AlbumExportOptionOut,
    CatalogMilestoneOut,
    MeasurementCreate,
    MeasurementOut,
    MeasurementUpdate,
    MediaReorderIn,
    MilestoneCreate,
    MilestoneKind,
    MilestoneMediaOut,
    MilestoneMediaUpdate,
    MilestoneOut,
    MilestoneUpdate,
    TipOut,
)
from ...services.growth import GrowthService
from ...services.milestones import (
    MilestoneAlbumService,
    MilestoneCatalog,
    MilestoneMediaService,
    MilestoneService,
    TipService,
)
from ...utils.user_timezone import local_date_for_user

router = APIRouter()


@router.post("/babies/{baby_id}/measurements", response_model=MeasurementOut)
def create_measurement(
    baby_id: int,
    body: MeasurementCreate,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.GROWTH_WRITE)),
    db: Session = Depends(get_db),
) -> MeasurementOut:
    return GrowthService(db).create_measurement(baby=baby, user_id=ctx.user.id, body=body)


@router.get("/babies/{baby_id}/measurements", response_model=list[MeasurementOut])
def list_measurements(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.GROWTH_READ)),
    db: Session = Depends(get_db),
) -> list[MeasurementOut]:
    return GrowthService(db).list_measurements(baby)


@router.patch("/babies/{baby_id}/measurements/{measurement_id}", response_model=MeasurementOut)
def update_measurement(
    baby_id: int,
    measurement_id: int,
    body: MeasurementUpdate,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.GROWTH_WRITE)),
    db: Session = Depends(get_db),
) -> MeasurementOut:
    return GrowthService(db).update_measurement(baby=baby, measurement_id=measurement_id, body=body)


@router.delete("/babies/{baby_id}/measurements/{measurement_id}")
def delete_measurement(
    baby_id: int,
    measurement_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.GROWTH_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    GrowthService(db).delete_measurement(baby_id=baby_id, measurement_id=measurement_id)
    return {"status": "ok"}


@router.get("/milestone-catalog", response_model=list[CatalogMilestoneOut])
def milestone_catalog() -> list[CatalogMilestoneOut]:
    return MilestoneCatalog.milestone_catalog()


@router.get("/memory-catalog", response_model=list[CatalogMilestoneOut])
def memory_catalog() -> list[CatalogMilestoneOut]:
    return MilestoneCatalog.memory_catalog()


@router.get("/babies/{baby_id}/milestones", response_model=list[MilestoneOut])
def list_milestones(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    kind: MilestoneKind | None = Query(None),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> list[MilestoneOut]:
    return MilestoneService(db).list_milestones(baby_id, kind=kind)


@router.post("/babies/{baby_id}/milestones", response_model=MilestoneOut)
def create_milestone(
    baby_id: int,
    body: MilestoneCreate,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    return MilestoneService(db).create_milestone(baby_id=baby_id, user_id=ctx.user.id, body=body)


@router.patch("/babies/{baby_id}/milestones/{milestone_id}", response_model=MilestoneOut)
def update_milestone(
    baby_id: int,
    milestone_id: int,
    body: MilestoneUpdate,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    return MilestoneService(db).update_milestone(
        baby_id=baby_id, milestone_id=milestone_id, body=body
    )


@router.delete("/babies/{baby_id}/milestones/{milestone_id}")
def delete_milestone(
    baby_id: int,
    milestone_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    MilestoneService(db).delete_milestone(baby_id=baby_id, milestone_id=milestone_id)
    return {"status": "ok"}


@router.post(
    "/babies/{baby_id}/milestones/{milestone_id}/media",
    response_model=MilestoneMediaOut,
)
async def upload_milestone_media(
    baby_id: int,
    milestone_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    file: UploadFile = File(...),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneMediaOut:
    return await MilestoneMediaService(db).upload_media(
        baby=baby, milestone_id=milestone_id, user_id=ctx.user.id, file=file
    )


@router.patch(
    "/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}",
    response_model=MilestoneMediaOut,
)
def update_milestone_media(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    body: MilestoneMediaUpdate,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneMediaOut:
    return MilestoneMediaService(db).update_media(
        baby_id=baby_id,
        milestone_id=milestone_id,
        media_id=media_id,
        body=body,
    )


@router.put(
    "/babies/{baby_id}/milestones/{milestone_id}/media/reorder",
    response_model=MilestoneOut,
)
def reorder_milestone_media(
    baby_id: int,
    milestone_id: int,
    body: MediaReorderIn,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> MilestoneOut:
    return MilestoneMediaService(db).reorder_media(
        baby_id=baby_id, milestone_id=milestone_id, body=body
    )


@router.get("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/content")
def milestone_media_content(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
):
    return MilestoneMediaService(db).media_content(
        baby_id=baby_id, milestone_id=milestone_id, media_id=media_id
    )


@router.get("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}/thumb")
def milestone_media_thumb(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
):
    return MilestoneMediaService(db).media_thumb(
        baby_id=baby_id, milestone_id=milestone_id, media_id=media_id
    )


@router.delete("/babies/{baby_id}/milestones/{milestone_id}/media/{media_id}")
def delete_milestone_media(
    baby_id: int,
    milestone_id: int,
    media_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_WRITE)),
    db: Session = Depends(get_db),
) -> dict[str, str]:
    MilestoneMediaService(db).delete_media(
        baby_id=baby_id, milestone_id=milestone_id, media_id=media_id
    )
    return {"status": "ok"}


@router.get(
    "/babies/{baby_id}/album/export-options",
    response_model=list[AlbumExportOptionOut],
)
def list_album_export_options(
    baby_id: int,
    _baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> list[AlbumExportOptionOut]:
    rows = MilestoneAlbumService(db).list_album_export_options()
    return [AlbumExportOptionOut(**row) for row in rows]


@router.get("/babies/{baby_id}/album/export.epb")
def export_album_epb(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
):
    return MilestoneAlbumService(db).export_album_epb(baby=baby, user_id=ctx.user.id)


@router.get("/babies/{baby_id}/tips", response_model=list[TipOut])
def list_tips(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> list[TipOut]:
    return TipService(db).list_tips(baby, locale=locale)


@router.get("/babies/{baby_id}/tips/today", response_model=TipOut | None)
def today_tip(
    baby_id: int,
    baby: Baby = Depends(AuthDeps.family_baby),
    locale: str = "en",
    ctx: AuthContext = Depends(AuthDeps.require(Permission.MILESTONES_READ)),
    db: Session = Depends(get_db),
) -> TipOut | None:
    return TipService(db).today_tip(baby, locale=locale, on=local_date_for_user(ctx.user))
