"""Leaderboards, caps and career stats: plain sums over player_match_stats."""

from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .db import get_db
from .models import Match, MatchPlayer, Player, PlayerMatchStat, Season
from .routes_players import player_out
from .settings_store import get_all

router = APIRouter(prefix="/api")

FINISHED = ("completed", "abandoned")


def _season_filter(db: Session, season: str):
    """season = 'current' | 'all' | <id>. Returns (season_id or None, season dict or None)."""
    if season == "all":
        return None, None
    if season == "current":
        s = db.query(Season).filter(Season.ended_at.is_(None)).order_by(Season.id.desc()).first()
        if not s:
            s = db.query(Season).order_by(Season.id.desc()).first()
    else:
        try:
            s = db.get(Season, int(season))
        except ValueError:
            s = None
    if not s:
        # no season has ever been started: "this season" means everything so far
        return (None, None) if season == "current" else (-1, None)
    return s.id, season_out(s)


def season_out(s: Season) -> dict:
    return {
        "id": s.id, "name": s.name, "startedAt": s.started_at.isoformat(),
        "endedAt": s.ended_at.isoformat() if s.ended_at else None, "active": s.ended_at is None,
    }


def _rows(db: Session, season_id: int | None, player_id: str | None = None):
    q = db.query(PlayerMatchStat, Match).join(Match, Match.id == PlayerMatchStat.match_id)
    q = q.filter(Match.status.in_(FINISHED))
    if season_id is not None:
        q = q.filter(Match.season_id == season_id)
    if player_id:
        q = q.filter(PlayerMatchStat.player_id == player_id)
    return q.order_by(Match.date, Match.created_at).all()


def _blank() -> dict:
    return {
        "matches": 0, "wins": 0, "losses": 0, "ties": 0, "innings": 0, "runs": 0, "balls": 0, "fours": 0,
        "sixes": 0, "outs": 0, "notOuts": 0, "highest": 0, "highestNotOut": False, "thirties": 0, "fifties": 0,
        "ducks": 0, "bowlInnings": 0, "bowlBalls": 0, "bowlRuns": 0, "wickets": 0, "maidens": 0, "bestW": 0,
        "bestR": 0, "hauls3": 0, "hauls5": 0, "dotsBowled": 0, "dotsFaced": 0, "wides": 0, "noballs": 0,
        "catches": 0, "runOuts": 0, "stumpings": 0, "points": 0, "pom": 0, "fav": 0,
        "dismissals": {},
    }


def aggregate(rows) -> dict[str, dict]:
    out: dict[str, dict] = defaultdict(_blank)
    for st, _m in rows:
        a = out[st.player_id]
        d = st.data or {}
        a["matches"] += 1
        a["wins"] += st.result == "W"
        a["losses"] += st.result == "L"
        a["ties"] += st.result == "T"
        if st.batted:
            a["innings"] += 1
            a["runs"] += st.runs
            a["balls"] += st.balls
            a["fours"] += st.fours
            a["sixes"] += st.sixes
            a["dotsFaced"] += d.get("dots", 0)
            if st.out:
                a["outs"] += 1
                how = d.get("how") or "other"
                a["dismissals"][how] = a["dismissals"].get(how, 0) + 1
                if st.runs == 0:
                    a["ducks"] += 1
            else:
                a["notOuts"] += 1
            if st.runs > a["highest"] or (st.runs == a["highest"] and not st.out):
                a["highest"] = st.runs
                a["highestNotOut"] = not st.out
            if st.runs >= 50:
                a["fifties"] += 1
            elif st.runs >= 30:
                a["thirties"] += 1
        if st.bowl_balls or d.get("wides") or d.get("noballs"):
            a["bowlInnings"] += 1
            a["bowlBalls"] += st.bowl_balls
            a["bowlRuns"] += st.bowl_runs
            a["wickets"] += st.wickets
            a["maidens"] += st.maidens
            a["dotsBowled"] += d.get("bowlDots", 0)
            a["wides"] += d.get("wides", 0)
            a["noballs"] += d.get("noballs", 0)
            if st.wickets > a["bestW"] or (st.wickets == a["bestW"] and st.bowl_runs < a["bestR"]):
                a["bestW"], a["bestR"] = st.wickets, st.bowl_runs
            if st.wickets >= 5:
                a["hauls5"] += 1
            elif st.wickets >= 3:
                a["hauls3"] += 1
        a["catches"] += st.catches
        a["runOuts"] += st.run_outs
        a["stumpings"] += st.stumpings
        a["points"] += st.points
        a["pom"] += st.is_pom
        a["fav"] += st.is_fav
    for a in out.values():
        a["average"] = round(a["runs"] / a["outs"], 2) if a["outs"] else None
        a["strikeRate"] = round(a["runs"] * 100 / a["balls"], 1) if a["balls"] else None
        a["economy"] = round(a["bowlRuns"] * 6 / a["bowlBalls"], 2) if a["bowlBalls"] else None
        a["bowlAverage"] = round(a["bowlRuns"] / a["wickets"], 2) if a["wickets"] else None
        a["bowlStrikeRate"] = round(a["bowlBalls"] / a["wickets"], 1) if a["wickets"] else None
        a["winPct"] = round(a["wins"] * 100 / a["matches"]) if a["matches"] else 0
    return dict(out)


def _board(agg, players, key, reverse=True, filt=None, tie=None, limit=10):
    items = [(pid, a) for pid, a in agg.items() if pid in players and (filt is None or filt(a))]
    items = [(pid, a) for pid, a in items if a.get(key) is not None]

    def sort_key(item):
        a = item[1]
        primary = a[key] if reverse else -a[key]
        return (primary, tie(a) if tie else 0)

    items.sort(key=sort_key, reverse=True)
    return [{"player": players[pid], "value": a[key], "stats": a} for pid, a in items[:limit] if a[key] or not reverse]


@router.get("/stats/leaderboards")
def leaderboards(season: str = "current", db: Session = Depends(get_db)):
    season_id, season_info = _season_filter(db, season)
    th = get_all(db)["thresholds"]
    agg = aggregate(_rows(db, season_id))
    players = {p.id: player_out(p) for p in db.query(Player).all()}
    min_b, min_bb = th["minBallsFaced"], th["minBallsBowled"]
    boards = {
        # Orange Cap: most runs, tie -> higher strike rate
        "orange": _board(agg, players, "runs", tie=lambda a: a["strikeRate"] or 0),
        # Purple Cap: most wickets, tie -> lower economy
        "purple": _board(agg, players, "wickets", tie=lambda a: -(a["economy"] if a["economy"] is not None else 99)),
        "sixes": _board(agg, players, "sixes"),
        "fours": _board(agg, players, "fours"),
        "strikeRate": _board(agg, players, "strikeRate", filt=lambda a: a["balls"] >= min_b),
        "economy": _board(agg, players, "economy", reverse=False, filt=lambda a: a["bowlBalls"] >= min_bb),
        "catches": _board(agg, players, "catches"),
        "pom": _board(agg, players, "pom"),
        "fav": _board(agg, players, "fav"),
        "mvp": _board(agg, players, "points"),
    }
    matches = db.query(Match).filter(Match.status.in_(FINISHED))
    if season_id is not None:
        matches = matches.filter(Match.season_id == season_id)
    return {"season": season_info, "matches": matches.count(), "thresholds": th, "boards": boards}


@router.get("/players/{player_id}/profile")
def profile(player_id: str, season: str = "all", db: Session = Depends(get_db)):
    p = db.get(Player, player_id)
    if not p:
        raise HTTPException(404, "No such player")
    season_id, season_info = _season_filter(db, season)
    rows = _rows(db, season_id, player_id)
    career = aggregate(rows).get(player_id, _blank())
    names = {pl.id: pl.name for pl in db.query(Player).all()}
    match_ids = [m.id for _st, m in rows]
    lineups: dict[str, list[MatchPlayer]] = defaultdict(list)
    if match_ids:
        for mp in db.query(MatchPlayer).filter(MatchPlayer.match_id.in_(match_ids)).all():
            lineups[mp.match_id].append(mp)
    log = []
    for st, m in rows:
        team = [names.get(x.player_id, "?") for x in lineups[m.id] if x.side == st.side and x.player_id != player_id]
        opp = [names.get(x.player_id, "?") for x in lineups[m.id] if x.side != st.side]
        summary = m.summary or {}
        log.append({
            "matchId": m.id, "date": m.date, "title": m.title, "result": m.result_text, "side": st.side,
            "teamName": ((summary.get("teams") or {}).get(st.side) or {}).get("name"),
            "outcome": st.result, "teammates": team, "opponents": opp, "isPom": st.is_pom, "isFav": st.is_fav,
            "stats": st.data,
        })
    live = (
        db.query(Match)
        .join(MatchPlayer, MatchPlayer.match_id == Match.id)
        .filter(MatchPlayer.player_id == player_id, Match.status.notin_(FINISHED))
        .count()
    )
    return {"player": player_out(p), "season": season_info, "career": career, "log": log[::-1], "inLiveMatch": live > 0}


@router.get("/seasons")
def list_seasons(db: Session = Depends(get_db)):
    return [season_out(s) for s in db.query(Season).order_by(Season.id.desc()).all()]
