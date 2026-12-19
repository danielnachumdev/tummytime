from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...auth.rbac.roles import APP_ADMIN_ROLE
from ...db.models import Family, User
from ...schemas import (
    AdminFamilyCreate,
    AdminFamilyDeleteBody,
    AdminFamilyOut,
    AdminFamilyRename,
)
from ..reminders.engine import ReminderEngine
from .family_purge import FamilyPurge
from .lookup import AdminLookup
from .presenter import AdminPresenter


class AdminFamiliesService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._lookup = AdminLookup(db)
        self._present = AdminPresenter(self._lookup)
        self._purge = FamilyPurge(db)

    def list_families(self) -> list[AdminFamilyOut]:
        return [self._present.family_out(family) for family in self._lookup.gateway.list_families()]

    def create_family(self, body: AdminFamilyCreate) -> AdminFamilyOut:
        name = body.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Family name is required")
        family = Family(name=name)
        self._lookup.gateway.add(family)
        self._lookup.gateway.commit()
        ReminderEngine(self._db).ensure_default_rules(family.id)
        self._lookup.gateway.refresh(family)
        return self._present.family_out(family)

    def rename_family(self, family_id: int, body: AdminFamilyRename) -> AdminFamilyOut:
        family = self._lookup.require_family(family_id)
        name = body.name.strip()
        if not name:
            raise HTTPException(status_code=400, detail="Family name is required")
        family.name = name
        self._lookup.gateway.commit()
        return self._present.family_out(family)

    def delete_family(self, family_id: int, body: AdminFamilyDeleteBody, admin: User) -> None:
        family = self._lookup.require_family(family_id)
        if body.confirm_name.strip() != family.name.strip():
            raise HTTPException(status_code=400, detail="Type the family name to confirm")
        own = self._lookup.gateway.membership_for_user(admin.id)
        if own is not None and own.family_id == family.id:
            raise HTTPException(status_code=409, detail="You cannot delete your own family")
        admin_member = self._lookup.gateway.app_admin_in_family(family.id, APP_ADMIN_ROLE)
        if admin_member is not None:
            raise HTTPException(
                status_code=409,
                detail="Family includes an app admin; move or demote them first",
            )
        self._purge.purge(family)
