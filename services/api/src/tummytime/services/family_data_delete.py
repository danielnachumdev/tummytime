from fastapi import HTTPException, Response
from sqlalchemy.orm import Session

from ..auth.deps import AuthContext
from ..auth.rbac.roles import APP_ADMIN_ROLE
from ..db.models import Family, User
from ..gateways.auth import AuthGateway
from ..gateways.family_account import FamilyAccountGateway
from ..gateways.family_purge import FamilyPurgeGateway
from ..schemas import FamilyDataDeleteBody, FamilyDeleteCodeBody, FamilyDeleteCodeOut
from .admin.account_access import AccountAccess
from .admin.family_purge import FamilyPurge
from .auth import AuthService
from .otp import FAMILY_DELETE, OtpChallengeService


class FamilyDataDeleteService:
    """Signed-in family member deletes that family's stored data immediately."""

    def __init__(self, db: Session) -> None:
        self._db = db
        self._auth = AuthGateway(db)
        self._purge_rows = FamilyPurgeGateway(db)
        self._accounts = FamilyAccountGateway(db)
        self._access = AccountAccess(db)
        self._challenges = OtpChallengeService(db)

    def request_code(self, ctx: AuthContext, body: FamilyDeleteCodeBody) -> FamilyDeleteCodeOut:
        family = self._require_family(ctx.family_id)
        self._require_confirm(family, body.confirm_name)
        required = self._challenges.issue(ctx.user, FAMILY_DELETE)
        self._db.commit()
        return FamilyDeleteCodeOut(required=required)

    def delete(self, ctx: AuthContext, body: FamilyDataDeleteBody, response: Response) -> None:
        family = self._require_family(ctx.family_id)
        self._require_confirm(family, body.confirm_name)
        self._require_code(ctx.user, body.code)
        member_ids = self._purge_rows.member_ids(family.id)
        preserve = self._preserved_admin_ids(member_ids)
        FamilyPurge(self._db).purge(family, disable_members=False)
        self._retire_members(member_ids, preserve)
        self._accounts.commit()
        AuthService.clear_session(response)

    def _require_code(self, user: User, code: str | None) -> None:
        if not self._challenges.configured():
            return
        if not code:
            raise HTTPException(status_code=400, detail="Enter the code we sent to your email")
        self._challenges.verify(user, FAMILY_DELETE, code)

    def _require_family(self, family_id: int) -> Family:
        family = self._auth.get_family(family_id)
        if family is None:
            raise HTTPException(status_code=404, detail="Family not found")
        return family

    @staticmethod
    def _require_confirm(family: Family, confirm_name: str) -> None:
        if confirm_name.strip() != family.name.strip():
            raise HTTPException(status_code=400, detail="Type the family name to confirm")

    def _preserved_admin_ids(self, member_ids: list[int]) -> set[int]:
        in_family = self._accounts.enabled_app_admin_ids(member_ids, APP_ADMIN_ROLE)
        if in_family and self._access.enabled_app_admin_count() == len(in_family):
            return set(in_family)
        return set()

    def _retire_members(self, member_ids: list[int], preserve: set[int]) -> None:
        successor = self._accounts.other_enabled_app_admin_id(member_ids, APP_ADMIN_ROLE)
        for user in self._purge_rows.users_by_ids(member_ids):
            self._retire_one(user.id, user, preserve, successor)

    def _retire_one(
        self, user_id: int, user: User, preserve: set[int], successor: int | None
    ) -> None:
        if user_id in preserve:
            self._accounts.keep_account(user)
            return
        if successor is not None:
            self._accounts.reassign_created_invites(user_id, successor)
        elif self._accounts.has_created_invites(user_id):
            self._accounts.keep_account(user)
            return
        self._accounts.delete_user(user_id)
