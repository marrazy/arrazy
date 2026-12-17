"""The logged in account, and the account manager for admins at arrazy.com/tools/accounts.

GET    /v1/users/me             the logged in account and the tools it may use, or 401
GET    /v1/admin/tools          every tool an admin can give out
GET    /v1/admin/users          every account
POST   /v1/admin/users          {"email", "password", "tools": ["attendance"]} makes an account
PUT    /v1/admin/users/{id}     {"tools", "is_active", "password" (optional)} changes one
DELETE /v1/admin/users/{id}     deletes the account and all its tool data

The admin routes need an admin (is_superuser). Admins are made on the server with
`python -m api.create_user --admin`, never from the website, and the website can't turn off
or delete an admin, so you can't lock yourself out.
"""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from fastapi_users import InvalidPasswordException, schemas
from fastapi_users.exceptions import UserAlreadyExists
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.access import TOOLS, tools_of
from api.db import User, UserTool, get_session
from api.routers.auth import UserManager, current_user, fastapi_users, get_user_manager

current_admin = fastapi_users.current_user(active=True, superuser=True)

router = APIRouter()


# ---------- shapes ----------


class Account(BaseModel):
    id: uuid.UUID
    email: str
    is_active: bool
    is_superuser: bool
    tools: list[str]


class Tool(BaseModel):
    id: str
    name: str


def known_tools(value: list[str]) -> list[str]:
    unknown = set(value) - set(TOOLS)
    if unknown:
        raise ValueError(f"Unknown tool: {', '.join(sorted(unknown))}")
    return sorted(set(value))


class AccountIn(BaseModel):
    email: EmailStr
    password: str = Field(max_length=200)
    tools: list[str] = []
    _tools = field_validator("tools")(known_tools)


class AccountChange(BaseModel):
    tools: list[str]
    is_active: bool
    password: str | None = Field(None, max_length=200)  # leave out to keep the password
    _tools = field_validator("tools")(known_tools)


# ---------- helpers ----------


async def account(user: User, session: AsyncSession) -> Account:
    return Account(
        id=user.id,
        email=user.email,
        is_active=user.is_active,
        is_superuser=user.is_superuser,
        tools=await tools_of(user, session),
    )


async def set_tools(user_id: uuid.UUID, tools: list[str], session: AsyncSession) -> None:
    await session.execute(delete(UserTool).where(UserTool.user_id == user_id))
    session.add_all(UserTool(user_id=user_id, tool=tool) for tool in tools)
    await session.commit()


async def other_account(user_id: uuid.UUID, session: AsyncSession) -> User:
    user = await session.get(User, user_id)
    if not user:
        raise HTTPException(404, "Account not found")
    return user


# ---------- routes ----------


@router.get("/users/me", response_model=Account, tags=["users"])
async def me(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await account(user, session)


@router.get("/admin/tools", response_model=list[Tool], tags=["admin"], dependencies=[Depends(current_admin)])
async def list_tools():
    return [Tool(id=k, name=v) for k, v in TOOLS.items()]


@router.get("/admin/users", response_model=list[Account], tags=["admin"], dependencies=[Depends(current_admin)])
async def list_accounts(session: AsyncSession = Depends(get_session)):
    users = await session.scalars(select(User).order_by(User.is_superuser.desc(), User.email))
    return [await account(u, session) for u in users]


@router.post("/admin/users", response_model=Account, status_code=201, tags=["admin"], dependencies=[Depends(current_admin)])
async def create_account(
    body: AccountIn,
    session: AsyncSession = Depends(get_session),
    manager: UserManager = Depends(get_user_manager),
):
    try:
        user = await manager.create(schemas.BaseUserCreate(email=body.email, password=body.password))
    except UserAlreadyExists:
        raise HTTPException(400, f"{body.email} already has an account")
    except InvalidPasswordException as error:
        raise HTTPException(400, error.reason)
    await set_tools(user.id, body.tools, session)
    return await account(await other_account(user.id, session), session)


@router.put("/admin/users/{user_id}", response_model=Account, tags=["admin"])
async def change_account(
    user_id: uuid.UUID,
    body: AccountChange,
    admin: User = Depends(current_admin),
    session: AsyncSession = Depends(get_session),
    manager: UserManager = Depends(get_user_manager),
):
    user = await other_account(user_id, session)
    if user.is_superuser and not body.is_active:
        raise HTTPException(400, "An admin account can't be turned off here")
    if body.password and user.id != admin.id and user.is_superuser:
        raise HTTPException(400, "Another admin's password can only be changed on the server")
    try:
        change = {"is_active": body.is_active} | ({"password": body.password} if body.password else {})
        await manager.update(schemas.BaseUserUpdate(**change), user, safe=False)
    except InvalidPasswordException as error:
        raise HTTPException(400, error.reason)
    await set_tools(user.id, body.tools, session)
    return await account(await other_account(user.id, session), session)


@router.delete("/admin/users/{user_id}", status_code=204, tags=["admin"], dependencies=[Depends(current_admin)])
async def delete_account(user_id: uuid.UUID, session: AsyncSession = Depends(get_session)):
    user = await other_account(user_id, session)
    if user.is_superuser:
        raise HTTPException(400, "An admin account can't be deleted here")
    await session.delete(user)
    await session.commit()
