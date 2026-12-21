"""Concrete OTP delivery strategies."""

from .email_otp import EmailOtpProvider

__all__ = ["EmailOtpProvider"]
