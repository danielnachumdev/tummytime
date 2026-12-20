import secrets
from datetime import UTC, datetime, timedelta

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..auth.security import api_token_hasher
from ..db.models import FamilyInvite
from ..gateways.admin import AdminGateway

INVITE_TTL = timedelta(days=14)


class InviteIssuer:
    """Mint hashed family invite tokens."""

    def __init__(self, db: Session) -> None:
        self._gateway = AdminGateway(db)

    def mint(
        self,
        *,
        family_id: int,
        role: str,
        email: str | None,
        created_by_user_id: int,
    ) -> tuple[FamilyInvite, str]:
        self._reject_existing_email(email)
        raw = secrets.token_urlsafe(32)
        invite = FamilyInvite(
            family_id=family_id,
            token_hash=api_token_hasher.hash(raw),
            email=email,
            role=role,
            created_by_user_id=created_by_user_id,
            expires_at=datetime.now(UTC) + INVITE_TTL,
        )
        return self._gateway.add(invite), raw

    def _reject_existing_email(self, email: str | None) -> None:
        if email and self._gateway.user_id_by_email(email) is not None:
            raise HTTPException(
                status_code=409,
                detail="A user with this email already exists; move them to the family instead",
            )
