"""Attendance log for PKL, at arrazy.com/tools/attendance.

Every route needs a login to an account that may use this tool, and every query only touches the logged in account's own rows.

GET    /v1/attendance/profile        the details printed at the top of the logbook
PUT    /v1/attendance/profile        save them
GET    /v1/attendance/entries        ?month=YYYY-MM&sort=added|newest|oldest&page=1 (10 per page)
POST   /v1/attendance/entries        {"tanggal": "2026-11-30T09:15", "kegiatan": "..."}
PUT    /v1/attendance/entries/{id}
DELETE /v1/attendance/entries/{id}
GET    /v1/attendance/months         months that have entries, newest first
GET    /v1/attendance/export         ?month=YYYY-MM (leave out for all), the logbook as an Excel file
"""

import math
from datetime import datetime
from io import BytesIO
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response
from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, Side
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from api.access import require_tool
from api.db import AttendanceEntry, AttendanceProfile, User, get_session
from api.routers.auth import current_user

router = APIRouter(prefix="/attendance", tags=["attendance"], dependencies=[Depends(require_tool("attendance"))])

PAGE_SIZE = 10
MAX_WORDS = 100
MONTH = Query(None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$")


# ---------- shapes ----------


class Profile(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)
    nama: str = Field("", max_length=200)
    perguruan_tinggi: str = Field("", max_length=200)
    nim: str = Field("", max_length=200)
    nama_pembimbing: str = Field("", max_length=200)
    email_pembimbing: str = Field("", max_length=200)
    direktorat: str = Field("", max_length=200)
    fungsi: str = Field("", max_length=200)


class EntryIn(BaseModel):
    model_config = ConfigDict(from_attributes=True, str_strip_whitespace=True)
    tanggal: datetime
    kegiatan: str = Field(min_length=1, max_length=2000)

    @field_validator("tanggal")
    @classmethod
    def no_time_zone(cls, value: datetime) -> datetime:
        return value.replace(tzinfo=None)  # stored exactly as the user picked it

    @field_validator("kegiatan")
    @classmethod
    def at_most_100_words(cls, value: str) -> str:
        if len(value.split()) > MAX_WORDS:
            raise ValueError(f"Use at most {MAX_WORDS} words")
        return value


class Entry(EntryIn):
    id: int


class EntryPage(BaseModel):
    items: list[Entry]
    total: int
    page: int
    pages: int


# ---------- helpers ----------


def in_month(query: Select, month: str | None) -> Select:
    if not month:
        return query
    year, mon = map(int, month.split("-"))
    start = datetime(year, mon, 1)
    end = datetime(year + mon // 12, mon % 12 + 1, 1)
    return query.where(AttendanceEntry.tanggal >= start, AttendanceEntry.tanggal < end)


def own_entries(user: User) -> Select:
    return select(AttendanceEntry).where(AttendanceEntry.user_id == user.id)


async def own_entry(entry_id: int, user: User, session: AsyncSession) -> AttendanceEntry:
    row = await session.get(AttendanceEntry, entry_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Entry not found")
    return row


SORTS = {
    "added": (AttendanceEntry.id.desc(),),
    "newest": (AttendanceEntry.tanggal.desc(), AttendanceEntry.id.desc()),
    "oldest": (AttendanceEntry.tanggal.asc(), AttendanceEntry.id.asc()),
}


def build_logbook(p: Profile, entries: list[AttendanceEntry]) -> bytes:
    """The logbook laid out like the PKL template: details, then the table, then the signatures."""
    wb = Workbook()
    ws = wb.active
    ws.title = "Logbook"
    for col, width in zip("ABC", (6, 22, 60)):
        ws.column_dimensions[col].width = width
    # Print on A4, one page wide, so the whole table and both signatures fit when printed to sign
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.sheet_properties.pageSetUpPr.fitToPage = True
    ws.page_setup.fitToWidth, ws.page_setup.fitToHeight = 1, 0

    thin = Side(style="thin")
    box = Border(left=thin, right=thin, top=thin, bottom=thin)
    center = Alignment(horizontal="center", vertical="center", wrap_text=True)

    details = [
        ("Nama", p.nama),
        ("Perguruan Tinggi", p.perguruan_tinggi),
        ("NIM", p.nim),
        ("Nama Pembimbing", p.nama_pembimbing),
        ("Email Pembimbing", p.email_pembimbing),
        ("Direktorat", p.direktorat),
        ("Fungsi", p.fungsi),
    ]
    for row, (label, value) in enumerate(details, start=2):
        ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=2)
        ws.cell(row, 1, label)
        ws.cell(row, 3, f": {value}")

    head = len(details) + 3
    for col, text in enumerate(("No", "Tanggal", "Kegiatan PKL / Penelitian"), start=1):
        cell = ws.cell(head, col, text)
        cell.font, cell.alignment = Font(bold=True), center

    for n, e in enumerate(entries, start=1):
        row = head + n
        ws.cell(row, 1, n).alignment = center
        when = ws.cell(row, 2, e.tanggal)
        when.number_format, when.alignment = "dd/mm/yyyy hh:mm", center
        text = ws.cell(row, 3)
        text.value, text.data_type = e.kegiatan, "s"  # "s" so text starting with "=" stays text, not a formula
        text.alignment = Alignment(vertical="top", wrap_text=True)
        # shortcut: guesses about 65 characters per line, because Excel doesn't grow rows by itself
        lines = sum(max(1, math.ceil(len(line) / 65)) for line in e.kegiatan.splitlines() or [""])
        ws.row_dimensions[row].height = 15 * lines

    empty = head + len(entries) + 1  # the empty bordered row under the list, like the template
    sign = empty + 1
    for row in (sign, sign + 1):
        ws.merge_cells(start_row=row, start_column=1, end_row=row, end_column=2)
    ws.cell(sign, 1, "Peserta").font = Font(bold=True)
    ws.cell(sign, 3, "Pembimbing PKL/Penelitian").font = Font(bold=True)
    ws.cell(sign + 1, 1, f"(Sign)\n\n\n{p.nama or 'Nama Peserta'}")
    ws.cell(sign + 1, 3, f"(Sign)\n\n\n{p.nama_pembimbing or 'Nama Pembimbing PKL/Penelitian'}")
    ws.row_dimensions[sign + 1].height = 110

    for row in range(head, sign + 2):
        for col in (1, 2, 3):
            ws.cell(row, col).border = box
            if row >= sign:
                ws.cell(row, col).alignment = center

    out = BytesIO()
    wb.save(out)
    return out.getvalue()


# ---------- routes ----------


@router.get("/profile", response_model=Profile)
async def get_profile(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    return await session.get(AttendanceProfile, user.id) or Profile()


@router.put("/profile", response_model=Profile)
async def save_profile(
    body: Profile, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    row = await session.get(AttendanceProfile, user.id) or AttendanceProfile(user_id=user.id)
    for key, value in body.model_dump().items():
        setattr(row, key, value)
    session.add(row)
    await session.commit()
    return row


@router.get("/entries", response_model=EntryPage)
async def list_entries(
    month: str | None = MONTH,
    sort: Literal["added", "newest", "oldest"] = "added",
    page: int = Query(1, ge=1),
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
):
    query = in_month(own_entries(user), month)
    total = await session.scalar(select(func.count()).select_from(query.subquery()))
    pages = max(1, math.ceil(total / PAGE_SIZE))
    page = min(page, pages)
    rows = await session.scalars(query.order_by(*SORTS[sort]).offset((page - 1) * PAGE_SIZE).limit(PAGE_SIZE))
    return EntryPage(items=list(rows), total=total, page=page, pages=pages)


@router.post("/entries", response_model=Entry, status_code=201)
async def add_entry(
    body: EntryIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    row = AttendanceEntry(user_id=user.id, **body.model_dump())
    session.add(row)
    await session.commit()
    return row


@router.put("/entries/{entry_id}", response_model=Entry)
async def edit_entry(
    entry_id: int, body: EntryIn, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    row = await own_entry(entry_id, user, session)
    row.tanggal, row.kegiatan = body.tanggal, body.kegiatan
    await session.commit()
    return row


@router.delete("/entries/{entry_id}", status_code=204)
async def delete_entry(
    entry_id: int, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    await session.delete(await own_entry(entry_id, user, session))
    await session.commit()


@router.get("/months", response_model=list[str])
async def months(user: User = Depends(current_user), session: AsyncSession = Depends(get_session)):
    month = func.strftime("%Y-%m", AttendanceEntry.tanggal)  # SQLite only
    rows = await session.scalars(
        select(month).where(AttendanceEntry.user_id == user.id).distinct().order_by(month.desc())
    )
    return list(rows)


@router.get("/export")
async def export(
    month: str | None = MONTH, user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
):
    profile = await session.get(AttendanceProfile, user.id) or Profile()
    query = in_month(own_entries(user), month).order_by(AttendanceEntry.tanggal, AttendanceEntry.id)
    entries = list(await session.scalars(query))
    return Response(
        build_logbook(profile, entries),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="logbook-pkl-{month or "semua"}.xlsx"'},
    )
