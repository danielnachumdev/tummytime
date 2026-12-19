"""SQLAlchemy models. Import every mapped class so relationships resolve."""

from .album import AlbumShareLink
from .baby import Baby
from .base import Base
from .care import CareEvent, Measurement, TummytimeTimer
from .catalog import RoutineDayCheck, RoutineItem, Tip
from .family import Family, FamilyInvite, FamilyMembership, User
from .identity import AuthIdentity
from .lupa import LupaOAuthConnection, LupaOAuthPending
from .milestones import Milestone, MilestoneMedia
from .music import Track
from .notify import Notification, PushSubscription, ReminderRule
from .rbac import ApiToken, Permission, Role, RolePermission, UserRole

__all__ = [
    "AlbumShareLink",
    "ApiToken",
    "AuthIdentity",
    "Baby",
    "Base",
    "CareEvent",
    "Family",
    "FamilyInvite",
    "FamilyMembership",
    "LupaOAuthConnection",
    "LupaOAuthPending",
    "Measurement",
    "Milestone",
    "MilestoneMedia",
    "Notification",
    "Permission",
    "PushSubscription",
    "ReminderRule",
    "Role",
    "RolePermission",
    "RoutineDayCheck",
    "RoutineItem",
    "Tip",
    "Track",
    "TummytimeTimer",
    "User",
    "UserRole",
]
