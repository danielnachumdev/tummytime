from sqlalchemy import delete, select

from ..db.models import LupaOAuthConnection, LupaOAuthPending
from .base import BaseGateway


class LupaOAuthGateway(BaseGateway[LupaOAuthConnection]):
    model = LupaOAuthConnection

    def connection_for_user(self, user_id: int) -> LupaOAuthConnection | None:
        return self._db.scalar(
            select(LupaOAuthConnection).where(LupaOAuthConnection.user_id == user_id)
        )

    def delete_pendings_for_user(self, user_id: int) -> None:
        self._db.execute(
            delete(LupaOAuthPending).where(LupaOAuthPending.user_id == user_id)
        )

    def pending_for_state(self, state: str) -> LupaOAuthPending | None:
        return self._db.scalar(
            select(LupaOAuthPending).where(LupaOAuthPending.state == state)
        )
