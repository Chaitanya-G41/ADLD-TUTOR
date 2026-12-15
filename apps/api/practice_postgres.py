"""Postgres-backed PracticeStore (conditional).

This module provides a PracticeStore implementation that can be backed by
Postgres/SQLAlchemy when a session factory is configured. For now it
delegates to the in-memory PracticeStore to preserve behavior in environments
without a configured DB. The DB wiring can be completed incrementally.
"""
from __future__ import annotations

from typing import Any

from content import Question
from practice import PracticeStore as MemPracticeStore


class PracticeStore(MemPracticeStore):
    """Practice store with a DB-ready interface.

    Currently delegates to the in-memory implementation to keep API behavior
    stable. When DATABASE_URL/DB session wiring is fully enabled, this class can
    be extended to persist to Postgres.
    """

    def __init__(self, questions: list[Question], session_factory: Any = None):
        super().__init__(questions)
        self.session_factory = session_factory
