from __future__ import annotations

import json
from datetime import UTC, datetime

from fastapi import HTTPException, Response
from sqlalchemy.orm import Session

from tummytime.admin.account_access import set_user_app_admin
from tummytime.auth.gateway import AuthGateway
from tummytime.auth.principal import Principal
from tummytime.auth.rbac.rbac_gateway import RbacGateway
from tummytime.auth.rbac.rbac_service import RbacService
from tummytime.care_nudges import collect_active_nudges, nudge_prefs
from tummytime.config import get_settings
from tummytime.models import Family, FamilyInvite, FamilyMembership, User
from tummytime.notification_copy import UserLocale
from tummytime.reminder_engine import ensure_default_rules
from tummytime.schemas import (
    AcceptInviteBody,
    CareNudgeOut,
    CareNudgesOut,
    InvitePreviewOut,
    LoginBody,
    PreferencesPatch,
    RegisterBody,
    RegistrationOpenOut,
    UserOut,
    UserPreferences,
)
from tummytime.security import api_token_hasher, hash_password, session_codec, verify_password
from tummytime.seed import rbac_seeder
from tummytime.seed.rbac_seeder import APP_ADMIN_PERMISSION, DEFAULT_MEMBERSHIP_ROLE


class AuthService:
    def __init__(self, db: Session) -> None:
        self._db = db
        self._gateway = AuthGateway(db)

    def registration_open(self) -> RegistrationOpenOut:
        return RegistrationOpenOut(open=self._is_registration_open())

    def register(self, body: RegisterBody, response: Response) -> UserOut:
        if not self._is_registration_open():
            raise HTTPException(
                status_code=403,
                detail="Registration is invite-only. Use an invite link to join.",
            )
        email = body.email.lower().strip()
        if self._gateway.get_user_by_email(email):
            raise HTTPException(status_code=409, detail="Email already registered")
        user = User(
            email=email,
            display_name=body.display_name.strip(),
            password_hash=hash_password(body.password),
            preferences_json='{"locale":"he","theme":"light"}',
        )
        self._gateway.add(user)
        self._gateway.flush()
        family = Family(name=body.family_name.strip())
        self._gateway.add(family)
        self._gateway.flush()
        self._gateway.add(
            FamilyMembership(
                family_id=family.id, user_id=user.id, role=DEFAULT_MEMBERSHIP_ROLE
            )
        )
        self._ensure_rbac()
        set_user_app_admin(self._db, user.id, enabled=True)
        self._gateway.commit()
        ensure_default_rules(self._db, family.id)
        self.set_session(response, user)
        return self.user_out(user)

    def login(self, body: LoginBody, response: Response) -> UserOut:
        email = body.email.lower().strip()
        user = self._gateway.get_user_by_email(email)
        if user is None or not verify_password(body.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid credentials")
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
        ):
            value = getattr(body, key)
            if value is not None:
                prefs[key] = value
        user.preferences_json = json.dumps(prefs)
        self._gateway.commit()
        return self.user_out(user)

    def list_nudges(self, user: User) -> CareNudgesOut:
        prefs = nudge_prefs(user)
        if not prefs["nudges_enabled"] or not prefs["nudges_in_app"]:
            return CareNudgesOut(nudges=[])
        membership = self._gateway.membership_for_user(user.id)
        if membership is None:
            return CareNudgesOut(nudges=[])
        active = collect_active_nudges(
            self._db,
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
        if self._gateway.get_user_by_email(email):
            raise HTTPException(status_code=409, detail="Email already registered")
        user = User(
            email=email,
            display_name=body.display_name.strip(),
            password_hash=hash_password(body.password),
            preferences_json='{"locale":"he","theme":"light"}',
        )
        self._gateway.add(user)
        self._gateway.flush()
        role = RbacGateway(self._db).membership_role_by_name(invite.role)
        self._gateway.add(
            FamilyMembership(
                family_id=invite.family_id,
                user_id=user.id,
                role=role.name if role else DEFAULT_MEMBERSHIP_ROLE,
            )
        )
        invite.accepted_at = datetime.now(UTC)
        self._gateway.commit()
        self.set_session(response, user)
        return self.user_out(user)

    def user_out(self, user: User, *, principal: Principal | None = None) -> UserOut:
        membership = self._gateway.membership_for_user(user.id)
        family = (
            self._gateway.get_family(membership.family_id) if membership else None
        )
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

    def _is_registration_open(self) -> bool:
        return self._gateway.user_count() == 0

    def _ensure_rbac(self) -> None:
        if not self._gateway.has_any_role() or not self._gateway.has_parent_role():
            rbac_seeder.seed(self._db)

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
        return UserPreferences.model_validate(raw)
