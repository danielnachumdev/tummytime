import json
from datetime import UTC, datetime

from fastapi import HTTPException, Response
from sqlalchemy.orm import Session

from ..auth.principal import Principal
from ..auth.rbac.permissions import APP_ADMIN_PERMISSION
from ..auth.rbac.rbac_service import RbacService
from ..auth.rbac.roles import DEFAULT_MEMBERSHIP_ROLE
from ..auth.security import api_token_hasher, session_codec
from ..config import get_settings
from ..db.models import Family, FamilyInvite, FamilyMembership, User
from ..gateways.auth import AuthGateway
from ..gateways.rbac import RbacGateway
from ..i18n.locale import UserLocale
from ..schemas import (
    AcceptInviteBody,
    CareNudgeOut,
    CareNudgesOut,
    InvitePreviewOut,
    LoginBody,
    LoginStrategiesOut,
    LoginStrategyOut,
    PreferencesPatch,
    RegisterBody,
    RegistrationOpenOut,
    UserOut,
    UserPreferences,
)
from ..seed.rbac_seeder import rbac_seeder
from ..terms import TERMS_VERSION
from ..utils.user_timezone import (
    detected_timezone,
    effective_timezone_name,
    timezone_mode,
    timezone_override,
    validate_iana,
)
from .admin.account_access import AccountAccess
from .care_nudges.prefs import CareNudgePrefs
from .care_nudges.service import CareNudgeService
from .email_confirmation import EmailConfirmationService
from .login.login_registry import LoginRegistry
from .reminders.engine import ReminderEngine


class AuthService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = AuthGateway(db)

    def registration_open(self) -> RegistrationOpenOut:
        return RegistrationOpenOut(open=self._is_registration_open())

    def login_strategies(self) -> LoginStrategiesOut:
        ids = LoginRegistry(self._db).strategy_ids()
        return LoginStrategiesOut(strategies=[LoginStrategyOut(id=item) for item in ids])

    def register(self, body: RegisterBody, response: Response) -> UserOut:
        if not self._is_registration_open():
            raise HTTPException(
                status_code=403,
                detail="Use an invite link to join, or request a family space.",
            )
        email = body.email.lower().strip()
        user = self._create_user(email, body.display_name)
        self._enroll(user, body.strategy, {"email": email, "password": body.password})
        family = Family(name=body.family_name.strip())
        self._gateway.add(family)
        self._gateway.add(
            FamilyMembership(family_id=family.id, user_id=user.id, role=DEFAULT_MEMBERSHIP_ROLE)
        )
        self._ensure_rbac()
        AccountAccess(self._db).set_user_app_admin(user.id, enabled=True)
        EmailConfirmationService(self._db).begin(user)
        self._gateway.commit()
        ReminderEngine(self._db).ensure_default_rules(family.id)
        self.set_session(response, user)
        return self.user_out(user)

    def login(self, body: LoginBody, response: Response) -> UserOut:
        user = LoginRegistry(self._db).get(body.strategy).authenticate(body.credentials)
        if user.disabled_at is not None:
            raise HTTPException(status_code=403, detail="Account disabled")
        self.set_session(response, user)
        return self.user_out(user)

    def logout(self, response: Response) -> dict[str, str]:
        self.clear_session(response)
        return {"status": "ok"}

    def me(self, principal: Principal | None) -> UserOut | None:
        if principal is None:
            return None
        return self.user_out(principal.user, principal=principal)

    def patch_preferences(self, user: User, body: PreferencesPatch) -> UserOut:
        prefs = self._prefs(user).model_dump()
        if body.theme is not None:
            prefs["theme"] = body.theme
        if body.locale is not None:
            prefs["locale"] = body.locale
        if body.activity_updates is not None:
            prefs["activity_updates"] = body.activity_updates
        for key in (
            "nudges_enabled",
            "nudges_push",
            "nudges_in_app",
            "nudge_feed_gap",
            "nudge_diaper_gap",
            "nudge_measurement_gap",
            "settings_advanced",
            "welcome_seen",
        ):
            value = getattr(body, key)
            if value is not None:
                prefs[key] = value
        fields = body.model_fields_set
        if "timezone_mode" in fields and body.timezone_mode is not None:
            prefs["timezone_mode"] = body.timezone_mode
        if "timezone" in fields:
            prefs["timezone"] = None if body.timezone is None else validate_iana(body.timezone)
        if "detected_timezone" in fields and body.detected_timezone is not None:
            prefs["detected_timezone"] = validate_iana(body.detected_timezone)
        mode = prefs.get("timezone_mode") or "auto"
        if mode == "manual" and not prefs.get("timezone"):
            raise HTTPException(status_code=422, detail="Choose a time zone")
        user.preferences_json = json.dumps(prefs)
        self._gateway.commit()
        return self.user_out(user)

    def list_nudges(self, user: User) -> CareNudgesOut:
        nudges = CareNudgeService(self._db)
        prefs = CareNudgePrefs.public(user)
        if not prefs["nudges_enabled"] or not prefs["nudges_in_app"]:
            return CareNudgesOut(nudges=[])
        membership = self._gateway.membership_for_user(user.id)
        if membership is None:
            return CareNudgesOut(nudges=[])
        active = nudges.collect_active(
            family_id=membership.family_id,
            prefs=prefs,
            locale=UserLocale.for_user(user),
        )
        return CareNudgesOut(
            nudges=[
                CareNudgeOut(
                    key=n.key,
                    kind=n.kind,
                    baby_id=n.baby_id,
                    baby_name=n.baby_name,
                    title=n.title,
                    body=n.body,
                    url=n.url,
                )
                for n in active
            ]
        )

    def preview_invite(self, token: str) -> InvitePreviewOut:
        invite = self._usable_invite(token)
        family = self._gateway.get_family(invite.family_id)
        return InvitePreviewOut(
            valid=True,
            email=invite.email,
            email_bound=invite.email is not None,
            expires_at=invite.expires_at,
            family_name=family.name if family else None,
        )

    def accept_invite(self, body: AcceptInviteBody, response: Response) -> UserOut:
        invite = self._usable_invite(body.token)
        self._ensure_rbac()
        email = body.email.lower().strip()
        if invite.email is not None and invite.email != email:
            raise HTTPException(status_code=400, detail="Email must match the invitation")
        user = self._create_user(email, body.display_name, welcome_seen=False)
        self._enroll(user, body.strategy, {"email": email, "password": body.password})
        role = RbacGateway(self._db).membership_role_by_name(invite.role)
        self._gateway.add(
            FamilyMembership(
                family_id=invite.family_id,
                user_id=user.id,
                role=role.name if role else DEFAULT_MEMBERSHIP_ROLE,
            )
        )
        invite.accepted_at = datetime.now(UTC)
        confirmation = EmailConfirmationService(self._db)
        if self._email_proven_by(invite, email):
            confirmation.mark_proven(user)
        else:
            confirmation.begin(user)
        self._gateway.commit()
        self.set_session(response, user)
        return self.user_out(user)

    def user_out(self, user: User, *, principal: Principal | None = None) -> UserOut:
        membership = self._gateway.membership_for_user(user.id)
        family = self._gateway.get_family(membership.family_id) if membership else None
        self._ensure_rbac()
        auth_principal = principal or Principal(user=user, token=None)
        permissions = sorted(RbacService(self._db).permissions_for_principal(auth_principal))
        return UserOut(
            id=user.id,
            email=user.email,
            display_name=user.display_name,
            family_id=membership.family_id if membership else None,
            family_name=family.name if family else None,
            role=membership.role if membership else None,
            registration_status=user.registration_status,
            preferences=self._prefs(user),
            permissions=permissions,
            is_app_admin=APP_ADMIN_PERMISSION in permissions,
        )

    @staticmethod
    def set_session(response: Response, user: User) -> None:
        settings = get_settings()
        response.set_cookie(
            key=settings.session_cookie,
            value=session_codec.dump(user.id, user.session_epoch),
            httponly=True,
            secure=settings.session_cookie_secure,
            samesite="lax",
            max_age=settings.session_max_age_seconds,
            path="/",
        )

    @staticmethod
    def clear_session(response: Response) -> None:
        settings = get_settings()
        response.delete_cookie(
            settings.session_cookie,
            path="/",
            secure=settings.session_cookie_secure,
        )

    def _create_user(
        self, email: str, display_name: str, *, welcome_seen: bool | None = None
    ) -> User:
        if self._gateway.get_user_by_email(email):
            raise HTTPException(status_code=409, detail="Email already registered")
        prefs: dict[str, object] = {"locale": "he", "theme": "light"}
        if welcome_seen is not None:
            prefs["welcome_seen"] = welcome_seen
        user = User(
            email=email,
            display_name=display_name.strip(),
            preferences_json=json.dumps(prefs, separators=(",", ":")),
            registration_status="pending",
            terms_accepted_at=datetime.now(UTC),
            terms_version=TERMS_VERSION,
        )
        return self._gateway.add(user)

    def _enroll(self, user: User, strategy_id: str, credentials: dict[str, str]) -> None:
        LoginRegistry(self._db).get(strategy_id).enroll(user, credentials)

    def _is_registration_open(self) -> bool:
        return self._gateway.user_count() == 0

    def _ensure_rbac(self) -> None:
        if not self._gateway.has_any_role() or not self._gateway.has_parent_role():
            rbac_seeder.seed(self._db)

    @staticmethod
    def _email_proven_by(invite: FamilyInvite, email: str) -> bool:
        """Opening a link that was emailed to the bound address proves that inbox."""
        return invite.email is not None and invite.email == email and invite.emailed_at is not None

    def _usable_invite(self, raw_token: str) -> FamilyInvite:
        invite = self._gateway.invite_by_token_hash(api_token_hasher.hash(raw_token))
        if invite is None:
            raise HTTPException(status_code=404, detail="Invite not found")
        if invite.accepted_at is not None:
            raise HTTPException(status_code=410, detail="Invite already used")
        expires = invite.expires_at
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=UTC)
        if expires <= datetime.now(UTC):
            raise HTTPException(status_code=410, detail="Invite expired")
        return invite

    @staticmethod
    def _prefs(user: User) -> UserPreferences:
        try:
            data = json.loads(user.preferences_json or "{}")
            raw = data if isinstance(data, dict) else {}
        except json.JSONDecodeError:
            raw = {}
        prefs = UserPreferences.model_validate(raw)
        prefs.timezone_mode = timezone_mode(user)
        prefs.timezone = timezone_override(user)
        prefs.detected_timezone = detected_timezone(user)
        prefs.effective_timezone = effective_timezone_name(user)
        return prefs
