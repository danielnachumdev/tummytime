"""Shared test helpers. Keep demo emails on *@example.com."""

from __future__ import annotations

from fastapi.testclient import TestClient

from tummytime.models import Family, FamilyMembership, User
from tummytime.reminder_engine import ensure_default_rules
from tummytime.security import hash_password


def seed_additional_family(
    *,
    email: str,
    password: str,
    display_name: str,
    family_name: str,
    role: str = "parent",
    is_app_admin: bool = False,
) -> None:
    """Insert another family + member when public /auth/register is closed."""
    from tummytime.db import database

    db = database.SessionLocal()
    try:
        user = User(
            email=email.lower().strip(),
            display_name=display_name.strip(),
            password_hash=hash_password(password),
            preferences_json='{"locale":"he","theme":"light"}',
            is_app_admin=is_app_admin,
        )
        db.add(user)
        db.flush()
        family = Family(name=family_name.strip())
        db.add(family)
        db.flush()
        db.add(
            FamilyMembership(family_id=family.id, user_id=user.id, role=role)
        )
        db.commit()
        ensure_default_rules(db, family.id)
    finally:
        db.close()


def login_as(
    client: TestClient,
    *,
    email: str,
    password: str,
) -> None:
    res = client.post(
        "/api/auth/login",
        json={"email": email, "password": password},
    )
    assert res.status_code == 200, res.text


def create_invite(
    client: TestClient,
    *,
    email: str | None = None,
    role: str = "parent",
    family_id: int | None = None,
) -> dict:
    """App-admin invite into `family_id` (default: the signed-in admin's family)."""
    if family_id is None:
        family_id = client.get("/api/auth/me").json()["family_id"]
    res = client.post(
        "/api/admin/invites",
        json={"family_id": family_id, "role": role, "email": email},
    )
    assert res.status_code == 201, res.text
    return res.json()
