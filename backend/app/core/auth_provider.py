"""Authentication provider abstraction for local JWT and future Firebase Auth.

IMPORTANT:
- Active default provider remains 'local' (HS256 JWT + email/password).
- External identities (such as Firebase UID) map onto existing internal integer User rows
  via UserExternalIdentity, never replacing MoneyTrack internal user_id foreign keys.
"""

from dataclasses import dataclass
from typing import Protocol

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import decode_access_token
from app.models.user import User
from app.models.user_identity import UserExternalIdentity


@dataclass(frozen=True, slots=True)
class AuthIdentity:
    provider: str
    external_uid: str
    internal_user_id: int | None = None
    email: str | None = None
    email_verified: bool = False
    display_name: str | None = None


class AuthProviderAdapter(Protocol):
    name: str

    def verify_token(self, token: str) -> AuthIdentity | None:
        """Verify an access or ID token and return normalized identity claims."""
        ...


class LocalJwtAuthProvider:
    """Active default MoneyTrack authentication provider using HS256 JWT tokens."""

    name = "local"

    def verify_token(self, token: str) -> AuthIdentity | None:
        payload = decode_access_token(token)
        if not payload:
            return None
        sub = payload.get("sub")
        if not sub:
            return None
        try:
            uid = int(sub)
        except (ValueError, TypeError):
            return None
        return AuthIdentity(
            provider=self.name,
            external_uid=str(uid),
            internal_user_id=uid,
            email_verified=True,
        )


class FirebaseAuthProviderStub:
    """Placeholder adapter for future Firebase ID token verification.

    Always rejects tokens until official Firebase Admin SDK / RS256 JWKS verification
    is explicitly implemented and enabled in a dedicated future migration phase.
    """

    name = "firebase"

    def __init__(self, project_id: str | None = None) -> None:
        self.project_id = project_id

    def verify_token(self, token: str) -> AuthIdentity | None:
        # Never trust unverified Firebase tokens. Requires cryptographic RS256 verification.
        return None


def get_auth_provider(provider_name: str | None = None) -> AuthProviderAdapter:
    settings = get_settings()
    selected = (provider_name or settings.auth_provider or "local").strip().lower()
    if selected == "firebase":
        return FirebaseAuthProviderStub(project_id=settings.firebase_project_id)
    return LocalJwtAuthProvider()


def resolve_user_for_identity(db: Session, identity: AuthIdentity) -> User | None:
    """Resolve an active internal MoneyTrack User solely from verified token claims."""
    if identity.internal_user_id is not None:
        user = db.get(User, identity.internal_user_id)
        if user and user.is_active:
            return user
        return None

    mapping = db.scalar(
        select(UserExternalIdentity).where(
            UserExternalIdentity.provider == identity.provider,
            UserExternalIdentity.external_uid == identity.external_uid,
        )
    )
    if mapping:
        user = db.get(User, mapping.user_id)
        if user and user.is_active:
            return user
        return None

    return None
