from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jwt import InvalidTokenError
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models import User, Role
from app.models.enums import RoleCode

bearer = HTTPBearer(auto_error=False)


def unauthorized():
    return HTTPException(401, 'Invalid credentials', headers={'WWW-Authenticate': 'Bearer'})


def get_current_user(credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
                     db: Session = Depends(get_db)) -> User:
    if credentials is None:
        raise unauthorized()
    try:
        user_id = decode_access_token(credentials.credentials)
    except (InvalidTokenError, ValueError, TypeError):
        raise unauthorized() from None
    user = db.get(User, user_id)
    if user is None or user.password_hash is None:
        raise unauthorized()
    return user


def require_role(code: RoleCode):
    def dependency(user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> User:
        role = db.get(Role, user.role_id)
        if role is None or role.code != code:
            raise HTTPException(403, 'Forbidden')
        return user
    return dependency


require_student = require_role(RoleCode.student)
require_teacher = require_role(RoleCode.teacher)
require_admin = require_role(RoleCode.admin)
