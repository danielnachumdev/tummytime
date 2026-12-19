from datetime import UTC, datetime

from fastapi import Request
from sqlalchemy.orm import Session

from ..gateways.auth import AuthGateway
from ..gateways.tokens import ApiTokenGateway
from ..seed.rbac_seeder import rbac_seeder
from .principal import Principal
from .security import api_token_hasher, session_codec


class AuthResolver:
    """Resolve the signed-in principal from a session cookie or Bearer token."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._auth = AuthGateway(db)
        self._tokens = ApiTokenGateway(db)

    def ensure_rbac(self) -> None:
        if not self._auth.has_any_role() or not self._auth.has_parent_role():
            rbac_seeder.seed(self._db)

    def resolve(self, request: Request) -> Principal | None:
        bearer = self._from_bearer(request)
        if bearer is not None:
            return bearer
        return self._from_session(request)

    def _from_session(self, request: Request) -> Principal | None:
        token = request.cookies.get("tummytime_session")
        if not token:
            return None
        claims = session_codec.load(token)
        if claims is None:
            return None
        user_id, epoch = claims
        user = self._auth.get_user(user_id)
        if user is None or user.session_epoch != epoch or user.disabled_at is not None:
            return None
        return Principal(user=user, token=None)

    def _from_bearer(self, request: Request) -> Principal | None:
        auth = request.headers.get("Authorization")
        if not auth or not auth.lower().startswith("bearer "):
            return None
        raw = auth[7:].strip()
        if not raw:
            return None
        token = self._tokens.active_by_hash(api_token_hasher.hash(raw))
        if token is None:
            return None
        user = self._auth.get_user(token.user_id)
        if user is None or user.disabled_at is not None:
            return None
        token.last_used_at = datetime.now(UTC)
        self._tokens.commit_refresh(token)
        self._auth.refresh(user)
        return Principal(user=user, token=token)
