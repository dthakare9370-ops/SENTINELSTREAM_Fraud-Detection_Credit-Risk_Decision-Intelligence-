"""Admin-only RBAC routes for user directory, role assignment, and account blocking."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password, require_roles
from app.models.db_models import User
from app.schemas import (
    AdminCreateUserRequest,
    AdminUpdateRoleRequest,
    AdminUpdateStatusRequest,
    UserListResponse,
    UserPublicResponse,
)

router = APIRouter(prefix="/api/v1/admin", tags=["Admin User Management"])


@router.get(
    "/users",
    response_model=UserListResponse,
    status_code=status.HTTP_200_OK,
    summary="List all registered users (Admin only)",
)
def list_users(
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserListResponse:
    users = list(db.scalars(select(User).order_by(User.created_at.desc())).all())
    active_count = sum(1 for u in users if u.status == "active")
    blocked_count = sum(1 for u in users if u.status == "blocked")
    return UserListResponse(
        total=len(users),
        active_count=active_count,
        blocked_count=blocked_count,
        users=[UserPublicResponse.model_validate(u) for u in users],
    )


@router.post(
    "/users",
    response_model=UserPublicResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a user with any role (Admin only)",
)
def create_user(
    payload: AdminCreateUserRequest,
    _: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserPublicResponse:
    normalized_email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )

    user = User(
        name=payload.name.strip(),
        email=normalized_email,
        password_hash=hash_password(payload.password),
        role=payload.role,
        status="active",
        department=(payload.department or "").strip() or "Assigned User",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserPublicResponse.model_validate(user)


@router.patch(
    "/users/{user_id}/status",
    response_model=UserPublicResponse,
    status_code=status.HTTP_200_OK,
    summary="Block or unblock a user account (Admin only)",
)
def update_user_status(
    user_id: int,
    payload: AdminUpdateStatusRequest,
    current_admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserPublicResponse:
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )
    if target.id == current_admin.id or target.email == settings.FIXED_ADMIN_EMAIL.lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot block the primary administrator account.",
        )

    target.status = payload.status
    db.commit()
    db.refresh(target)
    return UserPublicResponse.model_validate(target)


@router.patch(
    "/users/{user_id}/role",
    response_model=UserPublicResponse,
    status_code=status.HTTP_200_OK,
    summary="Update a user's assigned role (Admin only)",
)
def update_user_role(
    user_id: int,
    payload: AdminUpdateRoleRequest,
    current_admin: User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
) -> UserPublicResponse:
    target = db.get(User, user_id)
    if target is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )
    if target.id == current_admin.id or target.email == settings.FIXED_ADMIN_EMAIL.lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote or alter the primary administrator role.",
        )

    target.role = payload.role
    db.commit()
    db.refresh(target)
    return UserPublicResponse.model_validate(target)
