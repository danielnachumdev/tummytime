from __future__ import annotations

from dataclasses import dataclass
from datetime import date

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from tummytime.db import database
from tummytime.models import Baby, FamilyMembership, User
from tummytime.security import session_codec


def get_db() -> Session:
    yield from database.get_db()


@dataclass
class AuthContext:
    user: User
    membership: FamilyMembership
    family_id: int


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get("tummytime_session")
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    user_id = session_codec.load(token)
    if user_id is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    token = request.cookies.get("tummytime_session")
    if not token:
        return None
    user_id = session_codec.load(token)
    if user_id is None:
        return None
    return db.get(User, user_id)


def auth_ctx(user: User = Depends(current_user), db: Session = Depends(get_db)) -> AuthContext:
    membership = (
        db.query(FamilyMembership).filter(FamilyMembership.user_id == user.id).one_or_none()
    )
    if membership is None:
        raise HTTPException(status_code=400, detail="User has no family")
    return AuthContext(user=user, membership=membership, family_id=membership.family_id)


def require_baby(baby_id: int, ctx: AuthContext, db: Session) -> Baby:
    baby = db.get(Baby, baby_id)
    if baby is None or baby.family_id != ctx.family_id:
        raise HTTPException(status_code=404, detail="Baby not found")
    return baby


def baby_age_days(birth_date: date, on: date | None = None) -> int:
    today = on or date.today()
    return max(0, (today - birth_date).days)
