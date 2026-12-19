from sqlalchemy import select

from ..db.models import ApiToken, Role
from .base import BaseGateway


class ApiTokenGateway(BaseGateway[ApiToken]):
    model = ApiToken

    def get_role(self, role_id: int) -> Role | None:
        return self._db.get(Role, role_id)

    def list_by_user_id(self, user_id: int, *, include_revoked: bool = False) -> list[ApiToken]:
        stmt = select(ApiToken).where(ApiToken.user_id == user_id)
        if not include_revoked:
            stmt = stmt.where(ApiToken.revoked_at.is_(None))
        stmt = stmt.order_by(ApiToken.created_at.desc(), ApiToken.id.desc())
        return list(self._db.scalars(stmt).all())

    def list_roles(self) -> list[Role]:
        return list(self._db.scalars(select(Role).order_by(Role.name.asc())).all())

    def active_by_hash(self, token_hash: str) -> ApiToken | None:
        return self._db.scalar(
            select(ApiToken).where(
                ApiToken.token_hash == token_hash,
                ApiToken.revoked_at.is_(None),
            )
        )
