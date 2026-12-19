"""Process-local empty SQLite schema cloned for each API test boot."""

import logging
import os
import tempfile
from pathlib import Path

from alembic.config import Config

from alembic import command

_ENV_KEYS = ("DATABASE_URL", "MEDIA_LOCAL_ROOT", "TOKEN_PEPPER")


class MigratedSqliteTemplate:
    """Migrate once per worker, then copy bytes into each test database path."""

    _payload: bytes | None = None

    def materialize(self, dest: Path) -> None:
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(self._cached_payload())

    def _cached_payload(self) -> bytes:
        if self._payload is None:
            MigratedSqliteTemplate._payload = self._build_payload()
        return self._payload

    def _build_payload(self) -> bytes:
        root = Path(tempfile.mkdtemp(prefix="tummytime-schema-"))
        db_path = root / "template.db"
        previous = {key: os.environ.get(key) for key in _ENV_KEYS}
        try:
            self._bind_and_upgrade(db_path, media_root=root / "media")
            self._seed_catalogs()
            self._dispose_engine()
            return db_path.read_bytes()
        finally:
            self._restore_env(previous)

    def _bind_and_upgrade(self, db_path: Path, *, media_root: Path) -> None:
        from tummytime.config import get_settings
        from tummytime.db.session import database

        logging.getLogger("alembic").setLevel(logging.WARNING)
        os.environ["DATABASE_URL"] = f"sqlite:///{db_path}"
        os.environ["MEDIA_LOCAL_ROOT"] = str(media_root)
        os.environ.setdefault("TOKEN_PEPPER", "template-pepper")
        media_root.mkdir(parents=True, exist_ok=True)
        get_settings.cache_clear()
        database.rebind()
        command.upgrade(Config("alembic.ini"), "head")

    def _restore_env(self, previous: dict[str, str | None]) -> None:
        for key, value in previous.items():
            if value is None:
                os.environ.pop(key, None)
            else:
                os.environ[key] = value

    def _seed_catalogs(self) -> None:
        from tummytime.db.session import database
        from tummytime.seed.rbac_seeder import rbac_seeder
        from tummytime.seed.routine.seeder import RoutineSeeder
        from tummytime.seed.tips.seeder import TipsSeeder

        db = database.session()
        try:
            TipsSeeder().seed(db)
            RoutineSeeder().seed(db)
            rbac_seeder.seed(db)
        finally:
            db.close()

    def _dispose_engine(self) -> None:
        from tummytime.db.session import database

        database.engine.dispose()
