"""Attach RBAC Depends lists to FastAPI routes."""

from __future__ import annotations

from fastapi import Depends

from ..deps import require
from .rbac.permissions import Permission


class RouteRbacDeps:
    """``RouteRbacDeps(Permission.BABIES_READ).required`` for ``dependencies=[…]``."""

    def __init__(self, permission: Permission) -> None:
        self.required = [Depends(require(permission))]
