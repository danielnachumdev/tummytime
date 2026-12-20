"""Invocation-scoped trace ids via ContextVar (ported from Raft)."""

import logging
import uuid
from contextvars import ContextVar, Token

_current_tid: ContextVar[str | None] = ContextVar("trace_tid", default=None)
logger = logging.getLogger(__name__)


class TraceContext:
    """Scoped UUID correlator for logs. Nest with an explicit parent tid for branches."""

    def __init__(self, parent_tid: str | None = None, *, tid: str | None = None) -> None:
        self._parent_tid = parent_tid
        self._reuse_tid = tid
        self._tid: str | None = None
        self._token: Token | None = None

    def __enter__(self) -> str:
        self._tid = self._reuse_tid or str(uuid.uuid4())
        self._log_branch_if_nested()
        self._token = _current_tid.set(self._tid)
        return self._tid

    def __exit__(self, exc_type, exc, tb) -> None:
        if self._token is not None:
            _current_tid.reset(self._token)
            self._token = None

    def _log_branch_if_nested(self) -> None:
        if self._parent_tid is None:
            return
        logger.debug(
            "trace branch parent=%s child=%s",
            self._parent_tid,
            self._tid,
        )

    @classmethod
    def current(cls) -> str | None:
        return _current_tid.get()
