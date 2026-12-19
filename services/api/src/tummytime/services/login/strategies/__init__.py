"""Concrete login strategies (one module per sign-in kind)."""

from .password_login import PasswordLoginStrategy

__all__ = ["PasswordLoginStrategy"]
