import os
from datetime import UTC, datetime

from dotenv import load_dotenv
from sqlalchemy import JSON, DateTime, UniqueConstraint, create_engine
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

load_dotenv()
demo = os.getenv("APP_ENV", "demo") == "demo"
default_url = (
    "sqlite:////tmp/morning.sqlite"
    if os.getenv("VERCEL")
    else "sqlite:///morning.sqlite"
)
url = os.environ.get("DATABASE_URL", default_url)
if not demo and not url.startswith("postgresql+psycopg://"):
    raise RuntimeError("Configure a separate PostgreSQL database")
engine = create_engine(url)
Session = sessionmaker(engine)


def now():
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Account(Base):
    __tablename__ = "accounts"
    username: Mapped[str] = mapped_column(primary_key=True)
    role: Mapped[str]
    org: Mapped[str]
    password: Mapped[str]


class Login(Base):
    __tablename__ = "sessions"
    token: Mapped[str] = mapped_column(primary_key=True)
    username: Mapped[str]
    csrf: Mapped[str]
    expires: Mapped[float]


class Trip(Base):
    __tablename__ = "trips"
    org: Mapped[str] = mapped_column(primary_key=True)
    revision: Mapped[int] = mapped_column()
    state: Mapped[dict] = mapped_column(JSON)
    __mapper_args__ = {"version_id_col": revision}


class Event(Base):
    __tablename__ = "events"
    __table_args__ = (UniqueConstraint("org", "actor", "request"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    org: Mapped[str]
    actor: Mapped[str]
    request: Mapped[str]
    digest: Mapped[str]
    kind: Mapped[str]
    revision: Mapped[int] = mapped_column()
    snapshot: Mapped[dict] = mapped_column(JSON)
    created: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Scenario(Base):
    __tablename__ = "scenarios"
    id: Mapped[str] = mapped_column(primary_key=True)
    actor: Mapped[str]
    org: Mapped[str]
    revision: Mapped[int] = mapped_column()
    source: Mapped[dict] = mapped_column(JSON)
    result: Mapped[dict] = mapped_column(JSON)


class Position(Base):
    __tablename__ = "positions"
    org: Mapped[str] = mapped_column(primary_key=True)
    measured: Mapped[float]
    lat: Mapped[float]
    lng: Mapped[float]
    accuracy: Mapped[float]
