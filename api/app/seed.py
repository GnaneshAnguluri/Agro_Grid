import argparse

from argon2 import PasswordHasher

from .models import Account, Base, Session, Trip, demo, engine
from .planner import morning

roles = {
    "Coordinator": "ops",
    "Driver": "driver",
    "Market": "buyer",
    "Storage": "storage",
    "Asha": "farmer",
    "Imran": "farmer",
    "Meera": "farmer",
}


def seed():
    if not demo:
        raise RuntimeError("Demo only")
    if engine.dialect.name == "sqlite":
        Base.metadata.create_all(engine)
    with Session.begin() as db:
        if db.get(Trip, "demo") is None:
            db.add(Trip(org="demo", state=morning()))
        for name, role in roles.items():
            if not db.get(Account, name):
                db.add(
                    Account(
                        username=name,
                        role=role,
                        org="demo",
                        password=PasswordHasher().hash("Morning-" + name),
                    )
                )


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--scenario", choices=["morning"], default="morning")
    p.parse_args()
    seed()
