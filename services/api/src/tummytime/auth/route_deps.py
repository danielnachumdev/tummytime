"""Attach RBAC Depends lists to FastAPI routes."""

from __future__ import annotations

from fastapi import Depends

from tummytime.auth.rbac.permissions import Permission
from tummytime.deps import require


class RouteRbacDeps:
    """``RouteRbacDeps(Permission.BABIES_READ).required`` for ``dependencies=[…]``."""

    def __init__(self, permission: Permission) -> None:
        self.required = [Depends(require(permission))]
