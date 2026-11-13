"""User administration endpoints — ban/unban and role changes (admin only)."""
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.auth import require_admin
from app.db import get_db
from app.models import User

router = APIRouter(prefix="/api/users", tags=["users"])

VALID_ROLES = ("customer", "reporter", "moderator", "admin")


def _user_out(u: User) -> dict:
    return {
        "user_id": u.user_id,
        "username": u.username,
        "email": u.email,
        "role": u.role,
        "is_active": bool(u.is_active),
    }


def _get_user_or_404(db: Session, user_id: int) -> User:
    u = db.query(User).filter(User.user_id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    return u


@router.get("")
def list_users(role: str = Depends(require_admin), db: Session = Depends(get_db)):
    """Admin only: all users with their roles and active status."""
    return [_user_out(u) for u in db.query(User).order_by(User.user_id).all()]


@router.post("/{user_id}/ban")
def ban_user(user_id: int, role: str = Depends(require_admin), db: Session = Depends(get_db)):
    u = _get_user_or_404(db, user_id)
    if u.user_id == 1:
        raise HTTPException(status_code=400, detail="Cannot ban the primary admin account")
    u.is_active = 0
    db.commit()
    return _user_out(u)


@router.post("/{user_id}/unban")
def unban_user(user_id: int, role: str = Depends(require_admin), db: Session = Depends(get_db)):
    u = _get_user_or_404(db, user_id)
    u.is_active = 1
    db.commit()
    return _user_out(u)


class RoleChange(BaseModel):
    role: str


@router.post("/{user_id}/role")
def change_role(user_id: int, body: RoleChange, role: str = Depends(require_admin),
                db: Session = Depends(get_db)):
    """Promote/demote a user between the four roles."""
    if body.role not in VALID_ROLES:
        raise HTTPException(status_code=422, detail=f"Role must be one of {VALID_ROLES}")
    u = _get_user_or_404(db, user_id)
    if u.user_id == 1 and body.role != "admin":
        raise HTTPException(status_code=400, detail="Cannot demote the primary admin account")
    u.role = body.role
    db.commit()
    return _user_out(u)
