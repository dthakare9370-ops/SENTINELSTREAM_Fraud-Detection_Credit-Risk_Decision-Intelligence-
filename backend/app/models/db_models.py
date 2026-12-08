"""PostgreSQL ORM models for users and persisted loan risk evaluations."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(160), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="applicant", nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="active", nullable=False)
    department: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )
    last_login: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )

    applications: Mapped[list[LoanApplication]] = relationship(
        back_populates="user",
        cascade="all, delete-orphan",
    )


class LoanApplication(Base):
    __tablename__ = "loan_applications"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    application_id: Mapped[str] = mapped_column(
        String(32), unique=True, index=True, nullable=False
    )
    user_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    applicant_name: Mapped[str] = mapped_column(String(120), nullable=False)
    submitted_by_email: Mapped[str | None] = mapped_column(
        String(160), index=True, nullable=True
    )
    submitted_by_role: Mapped[str | None] = mapped_column(String(40), nullable=True)

    # Underwriting input features
    person_age: Mapped[int] = mapped_column(Integer, nullable=False)
    person_income: Mapped[float] = mapped_column(Float, nullable=False)
    person_home_ownership: Mapped[str] = mapped_column(String(20), nullable=False)
    person_emp_length: Mapped[float] = mapped_column(Float, nullable=False)
    loan_intent: Mapped[str] = mapped_column(String(40), nullable=False)
    loan_grade: Mapped[str] = mapped_column(String(4), nullable=False)
    loan_amnt: Mapped[float] = mapped_column(Float, nullable=False)
    loan_int_rate: Mapped[float] = mapped_column(Float, nullable=False)
    loan_percent_income: Mapped[float] = mapped_column(Float, nullable=False)
    cb_person_default_on_file: Mapped[str] = mapped_column(String(4), nullable=False)
    cb_person_cred_hist_length: Mapped[int] = mapped_column(Integer, nullable=False)
    requested_tenure_months: Mapped[int] = mapped_column(Integer, default=24, nullable=False)

    # Model outputs & review state
    default_probability: Mapped[float] = mapped_column(Float, nullable=False)
    credit_score: Mapped[int] = mapped_column(Integer, nullable=False)
    risk_level: Mapped[str] = mapped_column(String(24), nullable=False)
    decision: Mapped[str] = mapped_column(String(32), nullable=False)
    officer_status: Mapped[str] = mapped_column(
        String(32), default="Auto-Cleared", nullable=False
    )
    officer_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    reviewed_by_email: Mapped[str | None] = mapped_column(String(160), nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, nullable=False
    )

    user: Mapped[User | None] = relationship(back_populates="applications")
