"""DB engine/session wiring. SQLite by default; URL overridable via env."""
import os

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass

DEFAULT_URL = f"sqlite:///{os.path.join(os.path.dirname(__file__), '..', 'data', 'app.db')}"

engine = create_engine(
    os.environ.get("APP_DB_URL", DEFAULT_URL),
    connect_args={"check_same_thread": False} if os.environ.get("APP_DB_URL", DEFAULT_URL).startswith("sqlite") else {},
)

if engine.url.get_backend_name() == "sqlite":
    @event.listens_for(engine, "connect")
    def _set_sqlite_pragmas(dbapi_conn, _rec):
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys = ON")
        cur.execute("PRAGMA journal_mode = WAL")
        cur.close()

SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
