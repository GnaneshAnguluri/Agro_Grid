import asyncio
import hashlib
import json
import os
import secrets
import time
from copy import deepcopy
from datetime import datetime
from pathlib import Path
from uuid import uuid4

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm.exc import StaleDataError

from .fleet import Experiment, solve
from .forecast import status
from .models import (
    Account,
    Event,
    Login,
    Position,
    Scenario,
    Session,
    Trip,
    demo,
    engine,
)
from .planner import compare
from .seed import seed, roles
from .workflow import apply, check, project

app = FastAPI(title="AgroGrid")
root = "/api/v1"


class Credentials(BaseModel):
    username: str
    password: str = Field(max_length=128)


class Command(BaseModel):
    model_config = ConfigDict(extra="allow")
    request_id: str = Field(min_length=1, max_length=100)
    version: int | None = None
    revision: int | None = None


class Plan(Command):
    lot_ids: list[str]
    vehicle_id: str
    depart_at: datetime


_seeded = False


def ensure_demo_seeded():
    global _seeded
    if _seeded or not demo or engine.dialect.name != "sqlite":
        return
    seed()
    _seeded = True


def db_session():
    ensure_demo_seeded()
    with Session() as db:
        yield db


def auth(req: Request, db=Depends(db_session)):
    login = db.get(Login, req.cookies.get("agro", ""))
    check(login and login.expires > time.time(), "Sign in again", 401)
    if req.method != "GET":
        check(
            secrets.compare_digest(req.headers.get("x-csrf", ""), login.csrf),
            "Invalid session token",
            403,
        )
    return db.get(Account, login.username), db, login


@app.exception_handler(HTTPException)
async def errors(req, e):
    return JSONResponse(
        {
            "message": e.detail,
            "code": "STALE_PLAN" if e.detail == "STALE_PLAN" else "REQUEST_ERROR",
        },
        status_code=e.status_code,
    )


@app.exception_handler(IntegrityError)
@app.exception_handler(StaleDataError)
async def conflict(req, e):
    return JSONResponse(
        {"code": "STALE_PLAN", "message": "Reload current terms"}, status_code=409
    )


@app.get(root + "/forecasts")
def forecasts(ctx=Depends(auth)):
    check(ctx[0].role == "ops", "Access denied", 403)
    return [status(k) for k in ("price", "demand", "quality_loss")]


@app.get(root + "/health")
def health():
    return {"ok": True, "demo": demo}


@app.get(root + "/ready")
def ready(db=Depends(db_session)):
    db.execute(select(Trip.revision).limit(1))
    return {"ok": True}


@app.post(root + "/login")
def login(a: Credentials, response: Response, req: Request, db=Depends(db_session)):
    check(req.headers.get("x-agro") == "web", "Invalid origin", 403)
    u = db.get(Account, a.username)
    check(u and (demo or u.org != "demo"), "Invalid credentials", 401)
    try:
        PasswordHasher().verify(u.password, a.password)
    except VerificationError:
        raise HTTPException(401, "Invalid credentials")
    return start_session(db, u, response)


def start_session(db, u, response):
    session = Login(
        token=secrets.token_urlsafe(),
        username=u.username,
        csrf=secrets.token_urlsafe(),
        expires=time.time() + 28800,
    )
    db.add(session)
    response.set_cookie(
        "agro",
        session.token,
        max_age=28800,
        httponly=True,
        secure=not demo,
        samesite="strict",
        path="/api",
    )
    db.commit()
    return {"role": u.role}


class DemoSwitch(BaseModel):
    username: str


@app.post(root + "/demo-switch")
def switch(a: DemoSwitch, response: Response, ctx=Depends(auth)):
    user, db, current = ctx
    check(demo and user.org == "demo" and a.username in roles, "Demo only", 403)
    target = db.get(Account, a.username)
    check(
        target and target.org == user.org and target.role == roles[a.username],
        "Unknown account",
        403,
    )
    db.delete(current)
    return start_session(db, target, response)


@app.post(root + "/logout")
def logout(response: Response, ctx=Depends(auth)):
    u, db, l = ctx
    db.delete(l)
    db.commit()
    response.delete_cookie("agro", path="/api")
    return {"ok": True}


def snapshot(ctx):
    u, db, l = ctx
    t = db.get(Trip, u.org)
    result = project(t.state, u)
    if u.role in ("ops", "driver"):
        pos = db.get(Position, u.org)
        if pos:
            result["position"] = dict(
                lat=pos.lat, lng=pos.lng, measured=pos.measured, accuracy=pos.accuracy
            )
    return {**result, "csrf": l.csrf, "revision": t.revision, "demo": demo}


@app.get(root + "/state")
def state(response: Response, ctx=Depends(auth)):
    response.headers["Cache-Control"] = "no-store"
    return snapshot(ctx)


@app.get(root + "/receipts/{ref}")
def receipt(ref: str, ctx=Depends(auth)):
    r = snapshot(ctx).get("receipt")
    check(r and r["ref"] == ref, "Receipt unavailable", 404)
    return r


def mutate(ctx, kind, cmd, extra=None):
    u, db, l = ctx
    a = {**cmd.model_dump(mode="json"), **(extra or {})}
    t = db.get(Trip, u.org, with_for_update=True)
    digest = hashlib.sha256(
        json.dumps(
            [
                kind,
                {
                    k: v
                    for k, v in a.items()
                    if kind != "lots" or k not in ("revision", "version")
                },
            ],
            sort_keys=True,
        ).encode()
    ).hexdigest()
    existing = db.scalar(
        select(Event).filter_by(org=u.org, actor=u.username, request=cmd.request_id)
    )
    if existing:
        check(existing.digest == digest, "Request ID reused with different data", 409)
        return {
            **project(existing.snapshot, u),
            "revision": existing.revision,
            "replayed": True,
        }
    if kind in ("store-lot", "match"):
        check(cmd.revision is not None, "Refresh the comparison", 409)
    if cmd.revision is not None:
        check(cmd.revision == t.revision, "STALE_PLAN", 409)
    if kind in (
        "decisions",
        "replan",
        "confirm",
        "dispatch",
        "delivery",
        "handover",
        "pickup",
        "resume",
        "reroute",
        "renew",
        "review-market",
        "match",
        "store-lot",
        "road",
    ):
        check(cmd.version == t.state["version"], "STALE_PLAN", 409)
    try:
        t.state = apply(deepcopy(t.state), u, kind, a)
    except (ValueError, TypeError, KeyError):
        raise HTTPException(422, "Invalid action fields")
    if kind in ("reset", "handover"):
        pos = db.get(Position, u.org)
        if pos:
            db.delete(pos)
    db.flush()
    db.add(
        Event(
            org=u.org,
            actor=u.username,
            kind=kind,
            request=cmd.request_id,
            digest=digest,
            revision=t.revision,
            snapshot=t.state,
        )
    )
    db.commit()
    return snapshot(ctx)


@app.post(root + "/plans", status_code=201)
def plans(a: Plan, ctx=Depends(auth)):
    return mutate(ctx, "plans", a)


@app.post(root + "/roads/{edge}/reports")
def report(edge: str, a: Command, ctx=Depends(auth)):
    return mutate(ctx, "report", a, {"edge": edge})


@app.post(root + "/plans/TR1/decisions")
def decide(a: Command, ctx=Depends(auth)):
    return mutate(ctx, "decisions", a)


@app.post(root + "/plans/TR1/replan")
def revise(a: Command, ctx=Depends(auth)):
    return mutate(ctx, "replan", a)


@app.post(root + "/trips/TR1/dispatch")
def dispatch(a: Command, ctx=Depends(auth)):
    return mutate(ctx, "dispatch", a)


@app.post(root + "/trips/TR1/delivery")
def delivery(a: Command, ctx=Depends(auth)):
    return mutate(ctx, "delivery", a)


@app.get(root + "/storage/search")
def search(start: int, end: int, g: int, crop: str = "Tomato", ctx=Depends(auth)):
    u, db, _ = ctx
    check(u.role in ("ops", "storage"), "Access denied", 403)
    check(1 <= start < end <= 366 and g > 0)
    st = db.get(Trip, u.org).state["storage"]
    free = st["capacity"] * 1000 - max(
        sum(
            b["g"]
            for b in st["bookings"]
            if b["status"] != "Released" and b["start"] <= d < b["end"]
        )
        for d in range(start, end)
    )
    return dict(
        available=not st["incident"] and crop == "Tomato" and free >= g,
        free_g=free,
        rate=st["rate"],
    )


class Sample(BaseModel):
    vehicle_id: str
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    measured: float
    accuracy: float = Field(ge=0)


@app.post(root + "/trips/TR1/positions")
def position(a: Sample, ctx=Depends(auth)):
    u, db, _ = ctx
    t = db.get(Trip, u.org, with_for_update=True)
    check(
        u.role == "driver"
        and t.state["stage"] == "Dispatched"
        and a.vehicle_id == t.state["vehicle"],
        "Not assigned",
        403,
    )
    pos = db.get(Position, u.org)
    check(
        0 < a.measured <= time.time() + 5 and (not pos or a.measured > pos.measured),
        "Older or invalid position",
        409,
    )
    db.merge(Position(org=u.org, **a.model_dump(exclude={"vehicle_id"})))
    db.commit()
    return {"ok": True}


@app.post(root + "/scenarios")
def scenario(ctx=Depends(auth)):
    u, db, _ = ctx
    check(u.role == "ops", "Access denied", 403)
    t = db.get(Trip, u.org)
    sid = str(uuid4())
    db.add(
        Scenario(
            id=sid,
            org=u.org,
            actor=u.username,
            revision=t.revision,
            source=t.state,
            result={},
        )
    )
    db.commit()
    return {"id": sid}


def find(sid, ctx):
    u, db, _ = ctx
    r = db.get(Scenario, sid)
    check(
        r and r.actor == u.username and r.org == u.org and u.role == "ops",
        "Unavailable",
        404,
    )
    return r


class Assumptions(BaseModel):
    closed: list[str]
    available: bool
    loss: int = Field(ge=0)
    capacity: int = Field(ge=0)
    storage_capacity: int = Field(ge=0)


@app.post(root + "/scenarios/{sid}/runs")
def run(sid: str, a: Assumptions, ctx=Depends(auth)):
    r = find(sid, ctx)
    s = deepcopy(r.source)
    before = compare(s)[0]
    check(set(a.closed) <= set(s["roads"]) and a.loss <= before["g"])
    s.update(closed=a.closed, available=a.available, loss=a.loss)
    s["offers"][2]["capacity"] = a.capacity
    after = compare(s)
    best = after[0]
    impacted = sum(
        b["g"] for b in s["storage"]["bookings"] if b["status"] != "Released"
    )
    diff = (
        {}
        if before["reason"] or best["reason"]
        else {
            k: v["net"] - before["shares"][k]["net"] for k, v in best["shares"].items()
        }
    )
    r.result = dict(
        revision=r.revision,
        inputs=a.model_dump(),
        before=before,
        after=after,
        delta=diff,
        unresolved_g=max(0, impacted - a.storage_capacity * 1000),
    )
    ctx[1].commit()
    return r.result


@app.get(root + "/scenarios/{sid}/diff")
def diff(sid: str, ctx=Depends(auth)):
    return find(sid, ctx).result


@app.websocket(root + "/events")
async def events(ws: WebSocket):
    allowed = {os.getenv("PUBLIC_ORIGIN", "http://127.0.0.1:8000")}
    for env_key in ("VERCEL_URL", "VERCEL_BRANCH_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
        host = os.getenv(env_key)
        if host:
            allowed.add(f"https://{host}")
    if demo:
        allowed.update(("http://127.0.0.1:5173", "http://127.0.0.1:8000"))
    if ws.headers.get("origin") not in allowed:
        return await ws.close()
    await ws.accept()
    last = None
    try:
        while True:
            with Session() as db:
                l = db.get(Login, ws.cookies.get("agro", ""))
                if not l or l.expires < time.time():
                    return await ws.close()
                u = db.get(Account, l.username)
                t = db.get(Trip, u.org)
                msg = {
                    "revision": t.revision,
                    "version": t.state["version"],
                    "trip": t.state["ref"],
                }
            if msg != last:
                await ws.send_json(msg)
                last = msg
            try:
                await asyncio.wait_for(ws.receive_text(), timeout=2)
            except asyncio.TimeoutError:
                pass
    except (WebSocketDisconnect, RuntimeError, OSError):
        pass


@app.post(root + "/fleet")
def fleet(a: Experiment, ctx=Depends(auth)):
    check(ctx[0].role == "ops", "Access denied", 403)
    try:
        return solve(a)
    except ValueError as e:
        raise HTTPException(422, str(e))


@app.post(root + "/{kind:path}")
def command(kind: str, a: Command, ctx=Depends(auth)):
    check(
        kind not in ("plans", "report", "decisions", "replan", "dispatch", "delivery"),
        "Use trip endpoint",
        404,
    )
    return mutate(ctx, kind, a)


dist = Path("web/dist")
if (dist / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"))


@app.get("/{page:path}")
def frontend(page: str):
    check(not page.startswith("api/"), "Unknown endpoint", 404)
    return FileResponse(
        dist
        / (
            page
            if page in ("sw.js", "index.html", "receipt.schema.json")
            else "index.html"
        )
    )
