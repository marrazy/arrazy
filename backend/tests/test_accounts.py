import httpx

from api.app import app
from api.create_user import create_user, make_admin

PASSWORD = "a long enough password"


async def logged_in(email: str, password: str = PASSWORD) -> httpx.AsyncClient:
    c = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://test")
    r = await c.post("/v1/auth/login", data={"username": email, "password": password})
    assert r.status_code == 204, r.text
    return c


async def test_only_admins_manage_accounts():
    await create_user("plain@example.com", PASSWORD)
    plain = await logged_in("plain@example.com")
    assert (await plain.get("/v1/admin/users")).status_code == 403
    assert (await plain.post("/v1/admin/users", json={"email": "x@example.com", "password": PASSWORD})).status_code == 403
    me = (await plain.get("/v1/users/me")).json()
    assert me["is_superuser"] is False and me["tools"] == []
    await plain.aclose()

    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://test") as anon:
        assert (await anon.get("/v1/admin/users")).status_code == 401


async def test_admin_makes_changes_and_deletes_an_account():
    await create_user("boss@example.com", PASSWORD, admin=True)
    boss = await logged_in("boss@example.com")
    me = (await boss.get("/v1/users/me")).json()
    assert me["is_superuser"] and me["tools"] == ["attendance"]  # admins can use every tool
    assert (await boss.get("/v1/admin/tools")).json() == [{"id": "attendance", "name": "Attendance log"}]

    # make an account with the attendance tool
    bad = await boss.post("/v1/admin/users", json={"email": "friend@example.com", "password": PASSWORD, "tools": ["nope"]})
    assert bad.status_code == 422
    short = await boss.post("/v1/admin/users", json={"email": "friend@example.com", "password": "short"})
    assert short.status_code == 400 and "12" in short.json()["detail"]
    made = await boss.post("/v1/admin/users", json={"email": "friend@example.com", "password": PASSWORD, "tools": ["attendance"]})
    assert made.status_code == 201
    friend_id = made.json()["id"]
    assert made.json()["tools"] == ["attendance"] and made.json()["is_active"]
    again = await boss.post("/v1/admin/users", json={"email": "friend@example.com", "password": PASSWORD})
    assert again.status_code == 400

    friend = await logged_in("friend@example.com")
    assert (await friend.post("/v1/attendance/entries", json={"tanggal": "2026-12-01T09:00", "kegiatan": "Hi"})).status_code == 201

    # take the tool away: it stops working at once
    r = await boss.put(f"/v1/admin/users/{friend_id}", json={"tools": [], "is_active": True})
    assert r.status_code == 200 and r.json()["tools"] == []
    assert (await friend.get("/v1/attendance/entries")).status_code == 403

    # new password, then turn the account off
    r = await boss.put(f"/v1/admin/users/{friend_id}", json={"tools": ["attendance"], "is_active": True, "password": "a brand new password"})
    assert r.status_code == 200
    await (await logged_in("friend@example.com", "a brand new password")).aclose()
    r = await boss.put(f"/v1/admin/users/{friend_id}", json={"tools": ["attendance"], "is_active": False})
    assert r.json()["is_active"] is False
    assert (await friend.get("/v1/users/me")).status_code == 401  # the old login stops working too

    users = (await boss.get("/v1/admin/users")).json()
    assert users[0]["email"] == "boss@example.com"  # admins first
    assert "friend@example.com" in [u["email"] for u in users]

    # admins can't be turned off or deleted from the website
    boss_id = me["id"]
    assert (await boss.put(f"/v1/admin/users/{boss_id}", json={"tools": [], "is_active": False})).status_code == 400
    assert (await boss.delete(f"/v1/admin/users/{boss_id}")).status_code == 400

    # deleting removes the account and its tool data
    assert (await boss.delete(f"/v1/admin/users/{friend_id}")).status_code == 204
    assert (await boss.delete(f"/v1/admin/users/{friend_id}")).status_code == 404
    assert "friend@example.com" not in [u["email"] for u in (await boss.get("/v1/admin/users")).json()]
    remade = await boss.post("/v1/admin/users", json={"email": "friend@example.com", "password": PASSWORD, "tools": ["attendance"]})
    friend = await logged_in("friend@example.com")
    assert (await friend.get("/v1/attendance/entries")).json()["total"] == 0  # the old entries are gone
    assert remade.status_code == 201
    await friend.aclose()
    await boss.aclose()


async def test_make_admin_promotes_an_existing_account():
    await create_user("later-admin@example.com", PASSWORD)
    assert await make_admin("later-admin@example.com")
    assert not await make_admin("nobody@example.com")
    c = await logged_in("later-admin@example.com")
    assert (await c.get("/v1/admin/users")).status_code == 200
    await c.aclose()
