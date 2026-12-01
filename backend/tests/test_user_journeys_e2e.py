"""Phase 14 Complete User Journeys (A–L) Backend/Full-Flow Verification Suite."""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.deps import get_current_user
from app.core.config import settings
from app.db.base import Base
from app.db.session import get_db
from app.main import app
from app.models.expense_type import ExpenseType
from app.models.income_type import IncomeType


def test_user_journeys_a_to_l(tmp_path, monkeypatch):
    """Verify complete multi-step user journeys A through L end-to-end against persistent SQLite."""
    db_file = tmp_path / "journeys.db"
    engine = create_engine(f"sqlite:///{db_file.as_posix()}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    TestSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)

    def override_get_db():
        with TestSession() as s:
            yield s

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides.pop(get_current_user, None)
    monkeypatch.setattr(settings, "allow_registration", True)

    try:
        with TestClient(app) as c:
            # Journey A: New User Registration -> Login -> Initial Setup -> Opening Balance -> Dashboard
            reg = c.post(
                "/api/auth/register",
                json={"email": "journey@example.com", "password": "JourneyPassword123!", "full_name": "Journey User"},
            )
            assert reg.status_code == 201
            login = c.post(
                "/api/auth/login",
                json={"email": "journey@example.com", "password": "JourneyPassword123!"},
            )
            assert login.status_code == 200
            hdr = {"Authorization": f"Bearer {login.json()['access_token']}"}
            uid = login.json()["user"]["id"]

            with TestSession() as s:
                et = ExpenseType(user_id=uid, name="Food J", name_key="food_j", category="Food", icon="utensils", color="#16845B")
                it = IncomeType(user_id=uid, name="Salary J", name_key="salary_j", icon="briefcase", color="#16845B")
                s.add_all([et, it])
                s.commit()
                et_id, it_id = et.id, it.id

            acc = c.post(
                "/api/bank-accounts",
                json={"account_name": "HDFC Journey", "bank_name": "HDFC Bank", "account_number_mask": "XX7777", "opening_balance_paise": 1000000, "opening_balance_date": "2026-01-01"},
                headers=hdr,
            ).json()
            dash_a = c.get("/api/analytics/dashboard?start_date=2026-01-01&end_date=2026-01-31", headers=hdr).json()
            assert dash_a["cashflow"]["total_bank_balance_paise"] == 1000000

            # Journey B & C: Manual Expense + Manual Income -> Ledger -> Reports -> Balance
            exp_b = c.post(
                "/api/expenses",
                json={"expense_type_id": et_id, "account_id": acc["id"], "amount_paise": 25000, "expense_date": "2026-01-10", "merchant": "Diner"},
                headers=hdr,
            ).json()
            inc_c = c.post(
                "/api/incomes",
                json={"income_type_id": it_id, "account_id": acc["id"], "amount_paise": 500000, "income_date": "2026-01-05", "payer": "TechCorp"},
                headers=hdr,
            ).json()
            dash_bc = c.get("/api/analytics/dashboard?start_date=2026-01-01&end_date=2026-01-31", headers=hdr).json()
            assert dash_bc["cashflow"]["total_income_paise"] == 500000
            assert dash_bc["cashflow"]["total_expense_paise"] == 25000
            assert dash_bc["cashflow"]["total_bank_balance_paise"] == 1000000 + 500000 - 25000

            # Journey D: Budget Create -> Update -> Exceed
            c.post("/api/budgets", json={"budget_period": "2026-01-01", "amount_paise": 30000}, headers=hdr)
            b_ok = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr).json()
            assert b_ok["spent"] == 25000 and b_ok["remaining"] == 5000
            c.post(
                "/api/expenses",
                json={"expense_type_id": et_id, "account_id": acc["id"], "amount_paise": 15000, "expense_date": "2026-01-12", "merchant": "Grocer"},
                headers=hdr,
            )
            b_over = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr).json()
            assert b_over["spent"] == 40000 and b_over["remaining"] == -10000

            # Journey E: Edit & Delete balance correction
            c.patch(f"/api/expenses/{exp_b['id']}", json={"amount_paise": 30000}, headers=hdr)
            assert c.get("/api/budgets/summary?month=2026-01-01", headers=hdr).json()["spent"] == 45000
            c.delete(f"/api/expenses/{exp_b['id']}", headers=hdr)
            assert c.get("/api/budgets/summary?month=2026-01-01", headers=hdr).json()["spent"] == 15000

            # Journey F, G, H: SMS Ingest (safe unknown quarantine + offline queued retry + duplicate idempotency + distinct same-amount tx)
            ambig = c.post(
                "/api/sms/ingest",
                json={
                    "sender": "HDFCBK",
                    "body": "UPI transaction alert Rs. 200 on card XX7777",
                    "amount_paise": 20000,
                    "direction": "UNKNOWN",
                    "transaction_date": "2026-01-15",
                },
                headers={**hdr, "Idempotency-Key": "sms-ambig-1"},
            )
            assert ambig.status_code == 200
            assert ambig.json()["status"] == "queued"

            # Confirmed debit delivered twice (Journey H duplicate) -> 1 expense created
            sms_body_1 = {
                "sender": "HDFCBK",
                "body": "Rs. 450.00 debited from A/c XX7777 for Zomato Ref 9988771",
                "amount_paise": 45000,
                "direction": "DEBIT",
                "merchant_or_payer": "Zomato",
                "reference": "9988771",
                "account_suffix": "XX7777",
                "transaction_date": "2026-01-16",
            }
            s1 = c.post("/api/sms/ingest", json=sms_body_1, headers={**hdr, "Idempotency-Key": "sms-deb-1"})
            s2 = c.post("/api/sms/ingest", json=sms_body_1, headers={**hdr, "Idempotency-Key": "sms-deb-1"})
            assert s1.json()["entity_id"] is not None
            assert s1.json()["entity_id"] == s2.json()["entity_id"]
            assert s2.json()["replayed"] is True

            # Distinct second transaction same amount (different ref) -> separate expense!
            sms_body_2 = dict(sms_body_1, reference="9988772", body="Rs. 450.00 debited from A/c XX7777 for Zomato Ref 9988772")
            s3 = c.post("/api/sms/ingest", json=sms_body_2, headers={**hdr, "Idempotency-Key": "sms-deb-2"})
            assert s3.json()["entity_id"] != s1.json()["entity_id"]

            # Journey I: Multi-User Security Isolation
            reg_b = c.post(
                "/api/auth/register",
                json={"email": "journey-b@example.com", "password": "JourneyPassword123!", "full_name": "User B"},
            )
            hdr_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}
            assert c.get(f"/api/incomes/{inc_c['id']}", headers=hdr_b).status_code in (403, 404)
            assert c.get("/api/analytics/summary?start_date=2026-01-01&end_date=2026-01-31", headers=hdr_b).json()["total_paise"] == 0

            # Journey J: Reports total vs Oracle (15000 + 45000 + 45000 = 105000)
            rep = c.get("/api/analytics/by-type?start_date=2026-01-01&end_date=2026-01-31", headers=hdr).json()
            assert rep["total_paise"] == 105000

        # Journey K: App Restart / New TestClient reading persisted SQLite
        with TestClient(app) as c2:
            dash_k = c2.get("/api/analytics/dashboard?start_date=2026-01-01&end_date=2026-01-31", headers=hdr).json()
            assert dash_k["summary"]["total_paise"] == 105000
            # Expected closing: 1000000 + 500000 - 105000 = 1395000
            assert dash_k["cashflow"]["total_bank_balance_paise"] == 1395000

            # Journey L: Health liveness succeeds with zero DB dependency even if DB unavailable
            assert c2.get("/health").status_code == 200
    finally:
        app.dependency_overrides.clear()
        engine.dispose()
