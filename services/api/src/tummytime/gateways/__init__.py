"""Persistence and external-system gateways."""

from .admin import AdminGateway
from .album_shares import AlbumShareGateway
from .auth import AuthGateway
from .babies import BabyGateway
from .base import BaseGateway
from .care import CareGateway
from .growth import GrowthGateway
from .lupa_oauth import LupaOAuthGateway
from .milestones import MilestoneGateway
from .music import MusicGateway
from .reminders import ReminderGateway
from .routine import RoutineGateway
from .tokens import ApiTokenGateway
from .version_check import GithubReleasesGateway
from .web_push import WebPushGateway

__all__ = [
    "AdminGateway",
    "AlbumShareGateway",
    "ApiTokenGateway",
    "AuthGateway",
    "BabyGateway",
    "BaseGateway",
    "CareGateway",
    "GithubReleasesGateway",
    "GrowthGateway",
    "LupaOAuthGateway",
    "MilestoneGateway",
    "MusicGateway",
    "ReminderGateway",
    "RoutineGateway",
    "WebPushGateway",
]
