"""Auth dependency: strict SQL-backed token auth (no header-spoofing fallback).

Tokens are issued by /api/auth/login and stored in auth_sessions.
Banned users (is_active == 0) fail immediately with 403.
"""
from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.api.auth_routes import user_from_token
from app.db import get_db
from app.models import User

VALID_ROLES = ("customer", "reporter", "moderator", "admin")


def optional_user(
    x_auth_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User | None:
    if not x_auth_token:
        return None
    u = user_from_token(x_auth_token, db)
    if u and u.is_active:
        return u
    return None


def current_user(
    x_auth_token: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not x_auth_token:
        raise HTTPException(status_code=401, detail="Authentication required")
    u = user_from_token(x_auth_token, db)
    if not u:
        raise HTTPException(status_code=401, detail="Invalid or expired session — please log in again")
    if not u.is_active:
        raise HTTPException(status_code=403, detail="This account is banned")
    return u


def current_role(user: User = Depends(current_user)) -> str:
    if user.role not in VALID_ROLES:
        raise HTTPException(status_code=403, detail="Invalid role")
    return user.role


def require_admin(role: str = Depends(current_role)) -> str:
    if role != "admin":
        raise HTTPException(status_code=403, detail="Admin only")
    return role


def require_moderator(role: str = Depends(current_role)) -> str:
    """Moderation queue: moderators and admins can review/approve/reject."""
    if role not in ("moderator", "admin"):
        raise HTTPException(status_code=403, detail="Moderator or admin only")
    return role


def require_reporter(role: str = Depends(current_role)) -> str:
    """Submitting edits: reporters, moderators and admins."""
    if role not in ("reporter", "moderator", "admin"):
        raise HTTPException(status_code=403, detail="Reporter, moderator or admin only")
    return role
