"""The site dashboard at arrazy.com/tools/site edits the website's content through these routes.

Content stays in files in the GitHub repo. A save is a commit on main, and the site rebuilds by
itself (.github/workflows/frontend.yml, or backend.yml for the playlist). Admins only.

GET    /v1/admin/site/file?path=...          {"text", "sha"}
GET    /v1/admin/site/dir?path=...           [{"name", "path", "sha"}]
PUT    /v1/admin/site/file                   {"path", "text" or "base64", "sha"} -> {"sha"}. Leave out sha for a new file.
DELETE /v1/admin/site/file?path=...&sha=...
"""

import base64
import json
import re

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field, model_validator

from api.config import settings
from api.routers.accounts import current_admin

router = APIRouter(prefix="/admin/site", tags=["site"], dependencies=[Depends(current_admin)])

# Only these files can be read or changed, so a token leak through this route can't touch code
IMAGE = r"[a-z0-9][a-z0-9._-]*\.(png|jpe?g|webp|gif)"
ALLOWED = re.compile(
    r"frontend/src/data/(home|work|projects)\.json"
    r"|backend/src/api/data/playlist\.json"
    r"|frontend/src/content/writings/[a-z0-9][a-z0-9-]*\.md"
    rf"|frontend/src/content/writings/images/{IMAGE}"
    rf"|frontend/src/assets/projects/{IMAGE}"
)
DIRS = {"frontend/src/content/writings"}


class FileIn(BaseModel):
    path: str
    text: str | None = None
    base64: str | None = Field(None, max_length=20_000_000)  # images, about 15 MB
    sha: str | None = None

    @model_validator(mode="after")
    def one_kind(self):
        if (self.text is None) == (self.base64 is None):
            raise ValueError("Send text or base64")
        return self


def allowed(path: str) -> str:
    if not ALLOWED.fullmatch(path):
        raise HTTPException(400, "This file can't be edited from the dashboard")
    return path


async def github(method: str, path: str, **kwargs) -> dict | list:
    if not settings.github_token:
        raise HTTPException(503, "Saving is off. Set GITHUB_TOKEN on the server.")
    async with httpx.AsyncClient(
        base_url=f"https://api.github.com/repos/{settings.github_repo}/contents/",
        headers={"Authorization": f"Bearer {settings.github_token}", "Accept": "application/vnd.github+json"},
        timeout=20,
    ) as client:
        try:
            res = await client.request(method, path, **kwargs)
        except httpx.HTTPError:
            raise HTTPException(502, "Could not reach GitHub. Try again in a moment.")
    if res.status_code == 404:
        raise HTTPException(404, "File not found")
    if res.status_code in (409, 422):
        raise HTTPException(409, "This file changed since you opened it. Reload and try again.")
    if res.is_error:
        raise HTTPException(502, f"GitHub said {res.status_code}")
    return res.json()


@router.get("/file")
async def read_file(path: str = Query()):
    data = await github("GET", allowed(path), params={"ref": settings.github_branch})
    return {"text": base64.b64decode(data["content"]).decode(), "sha": data["sha"]}


@router.get("/dir")
async def read_dir(path: str = Query()):
    if path not in DIRS:
        raise HTTPException(400, "This folder can't be listed")
    try:
        items = await github("GET", path, params={"ref": settings.github_branch})
    except HTTPException as error:
        if error.status_code == 404:
            return []  # an empty folder doesn't exist in git
        raise
    return [{"name": i["name"], "path": i["path"], "sha": i["sha"]} for i in items if i["type"] == "file"]


@router.put("/file")
async def save_file(body: FileIn):
    allowed(body.path)
    if body.text is not None and body.path.endswith(".json"):
        try:
            json.loads(body.text)
        except ValueError:
            raise HTTPException(400, "That isn't valid JSON, so it would break the site")
    content = body.base64 if body.base64 is not None else base64.b64encode(body.text.encode()).decode()
    payload = {"message": f"content: update {body.path.rsplit('/', 1)[-1]}", "content": content, "branch": settings.github_branch}
    if body.sha:
        payload["sha"] = body.sha
    data = await github("PUT", body.path, json=payload)
    return {"sha": data["content"]["sha"]}


@router.delete("/file", status_code=204)
async def delete_file(path: str = Query(), sha: str = Query()):
    payload = {"message": f"content: delete {path.rsplit('/', 1)[-1]}", "sha": sha, "branch": settings.github_branch}
    await github("DELETE", allowed(path), json=payload)
