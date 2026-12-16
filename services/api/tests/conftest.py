"""Root pytest hooks — markers only (raft-style; no autouse DB isolation here)."""

from __future__ import annotations

import pytest


def pytest_configure(config: pytest.Config) -> None:
    config.addinivalue_line("markers", "unit: fast mocked unit tests")
    config.addinivalue_line("markers", "integration: API / DB integration tests")
