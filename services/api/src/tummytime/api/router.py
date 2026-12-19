"""HTTP API. Each layer adds its prefix and exports one composed router."""

from fastapi import APIRouter

from .v1.router import legacy_router as v1_legacy_router
from .v1.router import router as v1_router

router = APIRouter(prefix="/api")
router.include_router(v1_router)

# Dual-mount: keep unversioned ``/api/*`` working, marked deprecated for API callers.
legacy_proxy = APIRouter(deprecated=True)
legacy_proxy.include_router(v1_legacy_router)
router.include_router(legacy_proxy)
