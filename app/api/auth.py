"""Auth dependency: real token auth when logged in, X-Role stub fallback for the demo.

Tokens are issued by /api/auth/login (see auth_routes.py) and map to real user
roles; banned users fail immediately. Without a token the X-Role header stub
still works so the demo/exercises never hard-block.
"""
from fastapi import Header, HTTPException, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.api.auth_routes import user_from_token

VALID_ROLES = ("customer", "reporter", "moderator", "admin")


def current_role(
    x_auth_token: str | None = Header(default=None),
    x_role: str | None = Header(default=None),
    db: Session = Depends(get_db),
) -> str:
    # 1) real token wins
    if x_auth_token:
        u = user_from_token(x_auth_token, db)
        if not u:
            raise HTTPException(status_code=401, detail="Invalid or expired session — please log in again")
        if not u.is_active:
            raise HTTPException(status_code=403, detail="This account is banned")
        return u.role
    # 2) demo stub fallback
    if x_role not in VALID_ROLES:
        raise HTTPException(status_code=401, detail="Not logged in (demo stub: provide X-Role header)")
    return x_role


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


def demo_user_id(role: str, db: Session) -> int:
    """Map the stub role to the seeded demo user for attribution."""
    u = db.query(User).filter(User.role == role).first()
    if not u:
        u = User(username=f"demo-{role}", email=f"{role}@demo.local",
                 password_hash="!", role=role)
        db.add(u)
        db.commit()
        db.refresh(u)
    return u.user_id
