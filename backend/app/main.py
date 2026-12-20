import os
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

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


@app.get("/api/health")
def health() -> dict:
    """Used by the keep-alive ping and by the app to check it is online."""
    return {"ok": True}


for module in (routes_auth, routes_players, routes_matches, routes_stats, routes_admin):
    app.include_router(module.router)

# In production the built frontend (frontend/dist) is served by this same app.
DIST = Path(settings.frontend_dist) if settings.frontend_dist else BASE_DIR.parent / "frontend" / "dist"
if (DIST / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise HTTPException(404, "Not found")
        file = (DIST / path).resolve()
        if path and file.is_file() and DIST.resolve() in file.parents:
            return FileResponse(file)
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})
