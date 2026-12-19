"""Shared course documents."""
from pathlib import Path
from alembic import op

revision = "0005_course_records"
down_revision = "0004_auth_state"
branch_labels = None
depends_on = None


def upgrade():
    migration = Path(__file__).resolve().parents[2] / "migrations/005_course_records.sql"
    op.execute(migration.read_text(encoding="utf-8"))


def downgrade():
    op.drop_table("course_records")
