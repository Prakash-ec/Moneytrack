# Firebase Authentication Migration Readiness

## 1. Current Production Authentication (Unchanged)

- MoneyTrack actively uses email/password authentication issuing local HS256 JWT bearer tokens (`auth_provider = "local"` in `backend/app/core/config.py`).
- All existing login, registration, password hashing, and session flows continue functioning without Firebase credentials or external dependencies.

## 2. Backend Pluggable Identity Architecture

- **Configuration (`backend/app/core/config.py`)**:
  - `auth_provider: str = "local"` (`"local"` | `"firebase"`)
  - `firebase_project_id: str | None = None`
- **External Identity Table (`backend/app/models/user_identity.py` & `backend/alembic/versions/0014_identities_and_indexes.py`)**:
  - `UserExternalIdentity` maps `(provider, external_uid)` uniquely to internal `users.id` (`ondelete="CASCADE"`), allowing multiple auth providers or zero-downtime migration without changing ledger ownership (`expense.user_id`, `income.user_id`, `bank_account.user_id`, `budget.user_id` remain integer foreign keys to `users.id`).
- **Provider Abstraction (`backend/app/core/auth_provider.py` & `backend/app/api/deps.py`)**:
  - `AuthIdentity`, `AuthProviderAdapter` protocol (`LocalJwtAuthProvider`, `FirebaseAuthProviderStub`), `get_auth_provider()`, and `resolve_user_for_identity()`.
  - Fail-closed behavior: `FirebaseAuthProviderStub.verify_token()` returns `None` until Firebase Admin ID token cryptographic verification is wired and enabled.
- **Discovery Endpoint (`backend/app/api/routes/auth.py`, `backend/app/schemas/auth.py`)**:
  - `GET /api/auth/provider` returns `ProviderStatusRead` (`active_provider`, `firebase_ready`, `supported_providers`, `linked_providers`).

## 3. Frontend Abstraction

- **`frontend/src/services/authProvider.ts`**: Defines `AuthProviderAdapter` (`kind`, `label`, `signIn`, `signUp`, `signOut`, `getAccessToken`) with `localJwtAuthProvider` active and exported via `getActiveAuthProvider()`.
- **`frontend/src/providers/AuthProvider.tsx`**: Consumes `getActiveAuthProvider()` instead of tightly coupling React UI pages directly to JWT login calls.
- **`frontend/src/pages/SettingsPage.tsx`**: Dynamically derives the Authentication provider label and badge from `/api/auth/provider` (`active_provider`, `firebase_ready`, `linked_providers`), falling back to client session mode when unreachable instead of displaying a hardcoded status.

## 4. Cutover Steps When Enabling Firebase in the Future

1. Add Firebase Admin SDK (`firebase-admin`) and implement ID token signature + `aud`/`iss`/`exp` verification in `FirebaseAuthProvider`.
2. Deploy Alembic migration `0014_identities_and_indexes.py` to create `user_external_identities`.
3. Provision Firebase project credentials cleanly via environment secrets (never commit service account keys) and verify existing users link smoothly by verified email or explicit account link before switching `AUTH_PROVIDER=firebase`.
4. Swap `getActiveAuthProvider()` in `frontend/src/services/authProvider.ts` to the Firebase Web/Capacitor adapter returning verified ID tokens.
