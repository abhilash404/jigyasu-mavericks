# Jigyasu Cricket

Turf cricket scoring and stats app for Jigyasu. Mobile-first PWA.

- `frontend/` – Vue 3 + Vite + Tailwind, installable PWA. Holds the scoring engine (`src/engine`), which runs on the scorer's phone so scoring works offline.
- `backend/` – FastAPI + SQLAlchemy. SQLite locally, Postgres in production (`DATABASE_URL`).

## Run locally

```bash
# backend
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt     # on Mac/Linux: .venv/bin/pip
.venv/Scripts/python -m app.create_admin <username> <password> "<Display name>"
.venv/Scripts/uvicorn app.main:app --reload

# frontend (second terminal)
cd frontend
npm install
npm run dev        # http://localhost:5173, proxies /api to the backend
npm test           # engine unit tests
```

## Rules (decided with the admin, Dec 2026)

These override the original plan PDF where they differ.

- 6 balls per over, always. Overs per innings is set per match.
- Innings ends when overs finish, when wickets = batting team size − 1 (no last man standing), or when the target is reached. Target = first-innings score + 1.
- **No byes, no leg-byes.** Wide = 1 run + any extra runs run (all wides). No-ball = 1 run + runs the batter hits (credited to the batter). Free hit off by default.
- Dismissals allowed off a wide: stumped, run out, hit wicket. Off a no-ball (or free hit): run out only.
- **Retired = out.** Counts as a wicket, not credited to the bowler, the batter does not return.
- After a catch the new batter takes strike. After a run-out the scorer picks the incoming batter and who is on strike.
- Same bowler for two overs in a row: warning that the scorer can override.
- Late players can be added to either team at any time (from the list of pool players not in the match, or a new player).
- Tie → super over (1 over, max 2 wickets, team that batted second bats first). Repeats as innings 5/6, 7/8… Super over stats are excluded from career stats.
- Ended-early innings and abandoned matches **count** in stats.
- No common player and no turf-time handling for now.
- Player batting hand / bowling style default to right-hand bat, medium pace. Profile info only. Cannot be changed for a player who is in a live match.

## People and access

- **Viewer**: opens the link, taps *View*. No login. Sees only what is on the server.
- **Scorer**: logs in. Creates players and matches, scores. Works offline; everything syncs when the phone is back online.
- **Admin** (also a scorer): manages scorer accounts, starts and ends seasons, edits points and default rules, exports a JSON backup, and can **take over** a match whose scorer's phone died.
- Only one scorer can score a match. Anyone else is refused until the admin hands the match over.

## Seasons and awards

- A season runs from when the admin starts it until the admin ends it.
- Orange Cap: most runs (tie → higher strike rate). Purple Cap: most wickets (tie → lower economy).
- Player of the Match uses a points formula (editable in Settings, frozen at match end). The scorer can also pick a Favourite Player.
