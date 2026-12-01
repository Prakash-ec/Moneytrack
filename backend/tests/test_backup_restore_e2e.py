"""Phase 12 Data Export, Backup & Restore E2E Audit Suite."""

import json

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.session import get_db
from app.main import app
from app.models.expense import Expense
from app.models.expense_type import ExpenseType
from app.models.income_type import IncomeType


def _register(client: TestClient, email: str, name: str) -> tuple[dict[str, str], int]:
    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": "BackupStrongPass123!", "full_name": name},
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return {"Authorization": f"Bearer {body['access_token']}"}, int(body["user"]["id"])


def test_export_backup_restore_roundtrip_dedup_rollback_and_isolation(db_session: Session, monkeypatch):
    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides.pop(get_current_user, None)
    monkeypatch.setattr(settings, "allow_registration", True)

    try:
        with TestClient(app) as c:
            hdr_a, uid_a = _register(c, "backup-a@example.com", "User A")
            hdr_b, _ = _register(c, "backup-b@example.com", "User B")

            et_a = ExpenseType(user_id=uid_a, name="Groceries A", name_key="groceries_a", category="Food", icon="shopping-cart", color="#16845B")
            it_a = IncomeType(user_id=uid_a, name="Salary A", name_key="salary_a", icon="briefcase", color="#16845B")
            db_session.add_all([et_a, it_a])
            db_session.commit()
            db_session.refresh(et_a)
            db_session.refresh(it_a)

            acc1 = c.post(
                "/api/bank-accounts",
                json={"account_name": "Primary A", "bank_name": "HDFC", "account_number_mask": "XX1111", "opening_balance_paise": 500000, "opening_balance_date": "2026-01-01"},
                headers=hdr_a,
            ).json()
            acc2 = c.post(
                "/api/bank-accounts",
                json={"account_name": "Wallet A", "bank_name": "Paytm", "account_number_mask": "XX2222", "opening_balance_paise": 50000, "opening_balance_date": "2026-01-01"},
                headers=hdr_a,
            ).json()

            c.post("/api/budgets", json={"budget_period": "2026-01-01", "amount_paise": 200000}, headers=hdr_a)
            c.post("/api/budgets/category", json={"category": "Food", "budget_period": "2026-01-01", "amount_paise": 100000}, headers=hdr_a)
            c.post("/api/incomes", json={"income_type_id": it_a.id, "account_id": acc1["id"], "amount_paise": 300000, "income_date": "2026-01-05", "payer": "Employer"}, headers=hdr_a)
            c.post("/api/expenses", json={"expense_type_id": et_a.id, "account_id": acc1["id"], "amount_paise": 45000, "expense_date": "2026-01-10", "merchant": "Fresh Mart"}, headers=hdr_a)
            c.post("/api/transfers", json={"from_account_id": acc1["id"], "to_account_id": acc2["id"], "amount_paise": 100000, "transfer_date": "2026-01-12"}, headers=hdr_a)

            # 1. CSV Export check & isolation
            csv_a = c.get("/api/exports/expenses.csv", headers=hdr_a)
            assert csv_a.status_code == 200
            assert "Fresh Mart" in csv_a.text and "450.00" in csv_a.text
            csv_b = c.get("/api/exports/expenses.csv", headers=hdr_b)
            assert "Fresh Mart" not in csv_b.text

            # 2. JSON v2 backup check & secret hygiene
            bkp_res = c.get("/api/exports/backup.json", headers=hdr_a)
            assert bkp_res.status_code == 200
            bkp_text = bkp_res.text
            assert "hashed_password" not in bkp_text
            assert "secret_key" not in bkp_text.lower()
            bkp = json.loads(bkp_text)
            assert bkp["schema_version"] == 2
            assert len(bkp["expenses"]) == 1
            assert len(bkp["incomes"]) == 1
            assert len(bkp["transfers"]) == 1
            assert len(bkp["bank_accounts"]) == 2
            assert len(bkp["budgets"]) == 1
            assert len(bkp["category_budgets"]) == 1

            # 3. Restore v2 into User B (isolated tenant!)
            r_b1 = c.post("/api/exports/restore", json=bkp, headers=hdr_b)
            assert r_b1.status_code == 200, r_b1.text
            rb1_data = r_b1.json()
            assert rb1_data["restored_expenses"] == 1
            assert rb1_data["restored_incomes"] == 1
            assert rb1_data["restored_transfers"] == 1
            assert rb1_data["restored_accounts"] == 2
            assert rb1_data["restored_budgets"] == 1
            assert rb1_data["restored_category_budgets"] == 1

            # Balance after restore for B: acc1 (500k + 300k - 45k - 100k = 655k) + acc2 (50k + 100k = 150k) = 805k
            dash_b = c.get("/api/analytics/dashboard?start_date=2026-01-01&end_date=2026-01-31", headers=hdr_b).json()
            assert dash_b["cashflow"]["total_bank_balance_paise"] == 805000

            # 4. Duplicate restore into User B must skip duplicates without inflating balances
            r_b2 = c.post("/api/exports/restore", json=bkp, headers=hdr_b)
            assert r_b2.status_code == 200, r_b2.text
            assert r_b2.json()["restored_expenses"] == 0
            assert r_b2.json()["skipped_expenses"] == 1
            assert r_b2.json()["restored_incomes"] == 0
            assert r_b2.json()["restored_transfers"] == 0
            dash_b2 = c.get("/api/analytics/dashboard?start_date=2026-01-01&end_date=2026-01-31", headers=hdr_b).json()
            assert dash_b2["cashflow"]["total_bank_balance_paise"] == 805000

            # 5. Corrupt backup row mid-payload must rollback atomically without inserting partial rows
            corrupt_bkp = json.loads(json.dumps(bkp))
            corrupt_bkp["expense_types"].append({"id": 9999, "name": "TempShouldRollback", "color": "#000000", "icon": "tag"})
            corrupt_bkp["expenses"].append({"expense_type_id": 9999, "amount_paise": 5000, "expense_date": "2026-01-20", "merchant": "ValidRowBeforeCrash"})
            corrupt_bkp["expenses"].append({"expense_type_id": 9999, "amount_paise": -100, "expense_date": "2026-01-21", "merchant": "BadRow"})

            pre_exp_count = db_session.query(Expense).count()
            r_bad = c.post("/api/exports/restore", json=corrupt_bkp, headers=hdr_b)
            assert r_bad.status_code == 400
            assert db_session.query(Expense).count() == pre_exp_count
    finally:
        app.dependency_overrides.clear()
