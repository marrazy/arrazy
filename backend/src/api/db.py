"""SQLite database: the accounts for arrazy.com/tools and the data of each tool."""

import uuid
from collections.abc import AsyncGenerator
from datetime import datetime

from fastapi import Depends
from fastapi_users.db import SQLAlchemyBaseUserTableUUID, SQLAlchemyUserDatabase
from fastapi_users_db_sqlalchemy.generics import GUID
from sqlalchemy import DateTime, ForeignKey, String, Text, func
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

from api.config import settings


class Base(DeclarativeBase):
    pass


class User(SQLAlchemyBaseUserTableUUID, Base):
    """id, email, hashed_password, is_active, is_superuser, is_verified (from FastAPI Users)."""


# ---------- attendance log tool ----------


class AttendanceProfile(Base):
    """The details printed at the top of the exported logbook. One per account."""

    __tablename__ = "attendance_profile"
    user_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("user.id", ondelete="CASCADE"), primary_key=True)
    nama: Mapped[str] = mapped_column(String(200), default="")
    perguruan_tinggi: Mapped[str] = mapped_column(String(200), default="")
    nim: Mapped[str] = mapped_column(String(200), default="")
    nama_pembimbing: Mapped[str] = mapped_column(String(200), default="")
    email_pembimbing: Mapped[str] = mapped_column(String(200), default="")
    direktorat: Mapped[str] = mapped_column(String(200), default="")
    fungsi: Mapped[str] = mapped_column(String(200), default="")


class AttendanceEntry(Base):
    __tablename__ = "attendance_entry"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(GUID, ForeignKey("user.id", ondelete="CASCADE"), index=True)
    # The date and time as the user picked it, with no time zone, so it never shifts
    tanggal: Mapped[datetime] = mapped_column(DateTime)
    kegiatan: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())


engine = create_async_engine(settings.database_url)
session_maker = async_sessionmaker(engine, expire_on_commit=False)


async def create_tables() -> None:
    # shortcut: create_all only adds missing tables and never changes existing ones.
    # Set up Alembic (already installed) the first time a table needs a new column.
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    async with session_maker() as session:
        yield session


async def get_user_db(
    session: AsyncSession = Depends(get_session),
) -> AsyncGenerator[SQLAlchemyUserDatabase, None]:
    yield SQLAlchemyUserDatabase(session, User)
