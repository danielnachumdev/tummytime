from datetime import UTC, datetime

from ...db.models import Family, FamilyInvite, Role, User
from ...schemas import AdminFamilyOut, AdminInviteOut, AdminRoleOut, AdminUserOut
from .account_access import AccountAccess
from .custom_roles import CustomRoles
from .lookup import AdminLookup


class AdminPresenter:
    """Map admin rows to API payloads."""

    def __init__(self, lookup: AdminLookup) -> None:
        self._lookup = lookup
        self._access = AccountAccess(lookup.db)
        self._roles = CustomRoles(lookup.db)

    def user_out(self, user: User) -> AdminUserOut:
        membership = self._lookup.gateway.membership_for_user(user.id)
        family = self._lookup.gateway.get_family(membership.family_id) if membership else None
        return AdminUserOut(
            id=user.id,
            email=user.email,
            display_name=user.display_name,
            family_id=family.id if family else None,
            family_name=family.name if family else None,
            role=membership.role if membership else None,
            is_app_admin=self._access.user_is_app_admin(user.id),
            disabled_at=user.disabled_at,
            created_at=user.created_at,
        )

    def family_out(self, family: Family) -> AdminFamilyOut:
        return AdminFamilyOut(
            id=family.id,
            name=family.name,
            created_at=family.created_at,
            member_count=self._lookup.gateway.family_member_count(family.id),
            baby_count=self._lookup.gateway.family_baby_count(family.id),
        )

    def invite_out(self, invite: FamilyInvite, family_name: str | None) -> AdminInviteOut:
        return AdminInviteOut(
            id=invite.id,
            family_id=invite.family_id,
            family_name=family_name,
            role=invite.role,
            email=invite.email,
            status=self.invite_status(invite),
            expires_at=invite.expires_at,
            accepted_at=invite.accepted_at,
            created_at=invite.created_at,
            emailed_at=invite.emailed_at,
        )

    def role_out(self, role: Role) -> AdminRoleOut:
        return AdminRoleOut(
            id=role.id,
            name=role.name,
            description=role.description,
            is_system=role.is_system,
            scope=self._roles.role_scope(role),
            permissions=sorted(self._lookup.rbac.permission_codes_for_role(role.id)),
            member_count=self._roles.member_count(role.name),
        )

    @staticmethod
    def invite_status(invite: FamilyInvite) -> str:
        if invite.accepted_at is not None:
            return "accepted"
        expires = invite.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        return "expired" if expires <= datetime.now(UTC) else "pending"
