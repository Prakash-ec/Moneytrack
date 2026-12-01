from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.user import User
from app.models.user_identity import UserExternalIdentity
from app.schemas.auth import (
    DummyLoginRequest,
    ProviderStatusRead,
    SetupStatusRead,
    Token,
    UserCreate,
    UserLogin,
    UserRead,
)
from app.services import auth as service
from app.services.errors import ConflictError

settings = get_settings()
router = APIRouter(prefix="/auth", tags=["Authentication"])


def _build_token_response(user: User, token: str) -> Token:
    expires_in = get_settings().access_token_expire_minutes * 60
    return Token(
        access_token=token,
        token_type="bearer",
        expires_in_seconds=expires_in,
        user=UserRead.model_validate(user),
    )


@router.get("/setup-status", response_model=SetupStatusRead, summary="Check instance configuration status")
def setup_status(db: Session = Depends(get_db)) -> SetupStatusRead:
    return service.get_setup_status(db)


@router.post(
    "/register",
    response_model=Token,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new user account",
)
def register(data: UserCreate, db: Session = Depends(get_db)) -> Token:
    try:
        user, token = service.register_user(db, data)
    except ConflictError as e:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(e)) from e

    return _build_token_response(user, token)


@router.post("/login", response_model=Token, summary="Log in with email and password")
def login(data: UserLogin, db: Session = Depends(get_db)) -> Token:
    try:
        user, token = service.authenticate_user(db, data)
    except service.AuthenticationError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
            headers={"WWW-Authenticate": "Bearer"},
        ) from e

    return _build_token_response(user, token)


@router.post(
    "/dummy-login",
    response_model=Token,
    summary="Sign in with a temporary demo account until external auth is enabled",
)
def dummy_login(
    data: DummyLoginRequest | None = None,
    db: Session = Depends(get_db),
) -> Token:
    try:
        user, token = service.dummy_login(db, full_name=data.full_name if data else None)
    except service.DummyLoginDisabledError as e:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(e)) from e
    except service.AuthenticationError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(e),
            headers={"WWW-Authenticate": "Bearer"},
        ) from e

    return _build_token_response(user, token)


@router.get("/me", response_model=UserRead, summary="Get current authenticated user profile")
def me(current_user: User = Depends(get_current_user)) -> UserRead:
    return UserRead.model_validate(current_user)


@router.get("/provider", response_model=ProviderStatusRead, summary="Inspect active authentication provider readiness")
def auth_provider_status(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ProviderStatusRead:
    from sqlalchemy import select

    linked = ["local"]
    ext_rows = list(
        db.scalars(
            select(UserExternalIdentity.provider).where(
                UserExternalIdentity.user_id == current_user.id
            )
        ).all()
    )
    for prov in ext_rows:
        if prov not in linked:
            linked.append(prov)
    return ProviderStatusRead(
        active_provider=settings.auth_provider,
        firebase_ready=bool(settings.firebase_project_id),
        supported_providers=["local", "firebase"],
        linked_providers=linked,
    )
