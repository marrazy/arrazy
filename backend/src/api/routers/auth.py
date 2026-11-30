"""Login for arrazy.com/tools. There is no sign-up on purpose: make accounts with
`python -m api.create_user` on the server.

POST /v1/auth/login    form fields "username" (the email) and "password". Sets the login cookie.
POST /v1/auth/logout   removes the login cookie
GET  /v1/users/me      the logged in account, or 401
"""

import uuid

from fastapi import APIRouter, Depends
from fastapi_users import (
    BaseUserManager,
    FastAPIUsers,
    InvalidPasswordException,
    UUIDIDMixin,
    schemas,
)
from fastapi_users.authentication import AuthenticationBackend, CookieTransport, JWTStrategy
from fastapi_users.db import SQLAlchemyUserDatabase

from api.config import settings
from api.db import User, get_user_db

TOKEN_LIFETIME_SECONDS = 30 * 24 * 60 * 60
MIN_PASSWORD_LENGTH = 12


class UserManager(UUIDIDMixin, BaseUserManager[User, uuid.UUID]):
    async def validate_password(self, password: str, user: object) -> None:
        if len(password) < MIN_PASSWORD_LENGTH:
            raise InvalidPasswordException(f"Use at least {MIN_PASSWORD_LENGTH} characters")


async def get_user_manager(user_db: SQLAlchemyUserDatabase = Depends(get_user_db)):
    yield UserManager(user_db)


def get_jwt_strategy() -> JWTStrategy:
    return JWTStrategy(secret=settings.auth_secret, lifetime_seconds=TOKEN_LIFETIME_SECONDS)


auth_backend = AuthenticationBackend(
    name="cookie",
    # HttpOnly, Secure and SameSite=Lax by default. No domain, so only api.arrazy.com ever gets it.
    transport=CookieTransport(cookie_name="arrazy_auth", cookie_max_age=TOKEN_LIFETIME_SECONDS),
    get_strategy=get_jwt_strategy,
)

fastapi_users = FastAPIUsers[User, uuid.UUID](get_user_manager, [auth_backend])
# Use this on every route a tool needs: Depends(current_user)
current_user = fastapi_users.current_user(active=True)

router = APIRouter()
router.include_router(fastapi_users.get_auth_router(auth_backend), prefix="/auth", tags=["auth"])


@router.get("/users/me", response_model=schemas.BaseUser[uuid.UUID], tags=["users"])
async def me(user: User = Depends(current_user)) -> User:
    return user
