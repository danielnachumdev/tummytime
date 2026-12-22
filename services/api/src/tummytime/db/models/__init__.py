"""SQLAlchemy models. Import every mapped class so relationships resolve."""

from .album import AlbumShareLink
from .baby import Baby
from .base import Base
from .beta import BetaAccessRequest
from .care import CareEvent, FeedTimer, Measurement, SleepTimer, TummytimeTimer
from .catalog import RoutineDayCheck, RoutineItem, Tip
from .celebration import BabyCelebration
from .family import Family, FamilyInvite, FamilyMembership, User
from .identity import AuthIdentity
from .lupa import LupaOAuthConnection, LupaOAuthPending
from .milestones import Milestone, MilestoneMedia
from .music import Track
from .notify import Notification, PushSubscription, ReminderRule
from .otp import OtpChallenge
from .pump import PumpSession
from .rbac import ApiToken, Permission, Role, RolePermission, UserRole
from .share import ShareLink

__all__ = [
    "AlbumShareLink",
    "ApiToken",
    "AuthIdentity",
    "Baby",
    "BabyCelebration",
    "Base",
    "BetaAccessRequest",
    "CareEvent",
    "Family",
    "FamilyInvite",
    "FamilyMembership",
    "FeedTimer",
    "LupaOAuthConnection",
    "LupaOAuthPending",
    "Measurement",
    "Milestone",
    "MilestoneMedia",
    "Notification",
    "OtpChallenge",
    "Permission",
    "PumpSession",
    "PushSubscription",
    "ReminderRule",
    "Role",
    "RolePermission",
    "RoutineDayCheck",
    "RoutineItem",
    "ShareLink",
    "SleepTimer",
    "Tip",
    "Track",
    "TummytimeTimer",
    "User",
    "UserRole",
]
