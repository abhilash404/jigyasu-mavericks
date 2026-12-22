from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .auth import admin_user, current_user
from .db import get_db
from .models import Match, MatchPlayer, PlayerMatchStat, Season, User

router = APIRouter(prefix="/api")

STATUSES = {"setup", "live", "break", "tied", "completed", "abandoned"}
STAT_FIELDS = {
    "batted": "batted", "runs": "runs", "balls": "balls", "fours": "fours", "sixes": "sixes", "out": "out",
    "bowlBalls": "bowl_balls", "bowlRuns": "bowl_runs", "wickets": "wickets", "maidens": "maidens",
    "catches": "catches", "runOuts": "run_outs", "stumpings": "stumpings", "points": "points",
}


def scorer_name(db: Session, m: Match) -> str | None:
    if m.scorer_id is None:
        return None
    u = db.get(User, m.scorer_id)
    return u.name if u else None


def match_brief(m: Match) -> dict:
    return {
        "id": m.id, "date": m.date, "status": m.status, "title": m.title, "result": m.result_text,
        "summary": m.summary or {}, "rev": m.rev, "seasonId": m.season_id,
        "updatedAt": m.updated_at.isoformat() if m.updated_at else None,
    }


def match_full(db: Session, m: Match) -> dict:
    return {**match_brief(m), "doc": m.doc, "scorerId": m.scorer_id, "scorerName": scorer_name(db, m)}


@router.get("/matches")
def list_matches(
    date: str | None = None, status: str | None = None, limit: int = 50, db: Session = Depends(get_db)
):
    q = db.query(Match)
    if date:
        q = q.filter(Match.date == date)
    if status:
        q = q.filter(Match.status.in_(status.split(",")))
    q = q.order_by(Match.date.desc(), Match.created_at.desc()).limit(min(limit, 500))
    return [match_brief(m) for m in q.all()]


class IdsIn(BaseModel):
    ids: list[str]


@router.post("/matches/exists")
def matches_exist(body: IdsIn, db: Session = Depends(get_db)):
    """Which of these match ids are on the server. Phones use it to drop copies of deleted matches."""
    ids = list(dict.fromkeys(body.ids))[:500]
    if not ids:
        return {"existing": []}
    found = {m.id for m in db.query(Match.id).filter(Match.id.in_(ids)).all()}
    return {"existing": [i for i in ids if i in found]}


@router.get("/matches/{match_id}")
def get_match(match_id: str, db: Session = Depends(get_db)):
    m = db.get(Match, match_id)
    if not m:
        raise HTTPException(404, "No such match")
    return match_full(db, m)


class MatchPut(BaseModel):
    doc: dict
    status: str
    summary: dict = {}
    stats: list[dict] = []


def _locked(db: Session, m: Match):
    return JSONResponse(
        status_code=409,
        content={"detail": "This match is being scored by someone else", "code": "locked", "by": scorer_name(db, m)},
    )


@router.put("/matches/{match_id}")
def put_match(match_id: str, body: MatchPut, user: User = Depends(current_user), db: Session = Depends(get_db)):
    """
    Save the scorer's copy of a match. Only the scorer holding the match can
    write it; an older revision than the stored one is ignored.
    """
    doc = body.doc
    if doc.get("id") != match_id:
        raise HTTPException(400, "Match id mismatch")
    if body.status not in STATUSES:
        raise HTTPException(400, "Bad status")
    rev = int(doc.get("rev", 0))
    m = db.get(Match, match_id)
    if m is None:
        season = db.query(Season).filter(Season.ended_at.is_(None)).order_by(Season.id.desc()).first()
        m = Match(id=match_id, scorer_id=user.id, created_by=user.id, season_id=season.id if season else None, rev=-1)
        db.add(m)
    elif m.scorer_id != user.id:
        return _locked(db, m)
    if rev <= m.rev:
        return {"ok": True, "rev": m.rev, "stale": True}

    m.rev = rev
    m.doc = doc
    m.date = str(doc.get("date", ""))[:10]
    m.title = doc.get("title") or None
    m.status = body.status
    m.summary = body.summary
    m.result_text = (body.summary or {}).get("result")

    db.query(MatchPlayer).filter(MatchPlayer.match_id == match_id).delete()
    db.query(PlayerMatchStat).filter(PlayerMatchStat.match_id == match_id).delete()
    db.flush()
    seen: set[str] = set()
    lineup = doc.get("lineup", {})
    adds = [(e.get("side"), e.get("pid")) for e in doc.get("events", []) if e.get("t") == "add"]
    for side, pid in [(s, p) for s in ("A", "B") for p in lineup.get(s, [])] + adds:
        if pid and pid not in seen and side in ("A", "B"):
            seen.add(pid)
            db.add(MatchPlayer(match_id=match_id, player_id=pid, side=side))

    pom = (doc.get("awards") or {}).get("pom")
    fav = doc.get("fav")
    for row in body.stats:
        pid = row.get("pid")
        if not pid or pid not in seen:
            continue
        values = {col: row.get(key) or 0 for key, col in STAT_FIELDS.items()}
        values["batted"] = bool(row.get("batted"))
        values["out"] = bool(row.get("out"))
        db.add(
            PlayerMatchStat(
                match_id=match_id, player_id=pid, side=row.get("side", "A"), result=row.get("result", "") or "",
                is_pom=pid == pom, is_fav=pid == fav, data=row, **values,
            )
        )
    db.commit()
    return {"ok": True, "rev": m.rev}


class TakeoverIn(BaseModel):
    user_id: int | None = None


@router.post("/matches/{match_id}/takeover")
def takeover(match_id: str, body: TakeoverIn, admin: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Admin hands a match to themselves (or another scorer), e.g. when the scorer's phone died."""
    m = db.get(Match, match_id)
    if not m:
        raise HTTPException(404, "No such match")
    target = db.get(User, body.user_id) if body.user_id else admin
    if not target or not target.active:
        raise HTTPException(400, "No such scorer")
    m.scorer_id = target.id
    db.commit()
    return match_full(db, m)


@router.delete("/matches/{match_id}")
def delete_match(match_id: str, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    m = db.get(Match, match_id)
    if not m:
        raise HTTPException(404, "No such match")
    db.query(MatchPlayer).filter(MatchPlayer.match_id == match_id).delete()
    db.query(PlayerMatchStat).filter(PlayerMatchStat.match_id == match_id).delete()
    db.delete(m)
    db.commit()
    return {"ok": True}


@router.get("/days")
def list_days(db: Session = Depends(get_db)):
    days: dict[str, dict] = {}
    for m in db.query(Match).order_by(Match.date.desc()).all():
        d = days.setdefault(m.date, {"date": m.date, "matches": 0, "completed": 0, "live": 0})
        d["matches"] += 1
        if m.status in ("completed", "abandoned"):
            d["completed"] += 1
        else:
            d["live"] += 1
    return list(days.values())


@router.get("/days/{date}")
def get_day(date: str, db: Session = Depends(get_db)):
    ms = db.query(Match).filter(Match.date == date).order_by(Match.created_at).all()
    return [match_full(db, m) for m in ms]
