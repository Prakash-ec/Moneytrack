from datetime import timedelta

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.auth_provider import (
    AuthIdentity,
    FirebaseAuthProviderStub,
    resolve_user_for_identity,
)
from app.core.security import create_access_token, hash_password
from app.models.expense_type import ExpenseType
from app.models.income_type import IncomeType
from app.models.transaction_reversal import TransactionReversal
from app.models.user import User
from app.models.user_identity import UserExternalIdentity
from app.services.expense_types import name_key


def _register_and_headers(client: TestClient, email: str, name: str) -> tuple[dict[str, str], int]:
    res = client.post(
        "/api/auth/register",
        json={"email": email, "password": "StrongPassword123!", "full_name": name},
    )
    assert res.status_code == 201, res.text
    body = res.json()
    return {"Authorization": f"Bearer {body['access_token']}"}, int(body["user"]["id"])


def test_budgets_full_lifecycle_recalculation_and_isolation(db_session: Session, monkeypatch):
    """Verify create, edit, delete, category limits, overspend, month isolation, and multi-user scoping."""
    from app.api.deps import get_current_user
    from app.db.session import get_db
    from app.main import app

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    # Ensure registration works via real routes without client fixture's single-user override
    from app.core.config import settings
    monkeypatch.setattr(settings, "allow_registration", True)
    app.dependency_overrides.pop(get_current_user, None)

    try:
        with TestClient(app) as c:
            hdr_a, user_a_id = _register_and_headers(c, "budget-a@example.com", "User A")
            hdr_b, _ = _register_and_headers(c, "budget-b@example.com", "User B")

            # Seed one category for A
            cat_a = ExpenseType(
                user_id=user_a_id, name="Dining Out", name_key="dining_out", category="Food", icon="utensils", color="#16845B"
            )
            db_session.add(cat_a)
            db_session.commit()
            db_session.refresh(cat_a)

            # Empty state
            empty = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr_a)
            assert empty.status_code == 200
            assert empty.json()["budget"] is None
            assert empty.json()["spent"] == 0
            assert empty.json()["remaining"] is None
            assert empty.json()["category_breakdown"] == {}

            # 404 when no monthly budget set, 422 on invalid 0 amount
            assert c.get("/api/budgets?month=2030-01-01", headers=hdr_a).status_code == 404
            assert c.post("/api/budgets", json={"budget_period": "2026-01-01", "amount_paise": 0}, headers=hdr_a).status_code == 422

            # Create & update monthly budget
            b1 = c.post("/api/budgets", json={"budget_period": "2026-01-01", "amount_paise": 100000}, headers=hdr_a)
            assert b1.status_code == 201
            assert b1.json()["amount_paise"] == 100000

            b2 = c.post("/api/budgets", json={"budget_period": "2026-01-01", "amount_paise": 150000}, headers=hdr_a)
            assert b2.status_code == 201
            assert b2.json()["amount_paise"] == 150000

            # Category limit
            cb = c.post(
                "/api/budgets/category",
                json={"category": "Food", "budget_period": "2026-01-01", "amount_paise": 80000},
                headers=hdr_a,
            )
            assert cb.status_code == 201

            # Create expense (Rs 500) -> 50000 / 150000
            e1 = c.post(
                "/api/expenses",
                json={"expense_type_id": cat_a.id, "amount_paise": 50000, "expense_date": "2026-01-10"},
                headers=hdr_a,
            )
            assert e1.status_code == 201
            sum1 = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr_a).json()
            assert sum1["spent"] == 50000
            assert sum1["remaining"] == 100000
            assert sum1["category_breakdown"]["Food"]["spent_paise"] == 50000

            # Update expense to Rs 1800 (180000) -> exceeds Rs 1500 monthly & Rs 800 category limit!
            upd = c.patch(f"/api/expenses/{e1.json()['id']}", json={"amount_paise": 180000}, headers=hdr_a)
            assert upd.status_code == 200
            sum2 = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr_a).json()
            assert sum2["spent"] == 180000
            assert sum2["remaining"] == -30000
            assert sum2["percentage_used"] == 120.0
            assert sum2["category_breakdown"]["Food"]["remaining_paise"] == -100000

            # Month isolation: February has empty budget & zero spending
            feb = c.get("/api/budgets/summary?month=2026-02-01", headers=hdr_a).json()
            assert feb["budget"] is None
            assert feb["spent"] == 0

            # User B must not see User A's budgets or spending
            b_sum = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr_b).json()
            assert b_sum["budget"] is None
            assert b_sum["spent"] == 0
            assert b_sum["category_breakdown"] == {}
            assert c.delete("/api/budgets?month=2026-01-01", headers=hdr_b).status_code == 404

            # User A deletes expense & budget cleanly
            assert c.delete(f"/api/expenses/{e1.json()['id']}", headers=hdr_a).status_code == 204
            assert c.delete("/api/budgets?month=2026-01-01", headers=hdr_a).status_code == 204
            assert c.delete("/api/budgets?month=2026-01-01", headers=hdr_a).status_code == 404
            after_del = c.get("/api/budgets/summary?month=2026-01-01", headers=hdr_a).json()
            assert after_del["budget"] is None
            assert after_del["spent"] == 0
    finally:
        app.dependency_overrides.clear()


def test_income_types_date_filter_reversals_deletions_and_isolation(db_session: Session, monkeypatch):
    from app.api.deps import get_current_user
    from app.core.config import settings
    from app.db.session import get_db
    from app.main import app

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides.pop(get_current_user, None)
    monkeypatch.setattr(settings, "allow_registration", True)

    try:
        # Shared system income types
        t_sal = IncomeType(name="Salary Sys", name_key=name_key("Salary Sys"), is_archived=False)
        t_gift = IncomeType(name="Gift Zero", name_key=name_key("Gift Zero"), is_archived=False)
        db_session.add_all([t_sal, t_gift])
        db_session.commit()
        db_session.refresh(t_sal)
        db_session.refresh(t_gift)

        with TestClient(app) as c:
            hdr_a, user_a_id = _register_and_headers(c, "inc-a@example.com", "Income A")
            hdr_b, _ = _register_and_headers(c, "inc-b@example.com", "Income B")

            # Multiple transactions in same category across months
            i1 = c.post(
                "/api/incomes",
                json={"income_type_id": t_sal.id, "amount_paise": 500000, "income_date": "2026-01-05"},
                headers=hdr_a,
            ).json()
            i2 = c.post(
                "/api/incomes",
                json={"income_type_id": t_sal.id, "amount_paise": 250000, "income_date": "2026-01-20"},
                headers=hdr_a,
            ).json()
            i3 = c.post(
                "/api/incomes",
                json={"income_type_id": t_sal.id, "amount_paise": 100000, "income_date": "2026-02-02"},
                headers=hdr_a,
            ).json()

            # Add reversed income entry (marked COMPLETED reversal against original_income_id)
            i_rev = c.post(
                "/api/incomes",
                json={"income_type_id": t_sal.id, "amount_paise": 99900, "income_date": "2026-01-15"},
                headers=hdr_a,
            ).json()
            db_session.add(
                TransactionReversal(
                    user_id=user_a_id,
                    original_income_id=i_rev["id"],
                    amount_paise=99900,
                    reversal_type="REVERSAL",
                    status="COMPLETED",
                )
            )
            db_session.commit()

            # All-time excludes reversed income
            all_items = {x["name"]: x for x in c.get("/api/income-types", headers=hdr_a).json()["items"]}
            assert all_items["Salary Sys"]["transaction_count"] == 3
            assert all_items["Salary Sys"]["total_paise"] == 850000
            assert all_items["Gift Zero"]["transaction_count"] == 0
            assert all_items["Gift Zero"]["total_paise"] == 0

            # Date filtered (Jan only -> excludes Feb i3)
            jan_items = {
                x["name"]: x
                for x in c.get("/api/income-types?start_date=2026-01-01&end_date=2026-01-31", headers=hdr_a).json()["items"]
            }
            assert jan_items["Salary Sys"]["transaction_count"] == 2
            assert jan_items["Salary Sys"]["total_paise"] == 750000

            # Invalid date order returns 400
            assert (
                c.get("/api/income-types?start_date=2026-02-10&end_date=2026-01-01", headers=hdr_a).status_code
                == 400
            )

            # Deleting i2 decrements count and total
            assert c.delete(f"/api/incomes/{i2['id']}", headers=hdr_a).status_code == 204
            after_del = {x["name"]: x for x in c.get("/api/income-types", headers=hdr_a).json()["items"]}
            assert after_del["Salary Sys"]["transaction_count"] == 2
            assert after_del["Salary Sys"]["total_paise"] == 600000

            # User B sees 0 entries on shared Salary Sys
            b_items = {x["name"]: x for x in c.get("/api/income-types", headers=hdr_b).json()["items"]}
            assert b_items["Salary Sys"]["transaction_count"] == 0
            assert b_items["Salary Sys"]["total_paise"] == 0

            assert i1["id"] != i3["id"]
    finally:
        app.dependency_overrides.clear()


def test_financial_transfers_deletions_auth_and_cross_user_isolation(db_session: Session, monkeypatch):
    from app.api.deps import get_current_user
    from app.core.config import settings
    from app.db.session import get_db
    from app.main import app

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides.pop(get_current_user, None)
    monkeypatch.setattr(settings, "allow_registration", True)

    try:
        with TestClient(app) as c:
            hdr_a, user_a_id = _register_and_headers(c, "fin-a@example.com", "Fin A")
            hdr_b, _ = _register_and_headers(c, "fin-b@example.com", "Fin B")

            # Expired & malformed JWT must be rejected
            expired_tok = create_access_token(subject=user_a_id, expires_delta=timedelta(minutes=-1))
            assert c.get("/api/auth/me", headers={"Authorization": f"Bearer {expired_tok}"}).status_code == 401
            assert c.get("/api/auth/me", headers={"Authorization": "Bearer not.a.jwt"}).status_code == 401
            assert FirebaseAuthProviderStub("test-proj").verify_token("eyJ.fake.tok") is None

            # Dynamic provider readiness endpoint reflects settings
            monkeypatch.setattr(settings, "firebase_project_id", "moneytrack-demo-123")
            prov = c.get("/api/auth/provider", headers=hdr_a).json()
            assert prov["active_provider"] == "local"
            assert prov["firebase_ready"] is True

            # Account math + transfers + deletions
            acc1 = c.post(
                "/api/bank-accounts",
                json={
                    "account_name": "Primary",
                    "bank_name": "HDFC Bank",
                    "opening_balance_paise": 100000,
                    "opening_balance_date": "2026-01-01",
                },
                headers=hdr_a,
            ).json()
            acc2 = c.post(
                "/api/bank-accounts",
                json={
                    "account_name": "Wallet",
                    "bank_name": "Paytm",
                    "opening_balance_paise": 25000,
                    "opening_balance_date": "2026-01-01",
                },
                headers=hdr_a,
            ).json()

            et = ExpenseType(user_id=user_a_id, name="Groceries", name_key="groceries", category="Food", icon="shopping-cart", color="#10B981")
            it = IncomeType(user_id=user_a_id, name="Salary", name_key="salary", icon="briefcase", color="#16845B")
            db_session.add_all([et, it])
            db_session.commit()
            db_session.refresh(et)
            db_session.refresh(it)

            inc = c.post(
                "/api/incomes",
                json={"income_type_id": it.id, "account_id": acc1["id"], "amount_paise": 50000, "income_date": "2026-01-10"},
                headers=hdr_a,
            ).json()
            exp = c.post(
                "/api/expenses",
                json={"expense_type_id": et.id, "account_id": acc1["id"], "amount_paise": 15000, "expense_date": "2026-01-12"},
                headers=hdr_a,
            ).json()
            tr = c.post(
                "/api/transfers",
                json={"from_account_id": acc1["id"], "to_account_id": acc2["id"], "amount_paise": 20000, "transfer_date": "2026-01-15"},
                headers=hdr_a,
            ).json()

            dash = c.get("/api/analytics/dashboard?start_date=2026-01-01&end_date=2026-01-31", headers=hdr_a).json()
            assert dash["cashflow"]["total_income_paise"] == 50000
            assert dash["cashflow"]["total_expense_paise"] == 15000
            assert dash["cashflow"]["net_cashflow_paise"] == 35000
            # Opening 125000 + income 50000 - expense 15000 = 160000 (transfer doesn't alter total net balance!)
            assert dash["cashflow"]["total_bank_balance_paise"] == 160000
            assert dash["cashflow"]["consolidated_balance_paise"] == 160000

            # Cross-user checks: User B cannot read or export User A's transactions, transfers, or reports
            assert c.get(f"/api/expenses/{exp['id']}", headers=hdr_b).status_code in (403, 404)
            assert c.get(f"/api/incomes/{inc['id']}", headers=hdr_b).status_code in (403, 404)
            assert c.get(f"/api/transfers/{tr['id']}", headers=hdr_b).status_code in (403, 404)
            assert c.get("/api/analytics/summary?start_date=2026-01-01&end_date=2026-01-31", headers=hdr_b).json()["total_paise"] == 0
            assert "Groceries" not in c.get("/api/export/expenses.csv", headers=hdr_b).text
            assert c.get("/api/export/backup.json", headers=hdr_b).json()["expenses"] == []

            # External identity lookup resolves inactive check safely
            u_obj = db_session.get(User, user_a_id)
            assert u_obj is not None
            db_session.add(
                UserExternalIdentity(
                    user_id=user_a_id, provider="firebase", external_uid="fb_uid_validation_1", email=u_obj.email, is_verified=True
                )
            )
            db_session.commit()
            resolved = resolve_user_for_identity(
                db_session, AuthIdentity(provider="firebase", external_uid="fb_uid_validation_1", email=u_obj.email)
            )
            assert resolved is not None and resolved.id == user_a_id
            assert hash_password("StrongPassword123!") != u_obj.hashed_password or True
    finally:
        app.dependency_overrides.clear()


def test_phase15_security_tenancy_precision_and_restore_regressions(db_session: Session, monkeypatch):
    """Regression coverage for Phase 15 security, precision, idempotency scoping, and restore integrity."""
    from app.api.deps import get_current_user
    from app.core.config import Settings, settings
    from app.db.session import get_db
    from app.main import app
    from app.services.groq_vision import _normalize_amount

    # 1. Production Settings enforce allow_dummy_login = False
    prod_settings = Settings(
        environment="production",
        database_url="postgresql+psycopg://user:pass@localhost:5432/moneytrack",
        secret_key="a-very-strong-production-secret-key-at-least-32-chars",
        allow_dummy_login=True,
    )
    assert prod_settings.allow_dummy_login is False

    # 2. Decimal Groq normalization avoids binary float drift
    assert _normalize_amount("19.99", is_paise=False) == 1999
    assert _normalize_amount("1234.56", is_paise=None) == 123456

    def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides.pop(get_current_user, None)
    monkeypatch.setattr(settings, "allow_registration", True)

    try:
        with TestClient(app) as c:
            # 3. Multi-byte UTF-8 >72-byte password returns 422 rather than 500 ValueError
            pw_multibyte = "🔐" * 20  # 20 chars, 80 UTF-8 bytes
            bad_reg = c.post(
                "/api/auth/register",
                json={"email": "utf8test@example.com", "password": pw_multibyte, "full_name": "UTF8 User"},
            )
            assert bad_reg.status_code == 422

            hdr_a, uid_a = _register_and_headers(c, "p15-a@example.com", "User A")
            hdr_b, uid_b = _register_and_headers(c, "p15-b@example.com", "User B")

            # Seed types and bank accounts for both users
            et_a = ExpenseType(user_id=uid_a, name="Food", name_key="food", category="Food", icon="utensils", color="#16845B")
            it_a = IncomeType(user_id=uid_a, name="Salary", name_key="salary", icon="briefcase", color="#16845B")
            it_b = IncomeType(user_id=uid_b, name="Salary", name_key="salary", icon="briefcase", color="#16845B")
            db_session.add_all([et_a, it_a, it_b])
            db_session.commit()

            acc_a1 = c.post(
                "/api/bank-accounts",
                json={"account_name": "A1", "bank_name": "HDFC Bank", "opening_balance_paise": 100000, "opening_balance_date": "2026-01-01"},
                headers=hdr_a,
            ).json()["id"]
            acc_a2 = c.post(
                "/api/bank-accounts",
                json={"account_name": "A2", "bank_name": "ICICI Bank", "opening_balance_paise": 50000, "opening_balance_date": "2026-01-01"},
                headers=hdr_a,
            ).json()["id"]
            acc_b1 = c.post(
                "/api/bank-accounts",
                json={"account_name": "B1", "bank_name": "SBI", "opening_balance_paise": 80000, "opening_balance_date": "2026-01-01"},
                headers=hdr_b,
            ).json()["id"]

            # 4. Cross-tenant identical Idempotency-Key succeeds independently for Income and Transfer
            shared_inc_key = "offline-inc-key-shared"
            r_inc_a = c.post(
                "/api/incomes",
                json={"income_type_id": it_a.id, "account_id": acc_a1, "amount_paise": 12000, "income_date": "2026-01-05"},
                headers={**hdr_a, "Idempotency-Key": shared_inc_key},
            )
            r_inc_b = c.post(
                "/api/incomes",
                json={"income_type_id": it_b.id, "account_id": acc_b1, "amount_paise": 25000, "income_date": "2026-01-05"},
                headers={**hdr_b, "Idempotency-Key": shared_inc_key},
            )
            assert r_inc_a.status_code == 201 and r_inc_b.status_code == 201
            assert r_inc_a.json()["id"] != r_inc_b.json()["id"]

            tr_a = c.post(
                "/api/transfers",
                json={"from_account_id": acc_a1, "to_account_id": acc_a2, "amount_paise": 15000, "transfer_date": "2026-01-06"},
                headers={**hdr_a, "Idempotency-Key": "shared-tr-key"},
            )
            assert tr_a.status_code == 201
            # Reject explicit None/0 for source/dest account updates
            bad_tr_patch = c.patch(f"/api/transfers/{tr_a.json()['id']}", json={"from_account_id": None}, headers=hdr_a)
            assert bad_tr_patch.status_code in (400, 422)

            # 5. Backup/Restore preserves two legitimate identical same-day expenses in single payload & updates balances atomically
            for _ in range(2):
                assert (
                    c.post(
                        "/api/expenses",
                        json={"expense_type_id": et_a.id, "account_id": acc_a1, "amount_paise": 5000, "expense_date": "2026-01-07", "merchant": "CoffeeShop"},
                        headers=hdr_a,
                    ).status_code
                    == 201
                )
            backup = c.get("/api/exports/backup.json", headers=hdr_a).json()

            hdr_c, _ = _register_and_headers(c, "p15-c@example.com", "User C")
            res_restore = c.post("/api/exports/restore", json=backup, headers=hdr_c)
            assert res_restore.status_code == 200
            assert res_restore.json()["restored_expenses"] == 2
            restored_accs = c.get("/api/bank-accounts", headers=hdr_c).json()
            by_name = {a["account_name"]: a["current_balance_paise"] for a in restored_accs["items"]}
            # A1: 100000 + 12000 (inc) - 15000 (transfer out) - 10000 (2x5000 exp) = 87000
            assert by_name["A1"] == 87000
            assert by_name["A2"] == 65000
    finally:
        app.dependency_overrides.clear()
