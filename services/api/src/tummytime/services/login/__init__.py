"""Login strategies — authenticate credentials and resolve the user."""

from .login_registry import LoginRegistry
from .login_strategy import LoginStrategy
from .strategies.password_login import PasswordLoginStrategy

__all__ = ["LoginRegistry", "LoginStrategy", "PasswordLoginStrategy"]
