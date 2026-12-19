"""Direct DB seed for a second family when public register is closed."""

from sqlalchemy import select

from tummytime.auth.security import hash_password
from tummytime.db.models import Family, FamilyMembership, Role, User
from tummytime.db.session import database
from tummytime.seed.rbac_seeder import rbac_seeder
from tummytime.services.admin.account_access import AccountAccess
from tummytime.services.reminders.engine import ReminderEngine


class AdditionalFamilySeeder:
    """Insert another family + member without going through /auth/register."""

    def seed(
        self,
        *,
        email: str,
        password: str,
        display_name: str,
        family_name: str,
        role: str = "parent",
        is_app_admin: bool = False,
    ) -> None:
        db = database.SessionLocal()
        try:
            self._ensure_roles(db)
            user = self._add_user(db, email=email, password=password, display_name=display_name)
            family = Family(name=family_name.strip())
            db.add(family)
            db.flush()
            db.add(FamilyMembership(family_id=family.id, user_id=user.id, role=role))
            if is_app_admin:
                AccountAccess(db).set_user_app_admin(user.id, enabled=True)
            db.commit()
            ReminderEngine(db).ensure_default_rules(family.id)
        finally:
            db.close()

    def _ensure_roles(self, db) -> None:
        if (
            db.scalar(select(Role.id).limit(1)) is None
            or db.scalar(select(Role.id).where(Role.name == "parent").limit(1)) is None
        ):
            rbac_seeder.seed(db)

    def _add_user(self, db, *, email: str, password: str, display_name: str) -> User:
        user = User(
            email=email.lower().strip(),
            display_name=display_name.strip(),
            password_hash=hash_password(password),
            preferences_json='{"locale":"he","theme":"light"}',
        )
        db.add(user)
        db.flush()
        return user
