from fastapi import APIRouter

from ...config import get_settings
from ...schemas import SiteInfoOut

router = APIRouter(tags=["site"])


@router.get("/site-info", response_model=SiteInfoOut)
def site_info() -> SiteInfoOut:
    settings = get_settings()
    return SiteInfoOut(
        operator_name=settings.privacy_operator_name.strip() or None,
        contact_email=settings.privacy_contact_email.strip() or None,
    )
