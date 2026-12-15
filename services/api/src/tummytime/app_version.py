"""Human-facing app semver (CD ``TUMMYTIME_VERSION``) — never a git SHA."""

from __future__ import annotations

import re
from pathlib import Path

# Strict X.Y.Z (optional leading v). Rejects short SHAs and other build ids.
_SEMVER = re.compile(r"^v?(?P<body>\d+\.\d+\.\d+)$", re.IGNORECASE)
_DEFAULT_FILE = Path("/app/TUMMYTIME_VERSION")


def normalize_semver(raw: str | None) -> str | None:
    """Return bare ``X.Y.Z`` or None when the value is not a release semver."""
    if not isinstance(raw, str):
        return None
    match = _SEMVER.match(raw.strip())
    if not match:
        return None
    return match.group("body")


def read_version_file(path: Path = _DEFAULT_FILE) -> str | None:
    try:
        return normalize_semver(path.read_text(encoding="utf-8"))
    except OSError:
        return None


def resolve_app_version(
    *,
    env_value: str | None = None,
    file_path: Path = _DEFAULT_FILE,
    package_version: str,
) -> str:
    """Prefer baked env, then image file, then package ``__version__``.

    Non-semver values (including git SHAs mistakenly passed as
    ``TUMMYTIME_VERSION``) are ignored so Settings never surfaces a SHA.
    """
    from_env = normalize_semver(env_value)
    if from_env:
        return from_env
    from_file = read_version_file(file_path)
    if from_file:
        return from_file
    fallback = normalize_semver(package_version)
    return fallback if fallback else package_version.strip()
