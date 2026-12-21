"""Issue and check stored one-time codes."""

from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ...db.models import OtpChallenge, User
from ...gateways.otp import OtpChallengeGateway
from ...i18n.locale import UserLocale
from .otp_codes import OtpCodes
from .otp_factory import OtpProviderFactory
from .otp_provider import OtpProvider

EMAIL_CONFIRM = "email_confirm"
FAMILY_DELETE = "family_delete"
_RESEND_SECONDS = 30


class OtpChallengeService:
    """Create a hashed challenge and deliver the code when email is configured."""

    def __init__(self, db: Session, provider: OtpProvider | None = None) -> None:
        self._gateway = OtpChallengeGateway(db)
        self._provider = provider

    def configured(self) -> bool:
        return self._provider_or_none() is not None

    def issue(self, user: User, purpose: str) -> bool:
        provider = self._provider_or_none()
        if provider is None:
            return False
        self._require_resend_gap(user.id, purpose)
        code = OtpCodes.generate()
        self._store(user.id, purpose, code)
        self._deliver(provider, user, code, purpose)
        return True

    def verify(self, user: User, purpose: str, code: str) -> None:
        challenge = self._gateway.latest_open(user.id, purpose)
        if challenge is None or not self._still_valid(challenge, code):
            raise HTTPException(
                status_code=400,
                detail="That code is not valid or has expired. You can send a new one.",
            )
        challenge.consumed_at = datetime.now(UTC)

    def _store(self, user_id: int, purpose: str, code: str) -> None:
        self._gateway.close_open(user_id, purpose)
        self._gateway.add(
            OtpChallenge(
                user_id=user_id,
                purpose=purpose,
                code_hash=OtpCodes.digest(code),
                expires_at=datetime.now(UTC) + timedelta(minutes=OtpCodes.TTL_MINUTES),
            )
        )

    def _require_resend_gap(self, user_id: int, purpose: str) -> None:
        latest = self._gateway.latest_open(user_id, purpose)
        if latest is None or latest.created_at is None:
            return
        created = latest.created_at
        if created.tzinfo is None:
            created = created.replace(tzinfo=UTC)
        if datetime.now(UTC) - created < timedelta(seconds=_RESEND_SECONDS):
            raise HTTPException(
                status_code=429,
                detail="Wait a moment before requesting another code.",
            )

    def _deliver(self, provider: OtpProvider, user: User, code: str, purpose: str) -> None:
        try:
            provider.send(
                to=user.email,
                code=code,
                locale=UserLocale.for_user(user),
                purpose=purpose,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=503,
                detail="The code could not be sent. Try again.",
            ) from exc

    def _provider_or_none(self) -> OtpProvider | None:
        if self._provider is not None:
            return self._provider
        return OtpProviderFactory.build()

    @staticmethod
    def _still_valid(challenge: OtpChallenge, code: str) -> bool:
        expires = challenge.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        if expires < datetime.now(UTC):
            return False
        return OtpCodes.matches(code.strip(), challenge.code_hash)
