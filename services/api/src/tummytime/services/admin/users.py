from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...auth.rbac.roles import DEFAULT_MEMBERSHIP_ROLE
from ...db.models import FamilyMembership, User
from ...schemas import (
    AdminUserAppAdminPatch,
    AdminUserMoveBody,
    AdminUserOut,
    AdminUserRolePatch,
)
from .account_access import AccountAccess
from .lookup import AdminLookup
from .presenter import AdminPresenter


class AdminUsersService:
    def __init__(self, db: Session) -> None:
        self._lookup = AdminLookup(db)
        self._access = AccountAccess(db)
        self._present = AdminPresenter(self._lookup)

    def list_users(self) -> list[AdminUserOut]:
        return [self._present.user_out(user) for user in self._lookup.gateway.list_users()]

    def change_user_role(self, user_id: int, body: AdminUserRolePatch) -> AdminUserOut:
        user = self._lookup.require_user(user_id)
        membership = self._lookup.gateway.membership_for_user(user.id)
        if membership is None:
            raise HTTPException(
                status_code=409, detail="User has no family; move them to a family first"
            )
        membership.role = self._lookup.require_membership_role(body.role).name
        self._lookup.gateway.commit()
        return self._present.user_out(user)

    def move_user(self, user_id: int, body: AdminUserMoveBody) -> AdminUserOut:
        user = self._lookup.require_user(user_id)
        family = self._lookup.require_family(body.family_id)
        membership = self._lookup.gateway.membership_for_user(user.id)
        role_name = body.role or (membership.role if membership else DEFAULT_MEMBERSHIP_ROLE)
        role = self._lookup.require_membership_role(role_name)
        self._apply_move(user, family.id, membership, role.name)
        self._lookup.gateway.commit()
        return self._present.user_out(user)

    def set_app_admin(self, user_id: int, body: AdminUserAppAdminPatch) -> AdminUserOut:
        user = self._lookup.require_user(user_id)
        if body.is_app_admin and user.disabled_at is not None:
            raise HTTPException(status_code=409, detail="Enable the account first")
        if not body.is_app_admin:
            self._access.guard_last_admin(user, "demote")
        self._access.set_user_app_admin(user.id, enabled=body.is_app_admin)
        self._lookup.gateway.commit()
        return self._present.user_out(user)

    def disable_account(self, user_id: int, admin: User) -> AdminUserOut:
        user = self._lookup.require_user(user_id)
        if user.id == admin.id:
            raise HTTPException(status_code=409, detail="You cannot disable your own account")
        self._access.guard_last_admin(user, "disable")
        self._access.disable_user(user)
        self._lookup.gateway.commit()
        return self._present.user_out(user)

    def enable_account(self, user_id: int) -> AdminUserOut:
        user = self._lookup.require_user(user_id)
        if self._lookup.gateway.membership_for_user(user.id) is None:
            raise HTTPException(
                status_code=409, detail="Move the user into a family before enabling"
            )
        user.disabled_at = None
        self._lookup.gateway.commit()
        return self._present.user_out(user)

    def remove_from_family(self, user_id: int, admin: User) -> AdminUserOut:
        user = self._lookup.require_user(user_id)
        if user.id == admin.id:
            raise HTTPException(status_code=409, detail="You cannot remove yourself")
        membership = self._lookup.gateway.membership_for_user(user.id)
        if membership is None:
            raise HTTPException(status_code=404, detail="User has no family")
        self._access.guard_last_admin(user, "remove")
        self._lookup.gateway.delete(membership)
        self._access.disable_user(user)
        self._lookup.gateway.commit()
        return self._present.user_out(user)

    def _apply_move(
        self,
        user: User,
        family_id: int,
        membership: FamilyMembership | None,
        role_name: str,
    ) -> None:
        if membership is None:
            self._lookup.gateway.add(
                FamilyMembership(family_id=family_id, user_id=user.id, role=role_name)
            )
            return
        if membership.family_id != family_id:
            self._access.revoke_api_tokens(user.id)
        membership.family_id = family_id
        membership.role = role_name
