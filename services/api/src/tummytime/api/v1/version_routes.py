from fastapi import APIRouter

from ...config import get_settings
from ...gateways.version_check import GithubReleasesGateway
from ...schemas import VersionStatusOut
from ...services.version_check.service import VersionCheckService

router = APIRouter(tags=["version"])

_service: VersionCheckService | None = None


def set_version_service_for_tests(service: VersionCheckService | None) -> None:
    """Test seam: inject a stub VersionCheckService (or clear it)."""
    global _service
    _service = service


def _get_service() -> VersionCheckService:
    global _service
    if _service is None:
        settings = get_settings()
        gateway = GithubReleasesGateway(
            owner=settings.github_repo_owner,
            repo=settings.github_repo_name,
        )
        _service = VersionCheckService(
            gateway,
            running_version=settings.running_version,
            cache_ttl_seconds=settings.version_check_cache_ttl_seconds,
        )
    return _service


@router.get("/version", response_model=VersionStatusOut)
def version_status() -> VersionStatusOut:
    status = _get_service().status()
    return VersionStatusOut(
        version=status.version,
        latest_version=status.latest_version,
        update_available=status.update_available,
        release_url=status.release_url,
    )
