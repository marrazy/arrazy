"""Make an account for arrazy.com/tools. Asks for the password, so it never lands in the shell history.

    docker compose exec -w /app/src backend python -m api.create_user friend@example.com
"""

import asyncio
import getpass
import sys

from fastapi_users import InvalidPasswordException, schemas
from fastapi_users.db import SQLAlchemyUserDatabase
from fastapi_users.exceptions import UserAlreadyExists

from api.db import User, create_tables, session_maker
from api.routers.auth import MIN_PASSWORD_LENGTH, UserManager


async def create_user(email: str, password: str) -> User:
    await create_tables()
    async with session_maker() as session:
        manager = UserManager(SQLAlchemyUserDatabase(session, User))
        return await manager.create(schemas.BaseUserCreate(email=email, password=password))


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python -m api.create_user EMAIL")
    email = sys.argv[1]
    password = getpass.getpass(f"Password for {email} (at least {MIN_PASSWORD_LENGTH} characters): ")
    try:
        asyncio.run(create_user(email, password))
    except UserAlreadyExists:
        sys.exit(f"{email} already has an account")
    except InvalidPasswordException as error:
        sys.exit(error.reason)
    print(f"Made an account for {email}")
