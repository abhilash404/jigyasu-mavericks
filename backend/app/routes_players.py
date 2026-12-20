import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .auth import current_user
from .config import settings
from .db import get_db
from .models import Match, MatchPlayer, Player, User

router = APIRouter(prefix="/api")

LIVE_STATUSES = ("setup", "live", "break", "tied")


def player_out(p: Player) -> dict:
    return {
        "id": p.id, "name": p.name, "nickname": p.nickname, "role": p.role, "batHand": p.bat_hand,
        "bowlStyle": p.bowl_style, "photoUrl": p.photo_url, "active": p.active,
    }


class PlayerIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    nickname: str | None = None
    role: str = "allrounder"
    batHand: str = "R"
    bowlStyle: str = "Medium pace"
    active: bool = True


@router.get("/players")
def list_players(db: Session = Depends(get_db)):
    return [player_out(p) for p in db.query(Player).order_by(Player.name).all()]


@router.get("/players/{player_id}")
def get_player(player_id: str, db: Session = Depends(get_db)):
    p = db.get(Player, player_id)
    if not p:
        raise HTTPException(404, "No such player")
    return player_out(p)


def in_live_match(db: Session, player_id: str) -> bool:
    return (
        db.query(MatchPlayer)
        .join(Match, Match.id == MatchPlayer.match_id)
        .filter(MatchPlayer.player_id == player_id, Match.status.in_(LIVE_STATUSES))
        .first()
        is not None
    )


@router.put("/players/{player_id}")
def upsert_player(player_id: str, body: PlayerIn, _: User = Depends(current_user), db: Session = Depends(get_db)):
    """Create or update. The id is made on the phone so players can be added offline."""
    if body.batHand not in ("R", "L"):
        raise HTTPException(400, "Batting hand must be R or L")
    p = db.get(Player, player_id)
    if p is None:
        p = Player(id=player_id)
        db.add(p)
    elif (p.bat_hand != body.batHand or p.bowl_style != body.bowlStyle) and in_live_match(db, player_id):
        raise HTTPException(409, "Batting hand and bowling style can't change while the player is in a live match")
    p.name = body.name.strip()
    p.nickname = (body.nickname or "").strip() or None
    p.role = body.role
    p.bat_hand = body.batHand
    p.bowl_style = body.bowlStyle
    p.active = body.active
    db.commit()
    return player_out(p)


@router.post("/players/{player_id}/photo")
async def upload_photo(
    player_id: str, file: UploadFile = File(...), _: User = Depends(current_user), db: Session = Depends(get_db)
):
    p = db.get(Player, player_id)
    if not p:
        raise HTTPException(404, "No such player")
    if file.content_type not in ("image/jpeg", "image/png", "image/webp"):
        raise HTTPException(400, "Photo must be JPEG, PNG or WebP")
    data = await file.read()
    if len(data) > 2_000_000:
        raise HTTPException(400, "Photo is too large (max 2 MB)")
    ext = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}[file.content_type]
    name = f"{player_id}-{uuid.uuid4().hex[:8]}.{ext}"
    folder = Path(settings.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    (folder / name).write_bytes(data)
    if p.photo_url and p.photo_url.startswith("/uploads/"):
        old = folder / p.photo_url.removeprefix("/uploads/")
        old.unlink(missing_ok=True)
    p.photo_url = f"/uploads/{name}"
    db.commit()
    return player_out(p)
