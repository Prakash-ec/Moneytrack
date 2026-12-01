from datetime import datetime
from typing import TYPE_CHECKING

from sqlalchemy import Boolean, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.time import utc_now
from app.db.base import Base, UTCDateTime

if TYPE_CHECKING:
    from app.models.user import User


class UserExternalIdentity(Base):
    """Maps an external identity provider subject (e.g. Firebase UID) to an internal MoneyTrack User.

    Separating external authentication credentials from internal integer User IDs preserves
    financial table ownership across authentication provider migrations.
    """

    __tablename__ = "user_external_identities"
    __table_args__ = (
        UniqueConstraint(
            "provider",
            "external_uid",
            name="uq_user_external_identity_provider_uid",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    provider: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    external_uid: Mapped[str] = mapped_column(String(191), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(UTCDateTime, default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        UTCDateTime, default=utc_now, onupdate=utc_now, nullable=False
    )

    user: Mapped["User"] = relationship()
