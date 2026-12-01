from datetime import datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


def _validate_bcrypt_byte_length(value: str) -> str:
    if len(value.encode("utf-8")) > 72:
        raise ValueError("Password must be at most 72 UTF-8 bytes.")
    return value


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(
        min_length=8,
        max_length=72,
        description="Password between 8 and 72 characters",
    )
    full_name: str | None = Field(default=None, max_length=255)

    @field_validator("password")
    @classmethod
    def check_password_utf8_bytes(cls, v: str) -> str:
        return _validate_bcrypt_byte_length(v)


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)

    @field_validator("password")
    @classmethod
    def check_password_utf8_bytes(cls, v: str) -> str:
        return _validate_bcrypt_byte_length(v)


class DummyLoginRequest(BaseModel):
    full_name: str | None = Field(default=None, max_length=255)


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    full_name: str | None = None
    is_active: bool
    is_superuser: bool
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    user: UserRead


class SetupStatusRead(BaseModel):
    is_configured: bool
    user_count: int
    allow_registration: bool = False
    allow_dummy_login: bool = False


class ProviderStatusRead(BaseModel):
    active_provider: str = "local"
    firebase_ready: bool = False
    supported_providers: list[str] = ["local", "firebase"]
    linked_providers: list[str] = ["local"]
