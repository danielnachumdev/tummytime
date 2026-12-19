from abc import ABC, abstractmethod
from collections.abc import Mapping

from ...db.models import User


class LoginStrategy(ABC):
    """Authenticate one login kind and resolve the matching user from the DB."""

    @property
    @abstractmethod
    def strategy_id(self) -> str:
        """Stable discriminator sent by the client and used for registry lookup."""

    @abstractmethod
    def authenticate(self, credentials: Mapping[str, object]) -> User:
        """Validate credentials, verify them against stored identities, return the user."""

    @abstractmethod
    def enroll(self, user: User, credentials: Mapping[str, object]) -> None:
        """Persist this strategy's credentials for a newly created user."""
