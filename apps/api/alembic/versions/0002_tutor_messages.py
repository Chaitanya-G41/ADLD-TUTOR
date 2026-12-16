"""Add tutor_messages table for AI tutor conversation persistence.

Revision ID: 0002_tutor_messages
Revises: 0001_initial
Create Date: 2026-12-16
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = "0002_tutor_messages"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "tutor_messages",
        sa.Column("id", postgresql.UUID(as_uuid=False), nullable=False),
        sa.Column(
            "user_id",
            postgresql.UUID(as_uuid=False),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("topic", sa.Text(), nullable=False),
        sa.Column(
            "question_id",
            sa.Text(),
            sa.ForeignKey("questions.id"),
            nullable=True,
        ),
        sa.Column("prompt", sa.Text(), nullable=False),
        sa.Column("reply", sa.Text(), nullable=False),
        sa.Column("mode", sa.Text(), nullable=False),
        sa.Column("confidence", sa.Float(), nullable=False, server_default="0.0"),
        sa.Column(
            "sources_json",
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default="[]",
        ),
        sa.Column("ai_generated", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column(
            "escalate_to_doubt_hub",
            sa.Boolean(),
            nullable=False,
            server_default="false",
        ),
        sa.Column("feedback", sa.Text(), nullable=True),
        sa.Column("feedback_reason", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_tutor_messages_user_id", "tutor_messages", ["user_id"]
    )
    op.create_index(
        "ix_tutor_messages_created_at", "tutor_messages", ["created_at"]
    )


def downgrade() -> None:
    op.drop_index("ix_tutor_messages_created_at", table_name="tutor_messages")
    op.drop_index("ix_tutor_messages_user_id", table_name="tutor_messages")
    op.drop_table("tutor_messages")
