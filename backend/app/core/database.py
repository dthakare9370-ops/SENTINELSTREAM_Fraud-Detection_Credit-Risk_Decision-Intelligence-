"""PostgreSQL database engine, session management, schema creation, and seeding."""

from __future__ import annotations

import logging
from typing import Generator

from sqlalchemy import create_engine, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings
from app.models.db_models import Base, User

logger = logging.getLogger(__name__)

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _ensure_postgres_database_exists() -> None:
    """Create the target PostgreSQL database automatically if it does not exist yet."""
    url = make_url(settings.DATABASE_URL)
    if not url.drivername.startswith("postgresql"):
        return
    db_name = url.database
    if not db_name or db_name == "postgres":
        return

    admin_url = url.set(database="postgres")
    temp_engine = create_engine(admin_url, isolation_level="AUTOCOMMIT")
    try:
        with temp_engine.connect() as conn:
            exists = conn.execute(
                text("SELECT 1 FROM pg_database WHERE datname = :name"),
                {"name": db_name},
            ).scalar()
            if not exists:
                safe_name = db_name.replace('"', '""')
                conn.execute(text(f'CREATE DATABASE "{safe_name}"'))
                logger.info("Created PostgreSQL database '%s'", db_name)
    finally:
        temp_engine.dispose()


def _seed_fixed_admin_and_demos(db: Session) -> None:
    """Seed the fixed admin account (admin@gmail.com / pass1234) and optional demo accounts."""
    from app.core.security import hash_password, verify_password

    admin_email = settings.FIXED_ADMIN_EMAIL.strip().lower()
    admin_user = db.scalar(select(User).where(User.email == admin_email))
    if admin_user is None:
        admin_user = User(
            name="System Administrator",
            email=admin_email,
            password_hash=hash_password(settings.FIXED_ADMIN_PASSWORD),
            role="admin",
            status="active",
            department="Platform Governance",
        )
        db.add(admin_user)
        logger.info("Seeded fixed admin account: %s", admin_email)
    else:
        admin_user.role = "admin"
        admin_user.status = "active"
        if not verify_password(settings.FIXED_ADMIN_PASSWORD, admin_user.password_hash):
            admin_user.password_hash = hash_password(settings.FIXED_ADMIN_PASSWORD)

    if settings.SEED_ROLE_USERS:
        role_accounts = [
            {
                "name": "Ananya Deshmukh",
                "email": "analyst@gmail.com",
                "password": "123456",
                "role": "analyst",
                "status": "active",
                "department": "Credit Risk Underwriting",
            },
            {
                "name": "Aarav Sharma",
                "email": "customer@gmail.com",
                "password": "123456",
                "role": "customer",
                "status": "active",
                "department": "Retail Banking Member",
            },
            {
                "name": "Meera Nair",
                "email": "applicant@gmail.com",
                "password": "123456",
                "role": "applicant",
                "status": "active",
                "department": "New Applicant",
            },
        ]
        for acct in role_accounts:
            existing = db.scalar(select(User).where(User.email == acct["email"]))
            if existing is None:
                db.add(
                    User(
                        name=acct["name"],
                        email=acct["email"],
                        password_hash=hash_password(acct["password"]),
                        role=acct["role"],
                        status=acct["status"],
                        department=acct["department"],
                    )
                )

    db.commit()


def init_db() -> None:
    """Ensure PostgreSQL database exists, create ORM tables, and seed fixed admin."""
    _ensure_postgres_database_exists()
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        _seed_fixed_admin_and_demos(db)
    logger.info("Database initialized and seeded successfully.")
