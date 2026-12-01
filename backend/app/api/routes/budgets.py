from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.time import today_ist
from app.db.session import get_db
from app.models.user import User
from app.schemas.budget import (
    BudgetCreate,
    BudgetRead,
    CategoryBudgetCreate,
    CategoryBudgetRead,
)
from app.services.budgets import (
    build_budget_summary,
    create_category_budget,
    create_monthly_budget,
    delete_category_budget,
    delete_monthly_budget,
    get_category_budget,
    get_monthly_budget,
    list_category_budgets,
)

router = APIRouter(prefix="/budgets", tags=["Budgets"])


def _resolve_month(month: date | None) -> date:
    d = month or today_ist()
    return date(d.year, d.month, 1)


@router.get("", response_model=BudgetRead, summary="Get monthly overall budget")
def get_monthly_budget_endpoint(
    month: date | None = Query(default=None, description="Month to retrieve budget for (defaults to current month)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetRead:
    resolved = _resolve_month(month)
    budget = get_monthly_budget(db, resolved, user_id=current_user.id)
    if budget is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No monthly budget set for this period.",
        )
    return budget


@router.post("", response_model=BudgetRead, status_code=status.HTTP_201_CREATED, summary="Create or update monthly budget")
def create_monthly_budget_endpoint(
    payload: BudgetCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> BudgetRead:
    return create_monthly_budget(db, payload, user_id=current_user.id)


@router.delete("", status_code=status.HTTP_204_NO_CONTENT, summary="Delete monthly overall budget")
def delete_monthly_budget_endpoint(
    month: date | None = Query(default=None, description="Month to delete budget for (defaults to current month)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    resolved = _resolve_month(month)
    if not delete_monthly_budget(db, resolved, user_id=current_user.id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No monthly budget set for this period.",
        )


@router.get("/category/{category}", response_model=CategoryBudgetRead, summary="Get category budget")
def get_category_budget_endpoint(
    category: str,
    month: date | None = Query(default=None, description="Month to retrieve budget for (defaults to current month)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CategoryBudgetRead:
    resolved = _resolve_month(month)
    budget = get_category_budget(db, category, resolved, user_id=current_user.id)
    if budget is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No category budget set for '{category}' in this period.",
        )
    return budget


@router.post("/category", response_model=CategoryBudgetRead, status_code=status.HTTP_201_CREATED, summary="Create or update category budget")
def create_category_budget_endpoint(
    payload: CategoryBudgetCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CategoryBudgetRead:
    return create_category_budget(db, payload, user_id=current_user.id)


@router.delete("/category/{category}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete category budget")
def delete_category_budget_endpoint(
    category: str,
    month: date | None = Query(default=None, description="Month to delete budget for (defaults to current month)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    resolved = _resolve_month(month)
    success = delete_category_budget(db, category, resolved, user_id=current_user.id)
    if not success:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No category budget set for '{category}' in this period.",
        )


@router.get("/category", summary="List all category budgets for a month")
def list_category_budgets_endpoint(
    month: date | None = Query(default=None, description="Month to list budgets for (defaults to current month)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CategoryBudgetRead]:
    resolved = _resolve_month(month)
    return list_category_budgets(db, resolved, user_id=current_user.id)


@router.get("/summary", summary="Get budget summary for a month")
def get_budget_summary(
    month: date | None = Query(default=None, description="Month to get summary for (defaults to current month)"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    resolved = _resolve_month(month)
    return build_budget_summary(db, resolved, user_id=current_user.id)
