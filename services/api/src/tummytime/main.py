from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from tummytime.api import (
    admin_routes,
    auth_routes,
    baby_routes,
    growth_routes,
    lupa_routes,
    music_routes,
    push_routes,
    reminder_routes,
    routine_routes,
    version_routes,
)
from tummytime.api.album_shares import album_share_routes
from tummytime.api.tokens import token_routes
from tummytime.build_middleware import BuildIdMiddleware, build_id_from_settings
from tummytime.care_nudges import evaluate_care_nudges
from tummytime.config import get_settings
from tummytime.db import database
from tummytime.exception_handlers import register_exception_handlers
from tummytime.logging_config import configure_logging
from tummytime.reminder_engine import evaluate_reminders
from tummytime.request_logging_middleware import RequestLoggingMiddleware
from tummytime.routine_seed import seed_routine_items
from tummytime.schemas import HealthOut
from tummytime.seed import rbac_seeder
from tummytime.tips_seed import seed_tips
from tummytime.trace import TraceContext
from tummytime.trace_middleware import TraceContextMiddleware

logger = logging.getLogger(__name__)


async def _reminder_loop(stop: asyncio.Event) -> None:
    settings = get_settings()
    while not stop.is_set():
        with TraceContext():
            try:
                db = database.session()
                try:
                    fired = evaluate_reminders(db)
                    if fired:
                        logger.info("Reminder tick fired %s rule(s)", fired)
                    nudged = evaluate_care_nudges(db)
                    if nudged:
                        logger.info("Care nudge tick fired %s notification(s)", nudged)
                finally:
                    db.close()
            except Exception:
                logger.exception("Reminder tick failed")
        try:
            await asyncio.wait_for(stop.wait(), timeout=settings.reminder_tick_seconds)
        except TimeoutError:
            pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    configure_logging()
    settings = get_settings()
    if settings.database_url.startswith("sqlite"):
        Path(settings.database_url.removeprefix("sqlite:///")).parent.mkdir(
            parents=True, exist_ok=True
        )
    Path(settings.media_local_root).mkdir(parents=True, exist_ok=True)
    db = database.session()
    try:
        seed_tips(db)
        seed_routine_items(db)
        rbac_seeder.seed(db)
    finally:
        db.close()
    stop = asyncio.Event()
    task = asyncio.create_task(_reminder_loop(stop))
    yield
    stop.set()
    await task


def create_app() -> FastAPI:
    configure_logging()
    settings = get_settings()
    build_id = build_id_from_settings(settings)
    app = FastAPI(
        title=settings.app_name,
        version=settings.running_version,
        lifespan=lifespan,
    )
    # Outermost first added = innermost at runtime for Starlette; add Trace last
    # so it wraps the full stack (one tid for the whole request). Access log sits
    # inside Trace so lines include %(tid)s.
    app.add_middleware(BuildIdMiddleware, build_id=build_id)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Tummytime-Build", "X-Request-ID"],
    )
    app.add_middleware(RequestLoggingMiddleware)
    app.add_middleware(TraceContextMiddleware)
    register_exception_handlers(app)

    @app.get("/api/health", response_model=HealthOut)
    def health() -> HealthOut:
        return HealthOut(
            status="ok",
            version=get_settings().running_version,
            build_id=build_id or None,
        )

    app.include_router(auth_routes.router)
    app.include_router(admin_routes.router)
    app.include_router(baby_routes.router)
    app.include_router(growth_routes.router)
    app.include_router(lupa_routes.router)
    app.include_router(routine_routes.router)
    app.include_router(reminder_routes.router)
    app.include_router(push_routes.router)
    app.include_router(music_routes.router)
    app.include_router(token_routes.router)
    app.include_router(album_share_routes.router)
    app.include_router(version_routes.router)
    return app


app = create_app()


def main() -> None:
    import os

    import uvicorn

    configure_logging()
    host = os.getenv("HOST", "127.0.0.1")
    reload = os.getenv("RELOAD", "1") not in {"0", "false", "False"}
    with TraceContext():
        logger.info("starting tummytime api host=%s reload=%s", host, reload)
        uvicorn.run(
            "tummytime.main:app",
            host=host,
            port=int(os.getenv("PORT", "8000")),
            reload=reload,
        )
