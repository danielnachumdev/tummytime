from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from tummytime.auth.rbac.rbac_gateway import MEMBERSHIP_ROLES
from tummytime.deps import AuthContext, get_db, require_perm
from tummytime.models import FamilyInvite, FamilyMembership, User
from tummytime.schemas import FamilyInviteAdminOut, FamilyMemberOut, FamilyMemberRolePatch

CanAdminUsers = Annotated[AuthContext, Depends(require_perm("users:admin"))]

router = APIRouter(prefix="/api/admin", tags=["admin"])

_ADMIN_ROLE = "admin"


def _member_out(membership: FamilyMembership, user: User) -> FamilyMemberOut:
    return FamilyMemberOut(
        membership_id=membership.id,
        user_id=user.id,
        email=user.email,
        display_name=user.display_name,
        role=membership.role,
        created_at=membership.created_at,
    )


def _invite_out(invite: FamilyInvite) -> FamilyInviteAdminOut:
    return FamilyInviteAdminOut(
        id=invite.id,
        email=invite.email,
        email_bound=invite.email is not None,
        expires_at=invite.expires_at,
        accepted_at=invite.accepted_at,
        created_at=invite.created_at,
        created_by_user_id=invite.created_by_user_id,
    )


def _family_memberships(db: Session, family_id: int) -> list[FamilyMembership]:
    return (
        db.query(FamilyMembership)
        .filter(FamilyMembership.family_id == family_id)
        .order_by(FamilyMembership.created_at.asc())
        .all()
    )


def _admin_count(memberships: list[FamilyMembership]) -> int:
    return sum(1 for m in memberships if m.role in {_ADMIN_ROLE, "owner"})


def _require_family_membership(
    db: Session, family_id: int, membership_id: int
) -> FamilyMembership:
    membership = db.get(FamilyMembership, membership_id)
    if membership is None or membership.family_id != family_id:
        raise HTTPException(status_code=404, detail="Member not found")
    return membership


@router.get("/members", response_model=list[FamilyMemberOut])
def list_members(
    ctx: CanAdminUsers,
    db: Session = Depends(get_db),
) -> list[FamilyMemberOut]:
    rows: list[FamilyMemberOut] = []
    for membership in _family_memberships(db, ctx.family_id):
        user = db.get(User, membership.user_id)
        if user is None:
            continue
        rows.append(_member_out(membership, user))
    return rows


@router.patch("/members/{membership_id}", response_model=FamilyMemberOut)
def update_member_role(
    membership_id: int,
    body: FamilyMemberRolePatch,
    ctx: CanAdminUsers,
    db: Session = Depends(get_db),
) -> FamilyMemberOut:
    if body.role not in MEMBERSHIP_ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")
    membership = _require_family_membership(db, ctx.family_id, membership_id)
    user = db.get(User, membership.user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="Member not found")

    if membership.role == body.role:
        return _member_out(membership, user)

    members = _family_memberships(db, ctx.family_id)
    if (
        membership.role in {_ADMIN_ROLE, "owner"}
        and body.role != _ADMIN_ROLE
        and _admin_count(members) <= 1
    ):
        raise HTTPException(
            status_code=409,
            detail="Cannot demote the last family administrator",
        )

    membership.role = body.role
    db.commit()
    db.refresh(membership)
    return _member_out(membership, user)


@router.delete("/members/{membership_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_member(
    membership_id: int,
    ctx: CanAdminUsers,
    db: Session = Depends(get_db),
) -> None:
    membership = _require_family_membership(db, ctx.family_id, membership_id)
    if membership.user_id == ctx.user.id:
        raise HTTPException(status_code=409, detail="Cannot remove yourself")

    members = _family_memberships(db, ctx.family_id)
    if membership.role in {_ADMIN_ROLE, "owner"} and _admin_count(members) <= 1:
        raise HTTPException(
            status_code=409,
            detail="Cannot remove the last family administrator",
        )

    db.delete(membership)
    db.commit()


@router.get("/invites", response_model=list[FamilyInviteAdminOut])
def list_invites(
    ctx: CanAdminUsers,
    db: Session = Depends(get_db),
) -> list[FamilyInviteAdminOut]:
    invites = (
        db.query(FamilyInvite)
        .filter(FamilyInvite.family_id == ctx.family_id)
        .order_by(FamilyInvite.created_at.desc())
        .all()
    )
    return [_invite_out(inv) for inv in invites]


@router.delete("/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
def revoke_invite(
    invite_id: int,
    ctx: CanAdminUsers,
    db: Session = Depends(get_db),
) -> None:
    invite = db.get(FamilyInvite, invite_id)
    if invite is None or invite.family_id != ctx.family_id:
        raise HTTPException(status_code=404, detail="Invite not found")
    if invite.accepted_at is not None:
        raise HTTPException(status_code=409, detail="Invite already accepted")
    db.delete(invite)
    db.commit()


@router.get("/roles")
def list_membership_roles(
    ctx: CanAdminUsers,
) -> list[dict[str, str]]:
    """Fixed family membership roles assignable by admins."""
    _ = ctx
    descriptions: dict[Literal["admin", "parent"], str] = {
        "admin": "Full family access including member administration",
        "parent": "Care access without member administration",
    }
    return [
        {"name": name, "description": descriptions[name]} for name in MEMBERSHIP_ROLES
    ]
