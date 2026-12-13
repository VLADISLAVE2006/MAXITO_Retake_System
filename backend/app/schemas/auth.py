from pydantic import BaseModel, Field
from app.models.enums import RoleCode


class LoginRequest(BaseModel):
    email: str = Field(min_length=1, max_length=255)
    password: str = Field(min_length=1, max_length=256)


class TokenRead(BaseModel):
    access_token: str
    token_type: str = 'bearer'


class CurrentUserRead(BaseModel):
    id: int
    full_name: str
    email: str
    role: RoleCode
