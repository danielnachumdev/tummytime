"""Hold a new email registration until the person confirms the code."""

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..db.models import User
from .otp import EMAIL_CONFIRM, OtpChallengeService

PENDING = "pending"
COMPLETED = "completed"


class EmailConfirmationService:
    """Start, resend, and finish email confirmation for a signed-in account."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._challenges = OtpChallengeService(db)

    def begin(self, user: User) -> None:
        if not self._challenges.configured():
            user.registration_status = COMPLETED
            return
        user.registration_status = PENDING
        self._db.flush()
        self._issue_or_rollback(user)

    def mark_proven(self, user: User) -> None:
        user.registration_status = COMPLETED

    def confirm(self, user: User, code: str) -> User:
        if user.registration_status == COMPLETED:
            return user
        self._challenges.verify(user, EMAIL_CONFIRM, code)
        user.registration_status = COMPLETED
        self._db.commit()
        return user

    def resend(self, user: User) -> dict[str, str]:
        if user.registration_status != PENDING:
            raise HTTPException(status_code=400, detail="This email is already confirmed.")
        if not self._challenges.issue(user, EMAIL_CONFIRM):
            user.registration_status = COMPLETED
            self._db.commit()
            return {"status": "completed"}
        self._db.commit()
        return {"status": "sent"}

    def _issue_or_rollback(self, user: User) -> None:
        try:
            issued = self._challenges.issue(user, EMAIL_CONFIRM)
        except HTTPException:
            self._db.rollback()
            raise
        if not issued:
            user.registration_status = COMPLETED
