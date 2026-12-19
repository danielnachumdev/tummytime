from fastapi import APIRouter

from ...config import get_settings
from ...middleware.build_middleware import build_id_from_settings
from ...schemas import HealthOut

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthOut)
def health() -> HealthOut:
    settings = get_settings()
    build_id = build_id_from_settings(settings)
    return HealthOut(
        status="ok",
        version=settings.running_version,
        build_id=build_id or None,
    )
