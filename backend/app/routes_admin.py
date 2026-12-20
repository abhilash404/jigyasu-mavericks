from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .auth import admin_user, user_out
from .db import get_db
from .models import Match, MatchPlayer, Player, PlayerMatchStat, Season, Setting, User
from .routes_players import player_out
from .routes_stats import season_out
from .settings_store import DEFAULTS, get_all, put

router = APIRouter(prefix="/api")


@router.get("/settings")
def read_settings(db: Session = Depends(get_db)):
    return get_all(db)


@router.put("/settings/{key}")
def write_settings(key: str, value: dict, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    if key not in DEFAULTS:
        raise HTTPException(404, "Unknown setting")
    put(db, key, value)
    db.commit()
    return get_all(db)


class SeasonIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


@router.post("/seasons")
def start_season(body: SeasonIn, _: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Starts a new season. Any season still running is ended first."""
    stamp = datetime.now(timezone.utc)
    for s in db.query(Season).filter(Season.ended_at.is_(None)).all():
        s.ended_at = stamp
    s = Season(name=body.name.strip(), started_at=stamp)
    db.add(s)
    db.commit()
    return season_out(s)


@router.post("/seasons/end")
def end_season(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    s = db.query(Season).filter(Season.ended_at.is_(None)).first()
    if not s:
        raise HTTPException(400, "No season is running")
    s.ended_at = datetime.now(timezone.utc)
    db.commit()
    return season_out(s)


@router.get("/admin/export")
def export(_: User = Depends(admin_user), db: Session = Depends(get_db)):
    """Full JSON backup of everything except passwords."""
    return {
        "exportedAt": datetime.now(timezone.utc).isoformat(),
        "users": [user_out(u) for u in db.query(User).all()],
        "players": [player_out(p) for p in db.query(Player).all()],
        "seasons": [season_out(s) for s in db.query(Season).all()],
        "settings": {r.key: r.value for r in db.query(Setting).all()},
        "matches": [
            {
                "id": m.id, "date": m.date, "status": m.status, "seasonId": m.season_id, "rev": m.rev,
                "doc": m.doc, "summary": m.summary,
            }
            for m in db.query(Match).order_by(Match.date).all()
        ],
        "matchPlayers": [
            {"matchId": r.match_id, "playerId": r.player_id, "side": r.side} for r in db.query(MatchPlayer).all()
        ],
        "playerMatchStats": [
            {"matchId": r.match_id, "playerId": r.player_id, "data": r.data} for r in db.query(PlayerMatchStat).all()
        ],
    }
