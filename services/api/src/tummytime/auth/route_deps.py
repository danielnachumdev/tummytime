"""Attach read/write/manage RBAC Depends lists to FastAPI routes (Raft-style)."""

from __future__ import annotations

from fastapi import Depends

from tummytime.deps import require_manage, require_read, require_write


class RouteRbacDeps:
    """``RouteRbacDeps(\"babies\").read`` / ``.write`` for ``dependencies=[…]``."""

    def __init__(self, resource: str) -> None:
        self.read = [Depends(require_read(resource))]
        self.write = [Depends(require_write(resource))]
        self.manage = [Depends(require_manage(resource))]
