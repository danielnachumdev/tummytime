from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from tummytime.config import get_settings


class Base(DeclarativeBase):
    pass


class Database:
    def __init__(self) -> None:
        self.engine: Engine
        self.SessionLocal: sessionmaker[Session]
        self.rebind()

    def rebind(self) -> None:
        previous = getattr(self, "engine", None)
        if previous is not None:
            previous.dispose()
        self.engine = self._make_engine()
        self.SessionLocal = sessionmaker(
            bind=self.engine,
            autoflush=False,
            autocommit=False,
            future=True,
        )

    def session(self) -> Session:
        return self.SessionLocal()

    def get_db(self) -> Generator[Session, None, None]:
        db = self.session()
        try:
            yield db
        finally:
            db.close()

    def _make_engine(self) -> Engine:
        settings = get_settings()
        connect_args = {}
        if settings.database_url.startswith("sqlite"):
            connect_args["check_same_thread"] = False
        engine = create_engine(
            settings.database_url,
            connect_args=connect_args,
            future=True,
            pool_size=settings.db_pool_size,
            max_overflow=settings.db_pool_max_overflow,
            pool_timeout=settings.db_pool_timeout_seconds,
            pool_recycle=settings.db_pool_recycle_seconds,
            pool_pre_ping=True,
        )
        if settings.database_url.startswith("sqlite"):

            @event.listens_for(engine, "connect")
            def _sqlite_pragma(dbapi_conn, _connection_record) -> None:
                cursor = dbapi_conn.cursor()
                cursor.execute("PRAGMA foreign_keys=ON")
                cursor.close()

        return engine


database = Database()
