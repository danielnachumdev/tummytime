from fastapi import HTTPException
from sqlalchemy.orm import Session

from .login_strategy import LoginStrategy
from .strategies.password_login import PasswordLoginStrategy


class LoginRegistry:
    """Maps strategy id to a login strategy. New kinds register here."""

    def __init__(self, db: Session) -> None:
        self._items: dict[str, LoginStrategy] = {}
        self.register(PasswordLoginStrategy(db))

    def register(self, strategy: LoginStrategy) -> None:
        strategy_id = strategy.strategy_id
        if strategy_id in self._items:
            raise ValueError(f"duplicate login strategy '{strategy_id}'")
        self._items[strategy_id] = strategy

    def get(self, strategy_id: str) -> LoginStrategy:
        strategy = self._items.get(strategy_id)
        if strategy is None:
            raise HTTPException(status_code=400, detail="Unknown login strategy")
        return strategy

    def strategy_ids(self) -> list[str]:
        return list(self._items)
