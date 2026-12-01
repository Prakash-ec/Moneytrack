from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.income import Income
from app.models.income_type import IncomeType
from app.models.transaction_reversal import TransactionReversal
from app.models.user import User
from app.schemas.income_type import (
    IncomeTypeCreate,
    IncomeTypeList,
    IncomeTypeRead,
    IncomeTypeUpdate,
)

router = APIRouter(prefix="/income-types", tags=["Income Types"])


@router.get("", response_model=IncomeTypeList, summary="List income types")
def list_income_types(
    include_archived: bool = Query(default=False),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IncomeTypeList:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Start date must be on or before end date.",
        )

    query = (
        select(IncomeType)
        .where(
            or_(
                IncomeType.user_id == current_user.id,
                IncomeType.user_id.is_(None),
            )
        )
        .order_by(IncomeType.name.asc())
    )
    if not include_archived:
        query = query.where(IncomeType.is_archived.is_(False))
    items = list(db.scalars(query).all())

    reversed_income_ids = select(TransactionReversal.original_income_id).where(
        TransactionReversal.user_id == current_user.id,
        TransactionReversal.status == "COMPLETED",
        TransactionReversal.original_income_id.is_not(None),
    )

    stats_stmt = (
        select(
            Income.income_type_id,
            func.coalesce(func.sum(Income.amount_paise), 0).label("total"),
            func.count(Income.id).label("tx_count"),
        )
        .where(
            Income.user_id == current_user.id,
            Income.id.not_in(reversed_income_ids),
        )
        .group_by(Income.income_type_id)
    )
    if start_date is not None:
        stats_stmt = stats_stmt.where(Income.income_date >= start_date)
    if end_date is not None:
        stats_stmt = stats_stmt.where(Income.income_date <= end_date)

    stats_rows = db.execute(stats_stmt).all()
    stats_by_type = {
        int(row.income_type_id): (int(row.total or 0), int(row.tx_count or 0))
        for row in stats_rows
    }

    enriched: list[IncomeTypeRead] = []
    for item in items:
        dto = IncomeTypeRead.model_validate(item)
        total_paise, tx_count = stats_by_type.get(item.id, (0, 0))
        dto.total_paise = total_paise
        dto.transaction_count = tx_count
        enriched.append(dto)

    return IncomeTypeList(
        items=enriched,
        total=len(enriched),
    )


@router.post("", response_model=IncomeTypeRead, status_code=status.HTTP_201_CREATED, summary="Create income type")
def create_income_type(
    payload: IncomeTypeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IncomeTypeRead:
    name_key = payload.name.strip().lower().replace(" ", "_")
    existing = db.scalar(
        select(IncomeType).where(
            IncomeType.name_key == name_key,
            or_(
                IncomeType.user_id == current_user.id,
                IncomeType.user_id.is_(None),
            ),
        )
    )
    if existing:
        if existing.is_archived and existing.user_id == current_user.id:
            existing.is_archived = False
            existing.description = payload.description
            existing.category = payload.category
            existing.color = payload.color
            existing.icon = payload.icon
            db.commit()
            db.refresh(existing)
            return IncomeTypeRead.model_validate(existing)
        raise HTTPException(status_code=400, detail="An income type with this name already exists")

    model = IncomeType(
        user_id=current_user.id,
        name=payload.name.strip(),
        name_key=name_key,
        description=payload.description.strip() if payload.description else None,
        category=payload.category.strip() if payload.category else None,
        color=payload.color,
        icon=payload.icon,
        is_archived=False,
    )
    db.add(model)
    db.commit()
    db.refresh(model)
    return IncomeTypeRead.model_validate(model)


@router.patch("/{type_id}", response_model=IncomeTypeRead, summary="Update income type")
@router.put("/{type_id}", response_model=IncomeTypeRead, summary="Update income type (PUT)")
def update_income_type(
    type_id: int,
    payload: IncomeTypeUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> IncomeTypeRead:
    model = db.get(IncomeType, type_id)
    if not model:
        raise HTTPException(status_code=404, detail="Income type not found")
    if model.user_id is None:
        raise HTTPException(status_code=403, detail="System default income types cannot be modified")
    if model.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Income type not found")

    data = payload.model_dump(exclude_unset=True)
    for field, val in data.items():
        setattr(model, field, val)

    db.commit()
    db.refresh(model)
    return IncomeTypeRead.model_validate(model)


@router.delete("/{type_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Archive income type")
def delete_income_type(
    type_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    model = db.get(IncomeType, type_id)
    if not model:
        raise HTTPException(status_code=404, detail="Income type not found")
    if model.user_id is None:
        raise HTTPException(status_code=403, detail="System default income types cannot be archived")
    if model.user_id != current_user.id:
        raise HTTPException(status_code=404, detail="Income type not found")
    model.is_archived = True
    db.commit()
