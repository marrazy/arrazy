import httpx
import pytest
from fastapi_users import InvalidPasswordException

from api.app import app
from api.create_user import create_user
from api.routers.auth import TOKEN_LIFETIME_SECONDS

PASSWORD = "a long enough password"


async def test_login_then_me_then_logout():
    await create_user("me@example.com", PASSWORD)
    # https, because the login cookie is Secure and is not sent back over http
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://test") as c:
        assert (await c.get("/v1/users/me")).status_code == 401

        wrong = await c.post("/v1/auth/login", data={"username": "me@example.com", "password": "not the password"})
        assert wrong.status_code == 400

        ok = await c.post("/v1/auth/login", data={"username": "me@example.com", "password": PASSWORD})
        assert ok.status_code == 204
        cookie = ok.headers["set-cookie"]
        assert "HttpOnly" in cookie and "Secure" in cookie and f"Max-Age={TOKEN_LIFETIME_SECONDS}" in cookie

        me = await c.get("/v1/users/me")
        assert me.status_code == 200 and me.json()["email"] == "me@example.com"
        assert "hashed_password" not in me.json()

        await c.post("/v1/auth/logout")
        assert (await c.get("/v1/users/me")).status_code == 401


async def test_short_password_is_refused():
    with pytest.raises(InvalidPasswordException):
        await create_user("short@example.com", "short")


def test_there_is_no_sign_up_route():
    paths = app.openapi()["paths"]
    assert "/v1/auth/register" not in paths
    assert set(p for p in paths if "/auth/" in p) == {"/v1/auth/login", "/v1/auth/logout"}
