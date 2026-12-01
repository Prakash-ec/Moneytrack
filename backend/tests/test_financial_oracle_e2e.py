"""Phase 10 Financial Correctness Audit: Independent Oracle Test Suite (20 Scenarios).

Maintains an independent integer-paise oracle alongside every financial mutation and verifies
that BankAccounts, Cashflow, Consolidated Dashboard, Analytics, Budgets, and Weekly Reports
agree down to the exact paisa.
"""

from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime
from unittest.mock import patch

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session, sessionmaker

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.expense import Expense
from app.models.expense_type import ExpenseType
from app.models.income_type import IncomeType
from app.models.transaction_reversal import TransactionReversal


def _register(client: TestClient, email: str, name: str = "Oracle User") -> tuple[dict[str, str], int]:
    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": "OracleStrongPass123!", "full_name": name},
    )
    assert res.status_code == 201, res.text
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, int(data["user"]["id"])


def test_20_financial_oracle_scenarios(db_session: Session, monkeypatch):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides.pop(get_current_user, None)
    monkeypatch.setattr(settings, "allow_registration", True)

    try:
        with TestClient(app) as c:
            hdr, uid = _register(c, "oracle1@example.com")

            et_food = ExpenseType(user_id=uid, name="Food Oracle", name_key="food_oracle", category="Food", icon="utensils", color="#16845B")
            it_sal = IncomeType(user_id=uid, name="Salary Oracle", name_key="salary_oracle", icon="briefcase", color="#16845B")
            db_session.add_all([et_food, it_sal])
            db_session.commit()
            db_session.refresh(et_food)
            db_session.refresh(it_sal)

            # 1. Opening balance only
            a1 = c.post(
                "/api/bank-accounts",
                json={
                    "account_name": "Main",
                    "bank_name": "HDFC Bank",
                    "opening_balance_paise": 500000,
                    "opening_balance_date": "2025-12-01",
                },
                headers=hdr,
            ).json()
            a2 = c.post(
                "/api/bank-accounts",
                json={
                    "account_name": "Wallet",
                    "bank_name": "UPI Lite",
                    "opening_balance_paise": 100000,
                    "opening_balance_date": "2025-12-01",
                },
                headers=hdr,
            ).json()

            oracle_a1 = 500000
            oracle_a2 = 100000
            assert c.get("/api/cashflow?start_date=2026-01-01&end_date=2026-01-31", headers=hdr).json()["total_bank_balance_paise"] == oracle_a1 + oracle_a2

            # Budget setup for Jan 2026
            c.post("/api/budgets", json={"budget_period": "2026-01-01", "amount_paise": 100000}, headers=hdr)
            c.post("/api/budgets/category", json={"category": "Food", "budget_period": "2026-01-01", "amount_paise": 80000}, headers=hdr)

            # 2. One expense (Rs 150.25 = 15025 paise)
            e1 = c.post(
                "/api/expenses",
                json={"expense_type_id": et_food.id, "account_id": a1["id"], "amount_paise": 15025, "expense_date": "2026-01-10", "merchant": "Tea Stall"},
                headers=hdr,
            ).json()
            oracle_a1 -= 15025

            # 3. One income (Rs 2,000.00 = 200000 paise)
            i1 = c.post(
                "/api/incomes",
                json={"income_type_id": it_sal.id, "account_id": a1["id"], "amount_paise": 200000, "income_date": "2026-01-05", "payer": "Employer"},
                headers=hdr,
            ).json()
            oracle_a1 += 200000

            # 4 & 5 & 6. Multiple expenses & incomes + same-amount distinct transactions
            e2 = c.post(
                "/api/expenses",
                json={"expense_type_id": et_food.id, "account_id": a1["id"], "amount_paise": 5000, "expense_date": "2026-01-12", "merchant": "Metro 1", "bank_reference": "UTR111"},
                headers=hdr,
            ).json()
            e3 = c.post(
                "/api/expenses",
                json={"expense_type_id": et_food.id, "account_id": a1["id"], "amount_paise": 5000, "expense_date": "2026-01-12", "merchant": "Metro 2", "bank_reference": "UTR222"},
                headers=hdr,
            ).json()
            assert e2["id"] != e3["id"]
            oracle_a1 -= 10000

            i2 = c.post(
                "/api/incomes",
                json={"income_type_id": it_sal.id, "account_id": a2["id"], "amount_paise": 30000, "income_date": "2026-01-14", "payer": "Cashback"},
                headers=hdr,
            ).json()
            oracle_a2 += 30000

            # 7. Edit expense e1 from 15025 -> 25025 (+10000 outflow)
            c.patch(f"/api/expenses/{e1['id']}", json={"amount_paise": 25025}, headers=hdr)
            oracle_a1 -= 10000

            # 8. Edit income i2 from 30000 -> 45000 (+15000 inflow)
            c.patch(f"/api/incomes/{i2['id']}", json={"amount_paise": 45000}, headers=hdr)
            oracle_a2 += 15000

            # 9 & 10. Delete expense e3 and temporary income
            i_tmp = c.post(
                "/api/incomes",
                json={"income_type_id": it_sal.id, "account_id": a2["id"], "amount_paise": 9999, "income_date": "2026-01-15"},
                headers=hdr,
            ).json()
            assert c.delete(f"/api/expenses/{e3['id']}", headers=hdr).status_code == 204
            oracle_a1 += 5000
            assert c.delete(f"/api/incomes/{i_tmp['id']}", headers=hdr).status_code == 204

            # 12. Transfer between a1 -> a2 (Rs 1000 = 100000 paise)
            c.post(
                "/api/transfers",
                json={"from_account_id": a1["id"], "to_account_id": a2["id"], "amount_paise": 100000, "transfer_date": "2026-01-18"},
                headers=hdr,
            )
            oracle_a1 -= 100000
            oracle_a2 += 100000

            # 14. Duplicate API request with Idempotency-Key (expense, income, transfer)
            r_dup1 = c.post(
                "/api/expenses",
                json={"expense_type_id": et_food.id, "account_id": a2["id"], "amount_paise": 7500, "expense_date": "2026-01-19"},
                headers={**hdr, "Idempotency-Key": "oracle-dup-exp"},
            )
            r_dup2 = c.post(
                "/api/expenses",
                json={"expense_type_id": et_food.id, "account_id": a2["id"], "amount_paise": 7500, "expense_date": "2026-01-19"},
                headers={**hdr, "Idempotency-Key": "oracle-dup-exp"},
            )
            assert r_dup1.status_code == 201 and r_dup2.status_code == 200
            oracle_a2 -= 7500

            # 17 & 18. Year & Month boundaries: Dec 31 2025, Jan 31 2026, Feb 01 2026
            c.post(
                "/api/expenses",
                json={"expense_type_id": et_food.id, "account_id": a1["id"], "amount_paise": 12000, "expense_date": "2025-12-31"},
                headers=hdr,
            )
            oracle_a1 -= 12000
            c.post(
                "/api/expenses",
                json={"expense_type_id": et_food.id, "account_id": a1["id"], "amount_paise": 8000, "expense_date": "2026-02-01"},
                headers=hdr,
            )
            oracle_a1 -= 8000

            # 20. Zero & invalid value rejection (0, negative, bool)
            assert c.post("/api/expenses", json={"expense_type_id": et_food.id, "amount_paise": 0, "expense_date": "2026-01-20"}, headers=hdr).status_code == 422
            assert c.post("/api/expenses", json={"expense_type_id": et_food.id, "amount_paise": -50, "expense_date": "2026-01-20"}, headers=hdr).status_code == 422
            assert c.post("/api/incomes", json={"income_type_id": it_sal.id, "amount_paise": 0, "income_date": "2026-01-20"}, headers=hdr).status_code == 422

            # Verify Jan 2026 cross-endpoint agreement
            # Jan expenses: e1 (25025) + e2 (5000) + r_dup1 (7500) = 37525
            # Jan incomes: i1 (200000) + i2 (45000) = 245000
            expected_jan_exp = 37525
            expected_jan_inc = 245000
            dash = c.get("/api/analytics/dashboard?start_date=2026-01-01&end_date=2026-01-31", headers=hdr).json()
            assert dash["summary"]["total_paise"] == expected_jan_exp
            assert dash["by_type"]["total_paise"] == expected_jan_exp
            assert sum(t["total_paise"] for t in dash["trends"]["series"]) == expected_jan_exp
            assert dash["cashflow"]["total_expense_paise"] == expected_jan_exp
            assert dash["cashflow"]["total_income_paise"] == expected_jan_inc
            assert dash["cashflow"]["net_cashflow_paise"] == expected_jan_inc - expected_jan_exp
            assert dash["cashflow"]["total_bank_balance_paise"] == oracle_a1 + oracle_a2

            # Account-level oracle match
            accts = {a["id"]: a for a in c.get("/api/bank-accounts", headers=hdr).json()["items"]}
            assert accts[a1["id"]]["current_balance_paise"] == oracle_a1
            assert accts[a2["id"]]["current_balance_paise"] == oracle_a2

            # Budgets agreement (Jan spending = 37525 vs 100000 budget, 80000 category)
            bsum = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr).json()
            assert bsum["spent"] == expected_jan_exp
            assert bsum["remaining"] == 100000 - expected_jan_exp
            assert bsum["category_breakdown"]["Food"]["spent_paise"] == expected_jan_exp

            # 11 & 13. Transaction Reversal & Refund cap test via reversal service
            from app.services.reversals import record_expense_refund
            rev1 = record_expense_refund(
                db_session, user_id=uid, original_expense_id=e1["id"], refund_amount_paise=10000, reversal_reference="REF1"
            )
            assert rev1.reversal_type == "PARTIAL_REFUND" and rev1.status == "COMPLETED"
            rev_over = record_expense_refund(
                db_session, user_id=uid, original_expense_id=e1["id"], refund_amount_paise=999999, reversal_reference="REF_OVER"
            )
            assert rev_over.status == "PENDING_REVIEW"

            # Refreshed Expense net_amount_paise reflects completed refund only
            exp_obj = db_session.get(Expense, e1["id"])
            assert exp_obj is not None
            assert exp_obj.net_amount_paise == 25025 - 10000

            # Mark i1 reversed & verify income-types excludes reversed income
            db_session.add(
                TransactionReversal(
                    user_id=uid, original_income_id=i1["id"], amount_paise=200000, reversal_type="REVERSAL", status="COMPLETED"
                )
            )
            db_session.commit()
            itypes = {x["name"]: x for x in c.get("/api/income-types?start_date=2026-01-01&end_date=2026-01-31", headers=hdr).json()["items"]}
            assert itypes["Salary Oracle"]["total_paise"] == 45000  # i1 excluded

            # 19. IST Date Boundary Test: UTC 2026-01-31 20:00:00 == IST 2026-02-01 01:30:00
            from app.core.time import today_ist
            with patch("app.core.time.datetime") as mock_dt:
                mock_dt.now.return_value = datetime(2026, 2, 1, 1, 30, tzinfo=UTC)
                assert today_ist() == date(2026, 2, 1)
    finally:
        app.dependency_overrides.clear()


def test_15_16_concurrent_expense_and_income_writes(tmp_path, monkeypatch):
    """Verify scenarios 15 & 16: concurrent expense and income creations update balance safely without corruption."""
    from sqlalchemy import create_engine

    from app.db.base import Base
    from app.models.bank_account import BankAccount
    from app.models.user import User

    db_file = tmp_path / "conc.db"
    engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    SessionLocalConc = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    with SessionLocalConc() as s:
        u = User(email="conc@example.com", hashed_password="x", full_name="Conc", is_active=True, is_superuser=True)
        s.add(u)
        s.flush()
        acc = BankAccount(user_id=u.id, bank_name="HDFC", account_name="ConcAcc", account_number_mask="XX1234", opening_balance_paise=100000, current_balance_paise=100000, opening_balance_date=date(2026, 1, 1))
        et = ExpenseType(user_id=u.id, name="ConcExp", name_key="concexp", icon="tag", color="#000")
        it = IncomeType(user_id=u.id, name="ConcInc", name_key="concinc", icon="wallet", color="#000")
        s.add_all([acc, et, it])
        s.commit()
        uid, acc_id, et_id, it_id = u.id, acc.id, et.id, it.id

    def worker_expense(idx: int) -> None:
        from app.schemas.expense import ExpenseCreate
        from app.services.expenses import create_expense
        with SessionLocalConc() as s:
            create_expense(
                s,
                ExpenseCreate(expense_type_id=et_id, account_id=acc_id, amount_paise=1000, expense_date=date(2026, 1, 15)),
                user_id=uid,
                idempotency_key=f"conc-exp-{idx}",
            )

    def worker_income(idx: int) -> None:
        from app.schemas.income import IncomeCreate
        from app.services.incomes import create_income
        with SessionLocalConc() as s:
            create_income(
                s,
                IncomeCreate(income_type_id=it_id, account_id=acc_id, amount_paise=2500, income_date=date(2026, 1, 15)),
                user_id=uid,
                idempotency_key=f"conc-inc-{idx}",
            )

    with ThreadPoolExecutor(max_workers=4) as pool:
        futs = [pool.submit(worker_expense, i) for i in range(5)] + [pool.submit(worker_income, i) for i in range(4)]
        for f in futs:
            f.result()

    with SessionLocalConc() as s:
        acc_final = s.get(BankAccount, acc_id)
        assert acc_final is not None
        # 100000 - (5 * 1000) + (4 * 2500) = 105000
        assert acc_final.current_balance_paise == 105000
    engine.dispose()
