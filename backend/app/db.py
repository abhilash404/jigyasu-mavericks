from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import settings


class Base(DeclarativeBase):
    pass


def clean_database_url(raw: str) -> str:
    """
    Accepts the connection string however it was pasted: bare, in quotes,
    as `DATABASE_URL=...`, or as Neon's `psql 'postgresql://...'` snippet.
    """
    url = raw.strip()
    if url.startswith("DATABASE_URL="):
        url = url[len("DATABASE_URL="):].strip()
    if url.startswith("psql "):
        url = url[len("psql "):].strip()
    url = url.strip("'\"").strip()
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = "postgresql+psycopg://" + url[len(prefix):]
    return url


def _make_engine(raw: str):
    url = clean_database_url(raw)
    if not url.startswith(("sqlite", "postgresql")):
        # never print the value itself: it holds the database password
        raise SystemExit(
            "DATABASE_URL is not a database address. It should start with postgresql:// "
            f"(it starts with {url[:12]!r}...). Copy the connection string from Neon > Connect."
        )
    kwargs = {"check_same_thread": False} if url.startswith("sqlite") else {}
    return create_engine(url, connect_args=kwargs, pool_pre_ping=True)


engine = _make_engine(settings.database_url)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def init_db() -> None:
    from . import models  # noqa: F401  (registers the tables)

    Base.metadata.create_all(engine)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
