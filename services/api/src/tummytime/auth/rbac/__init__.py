"""RBAC package.

Import ``Permission`` from ``tummytime.auth.rbac.permissions`` (or here) without
pulling ``RbacService`` — seeding imports Permission while the seeder module is
still loading, and an eager ``RbacService`` import re-enters the seeder.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from tummytime.auth.rbac.permissions import Permission

if TYPE_CHECKING:
    from tummytime.auth.rbac.rbac_service import RbacService as RbacService

__all__ = ["Permission", "RbacService"]


def __getattr__(name: str):
    if name == "RbacService":
        from tummytime.auth.rbac.rbac_service import RbacService

        return RbacService
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
