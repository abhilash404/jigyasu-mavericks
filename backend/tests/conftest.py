import os
import tempfile

_tmp = tempfile.mkdtemp()
# TEST_DATABASE_URL lets the suite run against a real (empty!) Postgres
os.environ["DATABASE_URL"] = os.environ.get("TEST_DATABASE_URL") or f"sqlite:///{_tmp}/test.db"
os.environ["FRONTEND_DIST"] = f"{_tmp}/nodist"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.auth import hash_password  # noqa: E402
from app.db import Base, SessionLocal, engine, init_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import User  # noqa: E402


@pytest.fixture()
def client():
    init_db()
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    db = SessionLocal()
    db.add(User(username="admin", name="Admin", password_hash=hash_password("pw"), role="admin"))
    db.add(User(username="sam", name="Sam", password_hash=hash_password("pw"), role="scorer"))
    db.commit()
    db.close()
    with TestClient(app) as c:
        yield c


def login(client, username):
    r = client.post("/api/auth/login", json={"username": username, "password": "pw"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}
