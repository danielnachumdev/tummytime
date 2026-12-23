from fastapi import APIRouter

from ...schemas import VersionStatusOut
from ...services.version_check.service import current_version_service
from ...terms import TERMS_VERSION

router = APIRouter(tags=["version"])


@router.get("/version", response_model=VersionStatusOut)
def version_status() -> VersionStatusOut:
    status = current_version_service().status()
    return VersionStatusOut(
        version=status.version,
        latest_version=status.latest_version,
        update_available=status.update_available,
        release_url=status.release_url,
        terms_version=TERMS_VERSION,
    )
