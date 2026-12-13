from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, unauthorized
from app.core.database import get_db
from app.core.security import create_access_token, verify_password
from app.models import User, Role
from app.schemas.auth import LoginRequest, TokenRead, CurrentUserRead

router = APIRouter(prefix='/auth', tags=['auth'])


@router.post('/login', response_model=TokenRead)
def login(data: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == data.email.strip()))
    if not verify_password(data.password, user.password_hash if user else None):
        raise unauthorized()
    return TokenRead(access_token=create_access_token(user.id))


@router.get('/me', response_model=CurrentUserRead)
def me(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    role = db.get(Role, user.role_id)
    if role is None:
        raise unauthorized()
    return CurrentUserRead(id=user.id, full_name=user.full_name, email=user.email, role=role.code)
