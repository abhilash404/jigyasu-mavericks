from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .auth import admin_user, check_password, current_user, hash_password, issue_token, user_out
from .db import get_db
from .models import AuthToken, User

router = APIRouter(prefix="/api")


class LoginIn(BaseModel):
    username: str
    password: str


@router.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == body.username.strip().lower()).first()
    if not user or not user.active or not check_password(body.password, user.password_hash):
        raise HTTPException(401, "Wrong username or password")
    return {"token": issue_token(db, user), "user": user_out(user)}


@router.get("/auth/me")
def me(user: User = Depends(current_user)):
    return user_out(user)


@router.post("/auth/logout")
def logout(authorization: str | None = Header(default=None), db: Session = Depends(get_db)):
    if authorization and authorization.lower().startswith("bearer "):
        row = db.get(AuthToken, authorization[7:].strip())
        if row:
            db.delete(row)
            db.commit()
    return {"ok": True}


# ---- scorer accounts (admin) ----


class UserIn(BaseModel):
    username: str = Field(min_length=2, max_length=60)
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=4)
    role: str = "scorer"


class UserPatch(BaseModel):
    name: str | None = None
    password: str | None = None
    role: str | None = None
    active: bool | None = None


@router.get("/users")
def list_users(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    return [user_out(u) for u in db.query(User).order_by(User.name).all()]


@router.post("/users")
def create_user(body: UserIn, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    username = body.username.strip().lower()
    if db.query(User).filter(User.username == username).first():
        raise HTTPException(409, "That username is taken")
    if body.role not in ("admin", "scorer"):
        raise HTTPException(400, "Role must be admin or scorer")
    user = User(username=username, name=body.name.strip(), password_hash=hash_password(body.password), role=body.role)
    db.add(user)
    db.commit()
    return user_out(user)


@router.patch("/users/{user_id}")
def update_user(user_id: int, body: UserPatch, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    user = db.get(User, user_id)
    if not user:
        raise HTTPException(404, "No such user")
    if user.id == admin.id and (body.active is False or (body.role and body.role != "admin")):
        raise HTTPException(400, "You cannot remove your own admin access")
    if body.name is not None:
        user.name = body.name.strip()
    if body.password:
        user.password_hash = hash_password(body.password)
        db.query(AuthToken).filter(AuthToken.user_id == user.id).delete()
    if body.role in ("admin", "scorer"):
        user.role = body.role
    if body.active is not None:
        user.active = body.active
        if not body.active:
            db.query(AuthToken).filter(AuthToken.user_id == user.id).delete()
    db.commit()
    return user_out(user)
