"""Make an account for arrazy.com/tools. Asks for the password, so it never lands in the shell history.

    docker compose exec -w /app/src backend python -m api.create_user friend@example.com
    docker compose exec -w /app/src backend python -m api.create_user --admin you@example.com

--admin makes an admin, who can use every tool and make accounts at arrazy.com/tools/accounts.
If the account already exists, --admin turns it into an admin and keeps its password.
Accounts made without --admin can't use any tool until an admin gives them one.
"""

import asyncio
import getpass
import sys

from fastapi_users import InvalidPasswordException, schemas
from fastapi_users.db import SQLAlchemyUserDatabase
from fastapi_users.exceptions import UserAlreadyExists

from api.db import User, create_tables, session_maker
from api.routers.auth import MIN_PASSWORD_LENGTH, UserManager


async def create_user(email: str, password: str, admin: bool = False) -> User:
    await create_tables()
    async with session_maker() as session:
        manager = UserManager(SQLAlchemyUserDatabase(session, User))
        return await manager.create(schemas.BaseUserCreate(email=email, password=password, is_superuser=admin))


async def make_admin(email: str) -> bool:
    """Turns an existing account into an admin. False if there is no such account."""
    await create_tables()
    async with session_maker() as session:
        db = SQLAlchemyUserDatabase(session, User)
        user = await db.get_by_email(email)
        if not user:
            return False
        await db.update(user, {"is_superuser": True})
        return True


if __name__ == "__main__":
    args = sys.argv[1:]
    admin = "--admin" in args
    args = [a for a in args if a != "--admin"]
    if len(args) != 1:
        sys.exit("Usage: python -m api.create_user [--admin] EMAIL")
    email = args[0]
    if admin and asyncio.run(make_admin(email)):
        print(f"{email} is now an admin")
        sys.exit()
    password = getpass.getpass(f"Password for {email} (at least {MIN_PASSWORD_LENGTH} characters): ")
    try:
        asyncio.run(create_user(email, password, admin))
    except UserAlreadyExists:
        sys.exit(f"{email} already has an account")
    except InvalidPasswordException as error:
        sys.exit(error.reason)
    print(f"Made an {'admin ' if admin else ''}account for {email}")
