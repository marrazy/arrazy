"""Which tools each account may use.

Admins (is_superuser) can use every tool. Everyone else only uses the tools an admin
gave them at arrazy.com/tools/accounts.

To add a tool: put its id and name in TOOLS, and give its router
dependencies=[Depends(require_tool("<id>"))].
"""

from fastapi import Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from api.db import User, UserTool, get_session
from api.routers.auth import current_user

# id -> name shown in the account manager. The frontend lists the same ids in src/pages/tools/index.astro
TOOLS: dict[str, str] = {
    "attendance": "Attendance log",
}


async def tools_of(user: User, session: AsyncSession) -> list[str]:
    if user.is_superuser:
        return list(TOOLS)
    rows = await session.scalars(select(UserTool.tool).where(UserTool.user_id == user.id))
    return [tool for tool in TOOLS if tool in set(rows)]


def require_tool(tool: str):
    """A dependency that lets the request through only if the logged in account may use this tool."""
    if tool not in TOOLS:
        raise ValueError(f"{tool!r} is not in TOOLS")

    async def check(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)) -> User:
        if user.is_superuser or await session.get(UserTool, (user.id, tool)):
            return user
        raise HTTPException(403, "Your account can't use this tool. Ask the admin for access.")

    return check
