"""Password and email OTP authentication."""
from pathlib import Path
from alembic import op

revision = "0006_password_otp_auth"
down_revision = "0005_course_records"
branch_labels = None
depends_on = None


def upgrade():
    migration = Path(__file__).resolve().parents[2] / "migrations/006_password_otp_auth.sql"
    op.execute(migration.read_text(encoding="utf-8"))


def downgrade():
    op.execute("DROP INDEX IF EXISTS email_otps_lookup_idx")
    op.execute("DROP TABLE IF EXISTS email_otps")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS email_verified")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS password_hash")
