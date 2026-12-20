import os
import time
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

from . import routes_admin, routes_auth, routes_matches, routes_players, routes_stats
from .config import BASE_DIR, settings
from .auth import hash_password
from .db import SessionLocal, init_db
from .models import User


def bootstrap_admin() -> None:
    """On a fresh deploy, create the first admin from ADMIN_USERNAME / ADMIN_PASSWORD."""
    username, password = os.getenv("ADMIN_USERNAME"), os.getenv("ADMIN_PASSWORD")
    if not username or not password:
        return
    db = SessionLocal()
    try:
        if db.query(User).count() == 0:
            name = os.getenv("ADMIN_NAME", username)
            db.add(User(username=username.strip().lower(), name=name, password_hash=hash_password(password), role="admin"))
            db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    bootstrap_admin()
    yield


app = FastAPI(title="Jigyasu Cricket API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)
# match documents are JSON with lots of repetition: gzip makes them several times smaller
app.add_middleware(GZipMiddleware, minimum_size=800)


@app.middleware("http")
async def server_timing(request: Request, call_next):
    """Adds how long the server took, so slow pages can be told apart from a slow network."""
    start = time.perf_counter()
    response = await call_next(request)
    response.headers["Server-Timing"] = f"app;dur={(time.perf_counter() - start) * 1000:.0f}"
    return response


@app.get("/api/health")
def health(db: int = 0) -> dict:
    """
    Keep-alive ping. With ?db=1 it also runs a tiny query so the (free, auto-
    pausing) database stays awake; the ping only asks for that on match days.
    """
    if db:
        session = SessionLocal()
        try:
            session.execute(text("select 1"))
        finally:
            session.close()
    return {"ok": True}


for module in (routes_auth, routes_players, routes_matches, routes_stats, routes_admin):
    app.include_router(module.router)

# In production the built frontend (frontend/dist) is served by this same app.
DIST = Path(settings.frontend_dist) if settings.frontend_dist else BASE_DIR.parent / "frontend" / "dist"
if (DIST / "index.html").exists():
    class HashedAssets(StaticFiles):
        """Built files have a hash in their name, so browsers may keep them for a year."""

        async def get_response(self, path, scope):
            response = await super().get_response(path, scope)
            if response.status_code == 200:
                response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
            return response

    app.mount("/assets", HashedAssets(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        file = (DIST / path).resolve()
        if path and file.is_file() and DIST.resolve() in file.parents:
            return FileResponse(file)
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})
