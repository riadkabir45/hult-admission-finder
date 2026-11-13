"""Stub auth for the demo: role comes from an X-Role header.

Real auth (sessions/JWT) is post-Hult roadmap; this exists so the moderation
endpoints have an enforcement point and the demo can exercise RBAC.
Seeded users: admin@demo / reporter@demo (see app/seed/seed.py USERS).
"""
from fastapi import Header, HTTPException, Depends
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User


def current_role(x_role: str | None = Header(default=None)) -> str:
    if x_role not in ("customer", "reporter", "moderator", "admin"):
        raise HTTPException(status_code=401, detail="Provide X-Role: customer|reporter|moderator|admin (demo stub auth)")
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
