"""Root pytest hooks — fast auth hashing, markers, engine cleanup."""

from __future__ import annotations

import logging

import pytest
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "unit: fast mocked unit tests")
    config.addinivalue_line("markers", "integration: API / DB integration tests")
    # Schema template runs Alembic once per worker; keep that noise out of the suite log.
    logging.getLogger("alembic").setLevel(logging.WARNING)


@pytest.fixture(autouse=True)
def _fast_password_hashing(monkeypatch: pytest.MonkeyPatch) -> None:
    """Use a minimal Argon2 cost so register/login dominate less of wall time."""
    import tummytime.auth.security

    monkeypatch.setattr(
        tummytime.auth.security,
        "_password_hash",
        PasswordHash((Argon2Hasher(time_cost=1, memory_cost=8, parallelism=1),)),
    )


@pytest.fixture(autouse=True)
def _dispose_db_engine() -> None:
    """Drop SQLite connections after each test (avoids ResourceWarning leaks)."""
    yield
    import gc

    from tummytime.db.session import database

    if getattr(database, "engine", None) is not None:
        database.engine.dispose()
    gc.collect()
