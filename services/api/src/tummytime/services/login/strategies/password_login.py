from collections.abc import Mapping

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ....auth.security import hash_password, verify_password
from ....db.models import AuthIdentity, User
from ....gateways.auth import AuthGateway
from ..login_strategy import LoginStrategy

STRATEGY_ID = "password"
_MIN_PASSWORD = 8
_MAX_PASSWORD = 200


class PasswordLoginStrategy(LoginStrategy):
    """Email + password. Subject is the normalized account email."""

    def __init__(self, db: Session) -> None:
        self._gateway = AuthGateway(db)

    @property
    def strategy_id(self) -> str:
        return STRATEGY_ID

    def authenticate(self, credentials: Mapping[str, object]) -> User:
        email, password = self._login_credentials(credentials)
        identity = self._gateway.get_identity(STRATEGY_ID, email)
        if identity is None or identity.secret_hash is None:
            raise HTTPException(status_code=401, detail="Invalid credentials")
        if not verify_password(password, identity.secret_hash):
            raise HTTPException(status_code=401, detail="Invalid credentials")
        user = self._gateway.get_user(identity.user_id)
        if user is None:
            raise HTTPException(status_code=401, detail="Invalid credentials")
        return user

    def enroll(self, user: User, credentials: Mapping[str, object]) -> None:
        email, password = self._enroll_credentials(credentials)
        if self._gateway.get_identity(STRATEGY_ID, email) is not None:
            raise HTTPException(status_code=409, detail="Email already registered")
        self._gateway.add(
            AuthIdentity(
                user_id=user.id,
                provider=STRATEGY_ID,
                subject=email,
                secret_hash=hash_password(password),
                email=email,
            )
        )

    def _login_credentials(self, credentials: Mapping[str, object]) -> tuple[str, str]:
        email = self._email(credentials)
        password = credentials.get("password")
        if not isinstance(password, str) or password == "":
            raise HTTPException(status_code=422, detail="Password is required")
        return email, password

    def _enroll_credentials(self, credentials: Mapping[str, object]) -> tuple[str, str]:
        email, password = self._login_credentials(credentials)
        if len(password) < _MIN_PASSWORD or len(password) > _MAX_PASSWORD:
            raise HTTPException(status_code=422, detail="Password must be 8 to 200 characters")
        return email, password

    @staticmethod
    def _email(credentials: Mapping[str, object]) -> str:
        raw = credentials.get("email")
        if not isinstance(raw, str) or "@" not in raw:
            raise HTTPException(status_code=422, detail="A valid email is required")
        email = raw.lower().strip()
        if not email:
            raise HTTPException(status_code=422, detail="A valid email is required")
        return email
