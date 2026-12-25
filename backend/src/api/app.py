import asyncio
from contextlib import asynccontextmanager
 
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
 
from api import db
from api.routers import accounts, aqi, attendance, auth, site, spotify, spotify_extra

 
 
@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.create_tables()
    playlist_refresher = asyncio.create_task(spotify_extra.keep_playlist_fresh())
    yield
    playlist_refresher.cancel()
    await spotify.spotify.aclose()
    await aqi.aqi_client.aclose()
    await db.engine.dispose()
 
 
app = FastAPI(title="arrazy API", lifespan=lifespan)
 
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://arrazy.com",
        "https://www.arrazy.com",
        "http://localhost:5173", 
    ],
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_credentials=True,  # lets arrazy.com send the /tools login cookie
    allow_headers=["Content-Type"],
)
 
app.include_router(spotify.router, prefix="/v1")
app.include_router(aqi.router, prefix="/v1")
app.include_router(spotify_extra.router, prefix="/v1")
app.include_router(auth.router, prefix="/v1")
app.include_router(accounts.router, prefix="/v1")
app.include_router(site.router, prefix="/v1")
app.include_router(attendance.router, prefix="/v1")
 
 
@app.get("/health")
async def health() -> dict[str, bool]:
    return {"ok": True}