"""Budget service functions for managing monthly and category budgets."""

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.budget import Budget, CategoryBudget
from app.models.expense import Expense
from app.models.expense_type import ExpenseType
from app.schemas.budget import (
    BudgetCreate,
    BudgetRead,
    CategoryBudgetCreate,
    CategoryBudgetRead,
)


def get_month_boundaries(month: date | str) -> tuple[date, date]:
    """Returns normalized (start_of_month, start_of_next_month) handles December year rollover correctly."""
    if isinstance(month, str):
        month = date.fromisoformat(month if len(month) == 10 else f"{month}-01")
    start = date(month.year, month.month, 1)
    if month.month == 12:
        end = date(month.year + 1, 1, 1)
    else:
        end = date(month.year, month.month + 1, 1)
    return start, end


def create_monthly_budget(
    db: Session, payload: BudgetCreate, user_id: int | None = None
) -> BudgetRead:
    """Create or update the overall monthly budget atomically in a single transaction."""
    period = date(payload.budget_period.year, payload.budget_period.month, 1)

    stmt = select(Budget).where(Budget.budget_period == period)
    if user_id is not None:
        stmt = stmt.where(Budget.user_id == user_id)
    budget = db.scalar(stmt)

    if budget is not None:
        budget.amount_paise = payload.amount_paise
        db.commit()
    else:
        budget = Budget(
            user_id=user_id,
            budget_period=period,
            amount_paise=payload.amount_paise,
        )
        db.add(budget)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            existing = db.scalar(stmt)
            if existing is None:
                raise
            existing.amount_paise = payload.amount_paise
            db.commit()
            budget = existing

    db.refresh(budget)
    return BudgetRead.model_validate(budget)


def get_monthly_budget(
    db: Session, month: date, user_id: int | None = None
) -> BudgetRead | None:
    """Retrieve the monthly budget for a given month."""
    target = date(month.year, month.month, 1)
    stmt = select(Budget).where(Budget.budget_period == target)
    if user_id is not None:
        stmt = stmt.where(Budget.user_id == user_id)
    result = db.scalar(stmt)
    if result is None:
        return None
    return BudgetRead.model_validate(result)


def create_category_budget(
    db: Session, payload: CategoryBudgetCreate, user_id: int | None = None
) -> CategoryBudgetRead:
    """Create or update a category budget atomically in a single transaction."""
    period = date(payload.budget_period.year, payload.budget_period.month, 1)

    stmt = select(CategoryBudget).where(
        CategoryBudget.budget_period == period,
        CategoryBudget.category == payload.category,
    )
    if user_id is not None:
        stmt = stmt.where(CategoryBudget.user_id == user_id)
    cat_budget = db.scalar(stmt)

    if cat_budget is not None:
        cat_budget.amount_paise = payload.amount_paise
        db.commit()
    else:
        cat_budget = CategoryBudget(
            user_id=user_id,
            budget_period=period,
            category=payload.category,
            amount_paise=payload.amount_paise,
        )
        db.add(cat_budget)
        try:
            db.commit()
        except IntegrityError:
            db.rollback()
            existing = db.scalar(stmt)
            if existing is None:
                raise
            existing.amount_paise = payload.amount_paise
            db.commit()
            cat_budget = existing

    db.refresh(cat_budget)
    return CategoryBudgetRead.model_validate(cat_budget)


def get_category_budget(
    db: Session, category: str, month: date, user_id: int | None = None
) -> CategoryBudgetRead | None:
    """Retrieve the category budget for a given category and month."""
    target = date(month.year, month.month, 1)
    stmt = select(CategoryBudget).where(
        CategoryBudget.budget_period == target,
        CategoryBudget.category == category,
    )
    if user_id is not None:
        stmt = stmt.where(CategoryBudget.user_id == user_id)
    result = db.scalar(stmt)
    if result is None:
        return None
    return CategoryBudgetRead.model_validate(result)


def list_category_budgets(
    db: Session, month: date, user_id: int | None = None
) -> list[CategoryBudgetRead]:
    """List all category budgets for a given month."""
    target = date(month.year, month.month, 1)
    stmt = (
        select(CategoryBudget)
        .where(CategoryBudget.budget_period == target)
        .order_by(CategoryBudget.category.asc())
    )
    if user_id is not None:
        stmt = stmt.where(CategoryBudget.user_id == user_id)
    results = db.scalars(stmt).all()
    return [CategoryBudgetRead.model_validate(r) for r in results]


def delete_category_budget(
    db: Session, category: str, month: date, user_id: int | None = None
) -> bool:
    """Delete a category budget."""
    target = date(month.year, month.month, 1)
    stmt = select(CategoryBudget).where(
        CategoryBudget.budget_period == target,
        CategoryBudget.category == category,
    )
    if user_id is not None:
        stmt = stmt.where(CategoryBudget.user_id == user_id)
    cat_budget = db.scalar(stmt)
    if not cat_budget:
        return False
    db.delete(cat_budget)
    db.commit()
    return True


def calculate_monthly_spending(
    db: Session, month: date, user_id: int | None = None
) -> dict:
    """Calculate spending for the monthly budget with proper year rollover."""
    target, next_month = get_month_boundaries(month)

    stmt = select(
        func.coalesce(func.sum(Expense.amount_paise), 0).label("total"),
        func.count(Expense.id).label("count"),
    ).where(
        Expense.expense_date >= target,
        Expense.expense_date < next_month,
    )
    if user_id is not None:
        stmt = stmt.where(Expense.user_id == user_id)

    total, tx_count = db.execute(stmt).one()

    return {
        "total_paise": int(total or 0),
        "transaction_count": int(tx_count or 0),
    }


def calculate_category_spending(
    db: Session, category: str, month: date, user_id: int | None = None
) -> dict:
    """Calculate spending for a category budget with proper year rollover."""
    target, next_month = get_month_boundaries(month)

    stmt = (
        select(
            func.coalesce(func.sum(Expense.amount_paise), 0).label("total"),
            func.count(Expense.id).label("count"),
        )
        .join(Expense.expense_type)
        .where(
            ExpenseType.category == category,
            Expense.expense_date >= target,
            Expense.expense_date < next_month,
        )
    )
    if user_id is not None:
        stmt = stmt.where(Expense.user_id == user_id)

    total, tx_count = db.execute(stmt).one()

    return {
        "total_paise": int(total or 0),
        "transaction_count": int(tx_count or 0),
    }


def delete_monthly_budget(
    db: Session, month: date, user_id: int | None = None
) -> bool:
    """Delete a monthly overall budget."""
    target = date(month.year, month.month, 1)
    stmt = select(Budget).where(Budget.budget_period == target)
    if user_id is not None:
        stmt = stmt.where(Budget.user_id == user_id)
    budget = db.scalar(stmt)
    if not budget:
        return False
    db.delete(budget)
    db.commit()
    return True


def calculate_all_category_spending(
    db: Session, month: date, user_id: int | None = None
) -> dict[str, dict[str, int]]:
    """Aggregate monthly spend across all categories in a single SQL GROUP BY query."""
    target, next_month = get_month_boundaries(month)
    stmt = (
        select(
            ExpenseType.category.label("category"),
            func.coalesce(func.sum(Expense.amount_paise), 0).label("total"),
            func.count(Expense.id).label("tx_count"),
        )
        .join(Expense.expense_type)
        .where(
            Expense.expense_date >= target,
            Expense.expense_date < next_month,
            ExpenseType.category.is_not(None),
        )
        .group_by(ExpenseType.category)
    )
    if user_id is not None:
        stmt = stmt.where(Expense.user_id == user_id)

    rows = db.execute(stmt).all()
    return {
        str(row.category): {
            "total_paise": int(row.total or 0),
            "transaction_count": int(row.tx_count or 0),
        }
        for row in rows
        if row.category
    }


def build_budget_summary(
    db: Session, month: date, user_id: int | None = None
) -> dict:
    """Build complete monthly + category budget summary using two aggregate queries total."""
    budget = get_monthly_budget(db, month, user_id=user_id)
    spending = calculate_monthly_spending(db, month, user_id=user_id)
    if budget:
        remaining = budget.amount_paise - spending["total_paise"]
        percentage = (
            (spending["total_paise"] / budget.amount_paise) * 100
            if budget.amount_paise > 0
            else 0
        )
    else:
        remaining = None
        percentage = None

    category_budgets = list_category_budgets(db, month, user_id=user_id)
    spend_by_cat = calculate_all_category_spending(db, month, user_id=user_id)
    category_spending = {}
    for cb in category_budgets:
        cs = spend_by_cat.get(cb.category, {"total_paise": 0, "transaction_count": 0})
        category_spending[cb.category] = {
            "budget_paise": cb.amount_paise,
            "spent_paise": cs["total_paise"],
            "remaining_paise": cb.amount_paise - cs["total_paise"],
            "percentage_used": (
                round((cs["total_paise"] / cb.amount_paise) * 100, 1)
                if cb.amount_paise > 0
                else 0.0
            ),
            "transaction_count": cs["transaction_count"],
        }

    return {
        "budget": BudgetRead.model_validate(budget) if budget else None,
        "spent": spending["total_paise"],
        "remaining": remaining,
        "percentage_used": round(percentage, 1) if percentage is not None else None,
        "transaction_count": spending["transaction_count"],
        "category_breakdown": category_spending,
    }
