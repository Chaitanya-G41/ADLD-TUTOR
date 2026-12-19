"""Persist session verification, section assignments and roster data."""
from pathlib import Path
from alembic import op

revision = "0004_auth_state"
down_revision = "0003_phase4_tables"
branch_labels = None
depends_on = None


def upgrade():
    migration = Path(__file__).resolve().parents[2] / "migrations/004_auth_state.sql"
    for statement in migration.read_text(encoding="utf-8").split(";"):
        if statement.strip():
            op.execute(statement)


def downgrade():
    op.drop_table("student_roster")
    op.drop_column("role_allowlist", "sections")
    op.drop_column("users", "section_code")
    op.drop_column("users", "totp_enrolled")
    op.drop_column("sessions", "totp_verified")
