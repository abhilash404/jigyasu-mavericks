from conftest import login


def make_doc(mid="m1", rev=1, date="2026-12-26", fav=None, pom=None):
    return {
        "id": mid, "rev": rev, "date": date, "rules": {}, "teams": {"A": {"name": "Reds"}, "B": {"name": "Blues"}},
        "lineup": {"A": ["p1", "p2"], "B": ["p3", "p4"]}, "events": [{"t": "add", "side": "B", "pid": "p5", "id": "e1"}],
        "fav": fav, "awards": {"pom": pom, "points": {}} if pom else None,
    }


def stat(pid, side, **kw):
    base = {"pid": pid, "side": side, "result": "W" if side == "A" else "L", "batted": True, "runs": 0, "balls": 0,
            "fours": 0, "sixes": 0, "out": False, "bowlBalls": 0, "bowlRuns": 0, "wickets": 0, "maidens": 0,
            "catches": 0, "runOuts": 0, "stumpings": 0, "points": 0}
    base.update(kw)
    return base


def put_match(client, headers, doc, status="completed", stats=None):
    return client.put(f"/api/matches/{doc['id']}", headers=headers,
                      json={"doc": doc, "status": status, "summary": {"result": "Reds won by 5 runs"}, "stats": stats or []})


def test_health_and_public_reads(client):
    assert client.get("/api/health").json() == {"ok": True}
    assert client.get("/api/players").json() == []
    assert client.get("/api/matches").json() == []


def test_health_db_ping_gzip_and_timing(client):
    r = client.get("/api/health?db=1")
    assert r.json() == {"ok": True}
    assert r.headers["server-timing"].startswith("app;dur=")
    h = login(client, "sam")
    for i in range(30):
        client.put(f"/api/players/p{i}", headers=h, json={"name": f"Player number {i}"})
    big = client.get("/api/players", headers={"Accept-Encoding": "gzip"})
    assert big.headers.get("content-encoding") == "gzip"


def test_login_and_me(client):
    assert client.post("/api/auth/login", json={"username": "admin", "password": "nope"}).status_code == 401
    h = login(client, "admin")
    assert client.get("/api/auth/me", headers=h).json()["role"] == "admin"
    assert client.get("/api/auth/me").status_code == 401


def test_writes_need_login(client):
    assert client.put("/api/players/p1", json={"name": "Asha"}).status_code == 401
    assert client.put("/api/matches/m1", json={"doc": make_doc(), "status": "live"}).status_code == 401


def test_player_upsert_defaults(client):
    h = login(client, "sam")
    r = client.put("/api/players/p1", headers=h, json={"name": "Asha"})
    assert r.status_code == 200
    assert r.json()["batHand"] == "R" and r.json()["bowlStyle"] == "Medium pace"
    r = client.put("/api/players/p1", headers=h, json={"name": "Asha K", "nickname": "AK"})
    assert r.json()["name"] == "Asha K"
    assert len(client.get("/api/players").json()) == 1


def test_photo_upload_is_stored_in_db(client):
    h = login(client, "sam")
    client.put("/api/players/p1", headers=h, json={"name": "Asha"})
    r = client.post("/api/players/p1/photo", headers=h, files={"file": ("a.jpg", b"\xff\xd8fakejpeg", "image/jpeg")})
    url = r.json()["photoUrl"]
    assert url.startswith("/api/players/p1/photo?v=")
    got = client.get(url)
    assert got.status_code == 200 and got.content == b"\xff\xd8fakejpeg"


def test_bat_hand_locked_during_live_match(client):
    h = login(client, "sam")
    client.put("/api/players/p1", headers=h, json={"name": "Asha"})
    put_match(client, h, make_doc(), status="live")
    r = client.put("/api/players/p1", headers=h, json={"name": "Asha", "batHand": "L"})
    assert r.status_code == 409
    # other edits are fine
    assert client.put("/api/players/p1", headers=h, json={"name": "Asha R"}).status_code == 200


def test_match_lock_and_takeover(client):
    sam = login(client, "sam")
    admin = login(client, "admin")
    assert put_match(client, sam, make_doc(rev=1), status="live").json()["rev"] == 1
    # another scorer is refused
    r = put_match(client, admin, make_doc(rev=2), status="live")
    assert r.status_code == 409 and r.json()["by"] == "Sam"
    # older revisions are ignored
    assert put_match(client, sam, make_doc(rev=1), status="live").json()["stale"] is True
    # admin takes over, then Sam is refused
    assert client.post("/api/matches/m1/takeover", headers=sam, json={}).status_code == 403
    assert client.post("/api/matches/m1/takeover", headers=admin, json={}).json()["scorerName"] == "Admin"
    assert put_match(client, sam, make_doc(rev=3), status="live").status_code == 409
    assert put_match(client, admin, make_doc(rev=3), status="live").status_code == 200


def test_stats_caps_and_profile(client):
    admin = login(client, "admin")
    for pid, name in [("p1", "Asha"), ("p2", "Ben"), ("p3", "Chitra"), ("p4", "Dev"), ("p5", "Esha")]:
        client.put(f"/api/players/{pid}", headers=admin, json={"name": name})
    client.post("/api/seasons", headers=admin, json={"name": "Season 1"})
    stats = [
        stat("p1", "A", runs=30, balls=20, sixes=2),
        stat("p2", "A", runs=30, balls=15, bowlBalls=12, bowlRuns=10, wickets=2, catches=1),
        stat("p3", "B", runs=12, balls=10, out=True, bowlBalls=12, bowlRuns=20, wickets=2),
        stat("p4", "B", runs=0, balls=2, out=True, how="bowled"),
    ]
    put_match(client, admin, make_doc(pom="p2", fav="p1"), stats=stats)
    # a live match does not count
    live = make_doc(mid="m2")
    live["lineup"] = {"A": ["p1"], "B": ["p2"]}
    live["events"] = []
    put_match(client, admin, live, status="live", stats=[stat("p1", "A", runs=99)])

    data = client.get("/api/stats/leaderboards").json()
    assert data["season"]["name"] == "Season 1"
    assert data["matches"] == 1
    # orange cap tie on 30 runs -> higher strike rate (Ben 200 vs Asha 150)
    assert [e["player"]["name"] for e in data["boards"]["orange"][:2]] == ["Ben", "Asha"]
    # purple cap tie on 2 wickets -> lower economy (Ben 5.0 vs Chitra 10.0)
    assert data["boards"]["purple"][0]["player"]["name"] == "Ben"
    assert data["boards"]["pom"][0]["player"]["name"] == "Ben"
    assert data["boards"]["fav"][0]["player"]["name"] == "Asha"

    prof = client.get("/api/players/p4/profile").json()
    assert prof["career"]["ducks"] == 1
    assert prof["log"][0]["teammates"] == ["Chitra", "Esha"]
    assert prof["inLiveMatch"] is False
    assert client.get("/api/players/p1/profile").json()["inLiveMatch"] is True

    # season over: new season starts empty, all-time keeps everything
    client.post("/api/seasons", headers=admin, json={"name": "Season 2"})
    assert client.get("/api/stats/leaderboards").json()["matches"] == 0
    assert client.get("/api/stats/leaderboards?season=all").json()["matches"] == 1


def test_matches_exist(client):
    h = login(client, "sam")
    put_match(client, h, make_doc("m1"))
    r = client.post("/api/matches/exists", json={"ids": ["m1", "gone"]})
    assert r.json() == {"existing": ["m1"]}
    assert client.post("/api/matches/exists", json={"ids": []}).json() == {"existing": []}


def test_days(client):
    h = login(client, "sam")
    put_match(client, h, make_doc("m1", date="2026-12-26"))
    put_match(client, h, make_doc("m2", date="2026-12-26"), status="live")
    days = client.get("/api/days").json()
    assert days == [{"date": "2026-12-26", "matches": 2, "completed": 1, "live": 1}]
    assert len(client.get("/api/days/2026-12-26").json()) == 2


def test_admin_only_endpoints(client):
    sam = login(client, "sam")
    admin = login(client, "admin")
    assert client.get("/api/admin/export", headers=sam).status_code == 403
    assert "matches" in client.get("/api/admin/export", headers=admin).json()
    r = client.post("/api/users", headers=admin, json={"username": "Kiran", "name": "Kiran", "password": "1234"})
    assert r.json()["username"] == "kiran"
    assert client.put("/api/settings/points", headers=admin, json={"six": 3}).json()["points"]["six"] == 3
    assert client.put("/api/settings/points", headers=sam, json={"six": 4}).status_code == 403
    assert client.post("/api/seasons/end", headers=admin).status_code == 400


def test_database_url_cleanup():
    from app.db import clean_database_url

    want = "postgresql+psycopg://u:p@host/db?sslmode=require"
    for raw in [
        "postgresql://u:p@host/db?sslmode=require",
        " postgres://u:p@host/db?sslmode=require\n",
        "'postgresql://u:p@host/db?sslmode=require'",
        "psql 'postgresql://u:p@host/db?sslmode=require'",
        'DATABASE_URL="postgresql://u:p@host/db?sslmode=require"',
    ]:
        assert clean_database_url(raw) == want
