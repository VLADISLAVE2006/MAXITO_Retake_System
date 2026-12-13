from datetime import datetime, timedelta, timezone

import jwt
from pwdlib import PasswordHash

from app.core.config import settings

password_hasher = PasswordHash.recommended()
DUMMY_HASH = password_hasher.hash('dummy-password-not-for-login')


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    valid = password_hasher.verify(password, password_hash or DUMMY_HASH)
    return valid and password_hash is not None


def create_access_token(user_id: int) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode({'sub': str(user_id), 'iat': now,
                       'exp': now + timedelta(hours=24)},
                      settings.jwt_secret.get_secret_value(), algorithm='HS256')


def decode_access_token(token: str) -> int:
    payload = jwt.decode(token, settings.jwt_secret.get_secret_value(),
                         algorithms=['HS256'], options={'require': ['sub', 'iat', 'exp']})
    return int(payload['sub'])
