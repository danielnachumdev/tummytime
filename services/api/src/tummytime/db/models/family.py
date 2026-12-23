from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import (
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .base import Base

if TYPE_CHECKING:
    from .baby import Baby
    from .identity import AuthIdentity
    from .notify import PushSubscription
    from .rbac import ApiToken, UserRole


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(320), unique=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    preferences_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    disabled_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Bumped to invalidate every signed session cookie issued for this user.
    session_epoch: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    registration_status: Mapped[str] = mapped_column(
        String(16), nullable=False, default="pending", server_default="pending"
    )
    # Null for accounts created before sign-up asked for terms acceptance.
    terms_accepted_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    terms_version: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    memberships: Mapped[list["FamilyMembership"]] = relationship(back_populates="user")
    identities: Mapped[list["AuthIdentity"]] = relationship(back_populates="user")
    push_subscriptions: Mapped[list["PushSubscription"]] = relationship(back_populates="user")
    api_tokens: Mapped[list["ApiToken"]] = relationship(back_populates="user")
    user_roles: Mapped[list["UserRole"]] = relationship(back_populates="user")


# Matches the quick-log tiles families already had before the setting existed.
# A missing onboarding_complete key means the family already finished setup.
DEFAULT_FAMILY_PREFERENCES_JSON = (
    '{"quick_actions":["feed_left","feed_right","feed_bottle",'
    '"pee","poop","sleep","wakeup","tummytime"]}'
)
# New families choose quick actions on first sign-in.
NEW_FAMILY_PREFERENCES_JSON = (
    '{"quick_actions":["feed_left","feed_right","feed_bottle",'
    '"pee","poop","sleep","wakeup","tummytime"],"onboarding_complete":false}'
)


class Family(Base):
    __tablename__ = "families"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    preferences_json: Mapped[str] = mapped_column(
        Text,
        nullable=False,
        default=NEW_FAMILY_PREFERENCES_JSON,
        server_default=DEFAULT_FAMILY_PREFERENCES_JSON,
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    memberships: Mapped[list["FamilyMembership"]] = relationship(back_populates="family")
    babies: Mapped[list["Baby"]] = relationship(back_populates="family")
    invites: Mapped[list["FamilyInvite"]] = relationship(back_populates="family")


class FamilyMembership(Base):
    __tablename__ = "family_memberships"
    __table_args__ = (UniqueConstraint("family_id", "user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    family_id: Mapped[int] = mapped_column(ForeignKey("families.id"), nullable=False)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    # Name of a membership-scoped Role (system ``parent`` or a custom role).
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="parent")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    family: Mapped["Family"] = relationship(back_populates="memberships")
    user: Mapped["User"] = relationship(back_populates="memberships")


class FamilyInvite(Base):
    __tablename__ = "family_invites"

    id: Mapped[int] = mapped_column(primary_key=True)
    family_id: Mapped[int] = mapped_column(ForeignKey("families.id"), nullable=False)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    role: Mapped[str] = mapped_column(String(32), nullable=False, default="parent")
    created_by_user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    # Set only while the current token was delivered by email; rotation clears it.
    emailed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    family: Mapped["Family"] = relationship(back_populates="invites")
