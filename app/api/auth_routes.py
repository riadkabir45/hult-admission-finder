"""Register / login endpoints. Tokens replace the X-Role stub once a user is logged in.

- Passwords: PBKDF2-SHA256 (stdlib, no extra deps).
- Self-registration is limited to customer and reporter; moderator/admin are
  granted only via the Administration page (separation of duties).
- Banned users' tokens stop working immediately (checked per request).
"""
import hashlib
import hmac
import os
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import AuthSession, MatchSession, User

router = APIRouter(prefix="/api/auth", tags=["auth"])

PBKDF2_ITER = 60_000


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITER)
    return f"pbkdf2${PBKDF2_ITER}${salt.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    if not stored or not stored.startswith("pbkdf2$"):
        return False
    try:
        _, iters, salt_hex, dk_hex = stored.split("$")
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iters))
        return hmac.compare_digest(dk.hex(), dk_hex)
    except (ValueError, TypeError):
        return False


def issue_token(user: User, db: Session | None = None) -> str:
    token = f"tok-{user.user_id}-{secrets.token_hex(12)}"
    if db is not None:
        db.add(AuthSession(token=token, user_id=user.user_id,
                             created_at=datetime.now(timezone.utc)))
        db.commit()
    return token


def user_from_token(token: str | None, db: Session) -> User | None:
    if not token:
        return None
    sess = db.query(AuthSession).filter(AuthSession.token == token).first()
    if not sess:
        return None
    return db.query(User).filter(User.user_id == sess.user_id).first()


def _claim_result(result_id: str | None, user_id: int, db: Session) -> None:
    if not result_id:
        return
    ms = db.query(MatchSession).filter(MatchSession.result_id == result_id).first()
    if ms and ms.user_id is None:
        ms.user_id = user_id
        db.commit()


class RegisterBody(BaseModel):
    username: str
    email: str
    password: str
    role: str = "customer"
    result_id: str | None = None


class LoginBody(BaseModel):
    username: str
    password: str
    result_id: str | None = None


def _user_out(u: User) -> dict:
    return {"user_id": u.user_id, "username": u.username, "email": u.email,
            "role": u.role, "is_active": bool(u.is_active)}


@router.post("/register", status_code=201)
def register(body: RegisterBody, db: Session = Depends(get_db)):
    if body.role not in ("customer", "reporter"):
        raise HTTPException(status_code=422,
                            detail="Self-registration is limited to customer and reporter roles")
    if len(body.password) < 6:
        raise HTTPException(status_code=422, detail="Password must be at least 6 characters")
    if db.query(User).filter(User.username == body.username).first():
        raise HTTPException(status_code=409, detail="Username already taken")
    if db.query(User).filter(User.email == body.email).first():
        raise HTTPException(status_code=409, detail="Email already registered")
    u = User(username=body.username, email=body.email,
             password_hash=hash_password(body.password), role=body.role, is_active=1)
    db.add(u)
    db.commit()
    db.refresh(u)
    _claim_result(body.result_id, u.user_id, db)
    return {"user": _user_out(u), "token": issue_token(u, db)}


@router.post("/login")
def login(body: LoginBody, db: Session = Depends(get_db)):
    u = db.query(User).filter(User.username == body.username).first()
    if not u or not verify_password(body.password, u.password_hash):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    if not u.is_active:
        raise HTTPException(status_code=403, detail="This account is banned")
    _claim_result(body.result_id, u.user_id, db)
    return {"user": _user_out(u), "token": issue_token(u, db)}


@router.post("/logout")
def logout(x_auth_token: str | None = Header(default=None),
           db: Session = Depends(get_db)):
    if x_auth_token:
        db.query(AuthSession).filter(AuthSession.token == x_auth_token).delete()
        db.commit()
    return {"status": "ok"}


@router.get("/me")
def me(token: str | None = None,
       x_auth_token: str | None = Header(default=None),
       db: Session = Depends(get_db)):
    u = user_from_token(x_auth_token or token, db)
    if not u:
        raise HTTPException(status_code=401, detail="Not logged in")
    if not u.is_active:
        raise HTTPException(status_code=403, detail="This account is banned")
    return {"user": _user_out(u)}
