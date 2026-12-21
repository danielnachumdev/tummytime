import asyncio
import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.exception_handlers import register_exception_handlers
from .api.router import router as api_router
from .config import get_settings
from .db.session import database
from .middleware.build_middleware import BuildIdMiddleware, build_id_from_settings
from .middleware.logging_config import configure_logging
from .middleware.request_logging_middleware import RequestLoggingMiddleware
from .middleware.trace import TraceContext
from .middleware.trace_middleware import TraceContextMiddleware
from .seed.rbac_seeder import rbac_seeder
from .seed.routine.seeder import RoutineSeeder
from .seed.tips.seeder import TipsSeeder
from .services.care_nudges.service import CareNudgeService
from .services.celebrations import CelebrationService
from .services.reminders.engine import ReminderEngine

logger = logging.getLogger(__name__)


async def _reminder_loop(stop: asyncio.Event) -> None:
    settings = get_settings()
    while not stop.is_set():
        with TraceContext():
            try:
                db = database.session()
                try:
                    fired = ReminderEngine(db).evaluate()
                    if fired:
                        logger.info("Reminder tick fired %s rule(s)", fired)
                    nudged = CareNudgeService(db).evaluate()
                    if nudged:
                        logger.info("Care nudge tick fired %s notification(s)", nudged)
                    celebrated = CelebrationService(db).evaluate()
                    if celebrated:
                        logger.info("Celebration tick fired %s milestone(s)", celebrated)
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
        TipsSeeder().seed(db)
        RoutineSeeder().seed(db)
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
    app.include_router(api_router)
    return app


app = create_app()


def main() -> None:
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
            access_log=False,
        )
