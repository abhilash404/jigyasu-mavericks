"""Create (or reset) the admin account:  python -m app.create_admin <username> <password> "<name>" """

import sys

from .auth import hash_password
from .db import SessionLocal, init_db
from .models import User


def main() -> None:
    if len(sys.argv) < 3:
        print('usage: python -m app.create_admin <username> <password> ["Display name"]')
        raise SystemExit(1)
    username, password = sys.argv[1].strip().lower(), sys.argv[2]
    name = sys.argv[3] if len(sys.argv) > 3 else username
    init_db()
    db = SessionLocal()
    user = db.query(User).filter(User.username == username).first()
    if user:
        user.password_hash = hash_password(password)
        user.role = "admin"
        user.active = True
        print(f"Reset password and admin role for {username}")
    else:
        db.add(User(username=username, name=name, password_hash=hash_password(password), role="admin"))
        print(f"Created admin {username}")
    db.commit()


if __name__ == "__main__":
    main()
