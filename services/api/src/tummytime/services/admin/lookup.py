from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import Family, Role, User
from ...gateways.admin import AdminGateway
from ...gateways.rbac import RbacGateway


class AdminLookup:
    """Shared admin fetch helpers."""

    def __init__(self, db: Session) -> None:
        self.db = db
        self.gateway = AdminGateway(db)
        self.rbac = RbacGateway(db)

    def require_user(self, user_id: int) -> User:
        user = self.gateway.get(user_id)
        if user is None:
            raise HTTPException(status_code=404, detail="User not found")
        return user

    def require_family(self, family_id: int) -> Family:
        family = self.gateway.get_family(family_id)
        if family is None:
            raise HTTPException(status_code=404, detail="Family not found")
        return family

    def require_membership_role(self, name: str) -> Role:
        role = self.rbac.membership_role_by_name(name.strip().lower())
        if role is None:
            raise HTTPException(status_code=400, detail="Unknown or non-assignable role")
        return role
