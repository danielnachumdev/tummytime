from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Role
from ...schemas import AdminRoleCreate, AdminRoleOut, AdminRoleUpdate, PermissionOut
from .custom_roles import CustomRoles
from .lookup import AdminLookup
from .presenter import AdminPresenter


class AdminRolesService:
    def __init__(self, db: Session) -> None:
        self._lookup = AdminLookup(db)
        self._roles = CustomRoles(db)
        self._present = AdminPresenter(self._lookup)

    def list_permissions(self) -> list[PermissionOut]:
        return [
            PermissionOut(code=permission.code, description=permission.description)
            for permission in self._lookup.gateway.list_permissions()
        ]

    def list_roles(self) -> list[AdminRoleOut]:
        return [self._present.role_out(role) for role in self._lookup.rbac.list_roles()]

    def create_role(self, body: AdminRoleCreate) -> AdminRoleOut:
        name = self._roles.normalize_role_name(body.name)
        perms = self._roles.resolve_permissions(body.permissions)
        role = Role(name=name, description=body.description.strip(), is_system=False)
        self._lookup.gateway.add(role)
        self._lookup.gateway.flush()
        self._roles.set_role_permissions(role, perms)
        self._lookup.gateway.commit_refresh(role)
        return self._present.role_out(role)

    def update_role(self, role_id: int, body: AdminRoleUpdate) -> AdminRoleOut:
        role = self._require_role(role_id)
        self._roles.require_custom(role)
        if body.name is not None:
            name = self._roles.normalize_role_name(body.name, current=role)
            if name != role.name:
                self._roles.rename_assignments(role.name, name)
                role.name = name
        if body.description is not None:
            role.description = body.description.strip()
        if body.permissions is not None:
            self._roles.set_role_permissions(
                role, self._roles.resolve_permissions(body.permissions)
            )
        self._lookup.gateway.commit_refresh(role)
        return self._present.role_out(role)

    def delete_role(self, role_id: int) -> None:
        role = self._require_role(role_id)
        self._roles.require_custom(role)
        self._roles.delete_custom_role(role)
        self._lookup.gateway.commit()

    def _require_role(self, role_id: int) -> Role:
        role = self._lookup.gateway.get_role(role_id)
        if role is None:
            raise HTTPException(status_code=404, detail="Role not found")
        return role
