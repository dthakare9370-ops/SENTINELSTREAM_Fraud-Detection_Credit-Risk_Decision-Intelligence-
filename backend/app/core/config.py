"""Application settings loaded from environment variables and .env file."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ROOT / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "SentinelStream Loan Risk API"
    APP_VERSION: str = "2.0.0"

    # PostgreSQL 19 connection (port 5433)
    DATABASE_URL: str = (
        "postgresql+psycopg2://postgres:root@127.0.0.1:5433/sentinelstream"
    )

    # JWT Settings
    JWT_SECRET_KEY: str = "sentinelstream-2026-dev-jwt-secret-key-9f8e7d6c5b4a3210"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    # Fixed Admin & seeded role accounts in PostgreSQL
    FIXED_ADMIN_EMAIL: str = "admin@gmail.com"
    FIXED_ADMIN_PASSWORD: str = "pass1234"
    SEED_ROLE_USERS: bool = True

    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000"
    )

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
