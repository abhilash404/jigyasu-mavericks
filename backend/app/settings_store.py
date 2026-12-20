"""App settings kept in the database and edited by the admin."""

from sqlalchemy.orm import Session

from .models import Setting

DEFAULTS: dict[str, dict] = {
    "points": {
        "run": 1, "four": 1, "six": 2, "milestone25": 5, "milestone50": 10, "duck": -2,
        "wicket": 20, "dot": 1, "maiden": 8, "wideOrNoBall": -1, "haul3": 10, "haul5": 20,
        "catch": 8, "runOut": 10, "stumping": 10,
    },
    "rules": {
        "ballsPerOver": 6, "overs": 6, "wideRuns": 1, "noBallRuns": 1, "freeHit": False,
        "blockConsecutiveOvers": False, "superOverWickets": 2, "superOverBatFirst": "second",
    },
    # minimum balls for strike-rate and economy leaderboards
    "thresholds": {"minBallsFaced": 12, "minBallsBowled": 12},
}


def get_all(db: Session) -> dict:
    out = {k: dict(v) for k, v in DEFAULTS.items()}
    for row in db.query(Setting).all():
        if row.key in out:
            out[row.key].update(row.value)
    return out


def put(db: Session, key: str, value: dict) -> None:
    if key not in DEFAULTS:
        raise KeyError(key)
    clean = {k: v for k, v in value.items() if k in DEFAULTS[key]}
    row = db.get(Setting, key)
    if row:
        row.value = {**row.value, **clean}
    else:
        db.add(Setting(key=key, value=clean))
