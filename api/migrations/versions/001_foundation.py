from alembic import op

from api.app.models import Base

revision = "001"
down_revision = None


def upgrade():
    conn = op.get_bind()
    if conn.dialect.name == "postgresql":
        op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    Base.metadata.create_all(conn)
    if conn.dialect.name == "postgresql":
        op.execute(
            "ALTER TABLE positions ADD COLUMN location geography(Point,4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng,lat),4326)::geography) STORED"
        )
        op.execute("CREATE INDEX position_geo ON positions USING gist(location)")


def downgrade():
    Base.metadata.drop_all(op.get_bind())
