import base64
import json

import httpx
import respx

from api.app import app
from api.config import settings
from api.create_user import create_user

PASSWORD = "a long enough password"
GH = "https://api.github.com/repos/marrazy/arrazy/contents/"


async def login(email: str, admin: bool) -> httpx.AsyncClient:
    await create_user(email, PASSWORD, admin=admin)
    c = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="https://test")
    await c.post("/v1/auth/login", data={"username": email, "password": PASSWORD})
    return c


async def test_site_editing(monkeypatch):
    plain = await login("site-plain@example.com", admin=False)
    assert (await plain.get("/v1/admin/site/file", params={"path": "frontend/src/data/home.json"})).status_code == 403
    await plain.aclose()

    admin = await login("site-admin@example.com", admin=True)
    home = "frontend/src/data/home.json"
    monkeypatch.setattr(settings, "github_token", "")
    assert (await admin.get("/v1/admin/site/file", params={"path": home})).status_code == 503
    monkeypatch.setattr(settings, "github_token", "t")

    # only content files, never code
    for path in ["frontend/src/config.ts", "frontend/src/content/writings/../x.md", ".github/workflows/x.yml"]:
        assert (await admin.get("/v1/admin/site/file", params={"path": path})).status_code == 400

    with respx.mock as mock:
        text = '{"paragraphs": ["hi ✨"]}'
        mock.get(GH + home).respond(json={"content": base64.b64encode(text.encode()).decode(), "sha": "s1"})
        put = mock.put(GH + home).respond(json={"content": {"sha": "s2"}})
        r = await admin.get("/v1/admin/site/file", params={"path": home})
        assert r.json() == {"text": text, "sha": "s1"}

        r = await admin.put("/v1/admin/site/file", json={"path": home, "text": text, "sha": "s1"})
        assert r.json() == {"sha": "s2"}
        sent = json.loads(put.calls.last.request.content)
        assert sent["sha"] == "s1" and sent["branch"] == "main"
        assert base64.b64decode(sent["content"]).decode() == text
        assert mock.calls.last.request.headers["authorization"] == "Bearer t"

        bad = await admin.put("/v1/admin/site/file", json={"path": home, "text": "{nope"})
        assert bad.status_code == 400

        put.respond(409)
        assert (await admin.put("/v1/admin/site/file", json={"path": home, "text": text, "sha": "old"})).status_code == 409

        img = "frontend/src/assets/projects/shot.png"
        mock.put(GH + img).respond(json={"content": {"sha": "i1"}})
        r = await admin.put("/v1/admin/site/file", json={"path": img, "base64": "iVBORw0KGgo="})
        assert r.json() == {"sha": "i1"} and "sha" not in json.loads(mock.calls.last.request.content)

        posts = "frontend/src/content/writings"
        mock.get(GH + posts).respond(json=[
            {"name": "a.md", "path": posts + "/a.md", "sha": "p1", "type": "file"},
            {"name": "images", "path": posts + "/images", "sha": "d", "type": "dir"},
        ])
        assert (await admin.get("/v1/admin/site/dir", params={"path": posts})).json() == [
            {"name": "a.md", "path": posts + "/a.md", "sha": "p1"}
        ]
        assert (await admin.get("/v1/admin/site/dir", params={"path": "backend"})).status_code == 400

        delete = mock.delete(GH + posts + "/a.md").respond(json={})
        assert (await admin.delete("/v1/admin/site/file", params={"path": posts + "/a.md", "sha": "p1"})).status_code == 204
        assert json.loads(delete.calls.last.request.content)["sha"] == "p1"
    await admin.aclose()
