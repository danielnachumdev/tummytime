"""API v1. Domain routers are composed here; this layer adds the ``/v1`` prefix."""

from fastapi import APIRouter

from .admin_routes import router as admin_router
from .album_share_routes import router as album_share_router
from .auth_routes import router as auth_router
from .baby_routes import router as baby_router
from .family_routes import router as family_router
from .growth_routes import router as growth_router
from .health_routes import router as health_router
from .lupa_routes import router as lupa_router
from .music_routes import router as music_router
from .pump_routes import router as pump_router
from .push_routes import router as push_router
from .reminder_routes import router as reminder_router
from .routine_routes import router as routine_router
from .share_routes import router as share_router
from .site_routes import router as site_router
from .token_routes import router as token_router
from .version_routes import router as version_router

legacy_router = APIRouter()
legacy_router.include_router(health_router)
legacy_router.include_router(auth_router)
legacy_router.include_router(admin_router)
legacy_router.include_router(baby_router)
legacy_router.include_router(family_router)
legacy_router.include_router(growth_router)
legacy_router.include_router(lupa_router)
legacy_router.include_router(routine_router)
legacy_router.include_router(reminder_router)
legacy_router.include_router(push_router)
legacy_router.include_router(pump_router)
legacy_router.include_router(music_router)
legacy_router.include_router(token_router)
legacy_router.include_router(album_share_router)
legacy_router.include_router(share_router)
legacy_router.include_router(site_router)
legacy_router.include_router(version_router)

router = APIRouter(prefix="/v1", tags=["v1"])
router.include_router(legacy_router)
