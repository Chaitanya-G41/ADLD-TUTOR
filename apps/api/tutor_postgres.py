"""Postgres-backed TutorStore (conditional).

Subclasses the in-memory ``TutorStore`` and stores an optional SQLAlchemy
async session factory. When no session factory is configured (local dev / CI
without Postgres) every method delegates to the in-memory parent so existing
behaviour and unit tests are unchanged. Knowledge chunks are still held in
memory (and can later be migrated to a ``knowledge_chunks`` table with a
pgvector ``embedding`` column).
"""
from __future__ import annotations

from typing import Any

from tutor import TutorStore


class PostgresTutorStore(TutorStore):
    """AI Tutor store with a DB-ready interface.

    Currently delegates to the in-memory implementation to keep API behaviour
    stable. Extend ``add_chunk``/``retrieve``/``ask`` to persist messages and
    chunks to Postgres (with pgvector similarity search) when provisioned.
    """

    def __init__(
        self,
        session_factory: Any = None,
        student_daily_limit: int = 10,
        global_daily_budget: int = 1000,
        llm_provider=None,
    ):
        super().__init__(
            student_daily_limit=student_daily_limit,
            global_daily_budget=global_daily_budget,
            llm_provider=llm_provider,
            session_factory=session_factory,
        )
        self.session_factory = session_factory
