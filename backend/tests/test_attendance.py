from io import BytesIO

import httpx
from openpyxl import load_workbook

from api.app import app
from api.create_user import create_user
from api.db import UserTool, session_maker

PASSWORD = "a long enough password"


async def logged_in(email: str, tool: bool = True) -> httpx.AsyncClient:
    user = await create_user(email, PASSWORD)
    if tool:
        async with session_maker() as session:
            session.add(UserTool(user_id=user.id, tool="attendance"))
            await session.commit()
    c = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://test")
    await c.post("/v1/auth/login", data={"username": email, "password": PASSWORD})
    return c


async def test_needs_a_login():
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://test") as c:
        assert (await c.get("/v1/attendance/entries")).status_code == 401


async def test_needs_the_tool():
    me = await logged_in("no-tool@example.com", tool=False)
    assert (await me.get("/v1/attendance/entries")).status_code == 403
    assert (await me.get("/v1/users/me")).json()["tools"] == []
    await me.aclose()


async def test_entries_pages_months_and_privacy():
    me = await logged_in("log@example.com")
    for day in range(1, 13):  # 12 entries in November, 1 in December
        r = await me.post("/v1/attendance/entries", json={"tanggal": f"2026-11-{day:02d}T12:00", "kegiatan": f"Day {day}"})
        assert r.status_code == 201
    await me.post("/v1/attendance/entries", json={"tanggal": "2026-12-01T09:15", "kegiatan": "December"})

    too_long = await me.post("/v1/attendance/entries", json={"tanggal": "2026-11-01T12:00", "kegiatan": "word " * 101})
    assert too_long.status_code == 422

    first = (await me.get("/v1/attendance/entries")).json()
    assert first["total"] == 13 and first["pages"] == 2 and len(first["items"]) == 10
    assert first["items"][0]["kegiatan"] == "December"  # newest added first

    nov = (await me.get("/v1/attendance/entries", params={"month": "2026-11", "sort": "oldest"})).json()
    assert nov["total"] == 12 and nov["items"][0]["kegiatan"] == "Day 1"
    assert (await me.get("/v1/attendance/months")).json() == ["2026-12", "2026-11"]

    entry_id = first["items"][0]["id"]
    edited = await me.put(f"/v1/attendance/entries/{entry_id}", json={"tanggal": "2026-12-01T10:00", "kegiatan": "Fixed"})
    assert edited.json()["kegiatan"] == "Fixed"

    # someone else can't see, change or delete my entries
    other = await logged_in("other@example.com")
    assert (await other.get("/v1/attendance/entries")).json()["total"] == 0
    assert (await other.delete(f"/v1/attendance/entries/{entry_id}")).status_code == 404
    assert (await other.put(f"/v1/attendance/entries/{entry_id}", json={"tanggal": "2026-12-01T10:00", "kegiatan": "x"})).status_code == 404

    assert (await me.delete(f"/v1/attendance/entries/{entry_id}")).status_code == 204
    assert (await me.get("/v1/attendance/entries")).json()["total"] == 12
    await me.aclose()
    await other.aclose()


async def test_export_fills_the_template():
    me = await logged_in("export@example.com")
    profile = {"nama": "Arzy", "perguruan_tinggi": "UTS", "nim": "123", "nama_pembimbing": "Budi",
               "email_pembimbing": "budi@example.com", "direktorat": "Dit", "fungsi": "Data"}
    assert (await me.put("/v1/attendance/profile", json=profile)).json()["nama"] == "Arzy"
    await me.post("/v1/attendance/entries", json={"tanggal": "2026-11-03T09:15", "kegiatan": "=Second"})
    await me.post("/v1/attendance/entries", json={"tanggal": "2026-11-02T12:00", "kegiatan": "First"})
    await me.post("/v1/attendance/entries", json={"tanggal": "2026-10-30T12:00", "kegiatan": "Other month"})

    r = await me.get("/v1/attendance/export", params={"month": "2026-11"})
    assert r.status_code == 200
    ws = load_workbook(BytesIO(r.content)).active
    assert ws["A2"].value == "Nama" and ws["C2"].value == ": Arzy"
    assert [ws.cell(10, c).value for c in (1, 2, 3)] == ["No", "Tanggal", "Kegiatan PKL / Penelitian"]
    assert ws["C11"].value == "First" and ws["B11"].value.day == 2  # oldest date first, a real date
    assert ws["C12"].value == "=Second" and ws["C12"].data_type == "s"  # kept as text, not a formula
    assert ws["A14"].value == "Peserta" and ws["A15"].value.endswith("Arzy") and ws["C15"].value.endswith("Budi")
    await me.aclose()
