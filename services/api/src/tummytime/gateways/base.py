from typing import ClassVar

from sqlalchemy.orm import Session

from ..db.models import Base


class BaseGateway[ModelT: Base]:
    """SQLAlchemy session gateway bound to a primary mapped model."""

    model: ClassVar[type[ModelT]]

    def __init__(self, db: Session) -> None:
        self._db = db

    def get(self, ident: int) -> ModelT | None:
        return self._db.get(self.model, ident)

    def add[EntityT: Base](self, obj: EntityT) -> EntityT:
        self._db.add(obj)
        self._db.flush()
        return obj

    def delete(self, obj: Base) -> None:
        self._db.delete(obj)

    def flush(self) -> None:
        self._db.flush()

    def commit(self) -> None:
        self._db.commit()

    def refresh[EntityT: Base](self, obj: EntityT) -> EntityT:
        self._db.refresh(obj)
        return obj

    def commit_refresh[EntityT: Base](self, obj: EntityT) -> EntityT:
        self.commit()
        return self.refresh(obj)
