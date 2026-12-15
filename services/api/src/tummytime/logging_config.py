"""Process logging with Raft-style ``%(tid)s`` correlation."""

from __future__ import annotations

import logging
import sys

from tummytime.trace import TraceContext

_FORMAT = "%(asctime)s %(levelname)s %(tid)s [%(name)s] %(message)s"
_DATEFMT = "%Y-%m-%d %H:%M:%S"

_configured = False


class TraceIdFilter(logging.Filter):
    """Inject ``record.tid`` from the active :class:`TraceContext` (or ``-``)."""

    def filter(self, record: logging.LogRecord) -> bool:
        record.tid = TraceContext.current() or "-"  # type: ignore[attr-defined]
        return True


def configure_logging(level: int | str = logging.INFO, *, force: bool = False) -> None:
    """Attach a stdout handler with tid-aware formatting (idempotent unless force)."""
    global _configured
    if _configured and not force:
        return

    if isinstance(level, str):
        level = getattr(logging, level.upper(), logging.INFO)

    root = logging.getLogger()
    root.setLevel(level)

    handler = logging.StreamHandler(sys.stdout)
    handler.setLevel(level)
    handler.addFilter(TraceIdFilter())
    handler.setFormatter(logging.Formatter(fmt=_FORMAT, datefmt=_DATEFMT))

    if force:
        root.handlers.clear()

    # Avoid stacking duplicate tummytime handlers on re-import / reload.
    for existing in root.handlers:
        if getattr(existing, "_tummytime_logging", False):
            if force:
                break
            _configured = True
            return

    handler._tummytime_logging = True  # type: ignore[attr-defined]
    root.addHandler(handler)
    _configured = True
    logging.getLogger("tummytime").debug(
        "logging configured level=%s format includes tid",
        logging.getLevelName(level),
    )
