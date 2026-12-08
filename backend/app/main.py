"""FastAPI application entrypoint for SentinelStream Loan Risk Intelligence."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.core.config import settings
from app.core.database import SessionLocal, init_db
from app.model_loader import model_loader
from app.routes.admin import router as admin_router
from app.routes.auth import router as auth_router
from app.routes.prediction import router as prediction_router
from app.schemas import HealthResponse

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger(__name__)


def _check_database_connected() -> bool:
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
        return True
    except Exception as exc:
        logger.warning("Database health check failed: %s", exc)
        return False


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Initialize PostgreSQL schema + seed fixed admin and pre-load the ML model."""
    try:
        init_db()
    except Exception as exc:
        logger.exception("PostgreSQL initialization failed on startup: %s", exc)

    try:
        model_loader.load()
    except Exception as exc:
        logger.exception("Failed to pre-load loan risk model on startup: %s", exc)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "Enterprise FinTech Credit & Loan Default Risk Platform with PostgreSQL persistence, "
        "JWT authentication, RBAC user management, and Calibrated XGBoost + TreeSHAP."
    ),
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(prediction_router)


@app.get("/", response_model=HealthResponse, tags=["Health"])
def root() -> HealthResponse:
    bundle = model_loader.get_bundle() if model_loader.is_loaded else None
    return HealthResponse(
        status="ok",
        model_loaded=model_loader.is_loaded,
        database_connected=_check_database_connected(),
        model_name=bundle.model_name if bundle else None,
        version=bundle.version if bundle else None,
    )


@app.get("/health", response_model=HealthResponse, tags=["Health"])
def health_check() -> HealthResponse:
    if not model_loader.is_loaded:
        model_loader.load()
    bundle = model_loader.get_bundle()
    db_ok = _check_database_connected()
    return HealthResponse(
        status="healthy" if db_ok else "degraded",
        model_loaded=True,
        database_connected=db_ok,
        model_name=bundle.model_name,
        version=bundle.version,
    )
