from datetime import date, datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, computed_field, model_validator

from app.schemas.bank_account import BankAccountRead


def _normalize_transfer_aliases(data: Any) -> Any:
    if isinstance(data, dict):
        out = dict(data)
        if not out.get("bank_reference") and out.get("reference"):
            out["bank_reference"] = out["reference"]
        if not out.get("description") and out.get("note"):
            out["description"] = out["note"]
        return out
    return data


class TransferCreate(BaseModel):
    from_account_id: int = Field(gt=0)
    to_account_id: int = Field(gt=0)
    amount_paise: int = Field(gt=0, le=10**13, description="Transfer amount in integer paise")
    transfer_date: date
    description: str | None = Field(default=None, max_length=500)
    bank_reference: str | None = Field(default=None, max_length=100)

    @model_validator(mode="before")
    @classmethod
    def accept_reference_note_aliases(cls, data: Any) -> Any:
        return _normalize_transfer_aliases(data)


class TransferUpdate(BaseModel):
    from_account_id: int | None = Field(default=None, gt=0)
    to_account_id: int | None = Field(default=None, gt=0)
    amount_paise: int | None = Field(default=None, gt=0, le=10**13, description="Transfer amount in integer paise")
    transfer_date: date | None = None
    description: str | None = Field(default=None, max_length=500)
    bank_reference: str | None = Field(default=None, max_length=100)

    @model_validator(mode="before")
    @classmethod
    def accept_reference_note_aliases(cls, data: Any) -> Any:
        return _normalize_transfer_aliases(data)


class TransferRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    from_account_id: int
    to_account_id: int
    amount_paise: int
    transfer_date: date
    description: str | None = None
    bank_reference: str | None = None
    idempotency_key: str | None = None
    created_at: datetime
    updated_at: datetime
    from_account: BankAccountRead | None = None
    to_account: BankAccountRead | None = None

    @computed_field  # type: ignore[prop-decorator]
    @property
    def reference(self) -> str | None:
        return self.bank_reference

    @computed_field  # type: ignore[prop-decorator]
    @property
    def note(self) -> str | None:
        return self.description


class TransferList(BaseModel):
    items: list[TransferRead]
    total: int
    total_transferred_paise: int
