"""Backend locale resolution and localized copy."""

from .locale import UserLocale
from .notification_copy import NotificationCopy
from .otp_email_copy import OtpEmailCopy

__all__ = ["NotificationCopy", "OtpEmailCopy", "UserLocale"]
