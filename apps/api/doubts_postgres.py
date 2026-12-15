"""Postgres-backed DoubtHubStore (conditional).

Subclasses the in-memory ``DoubtHubStore`` and stores an optional SQLAlchemy
async session factory. When no session factory is configured (local dev / CI
without Postgres) every method delegates to the in-memory parent so existing
behaviour and unit tests are unchanged. When ``session_factory`` is provided
the same methods can be extended to persist threads/posts/notifications to
Postgres; the session factory is stored for that incremental wiring.
"""
from __future__ import annotations

from typing import Any

from doubts import DoubtHubStore


class PostgresDoubtHubStore(DoubtHubStore):
    """Doubt Hub store with a DB-ready interface.

    Currently delegates to the in-memory implementation to keep API behaviour
    stable. Extend the CRUD methods to issue SQLAlchemy statements against
    ``session_factory`` when Postgres is provisioned.
    """

    def __init__(self, session_factory: Any = None):
        super().__init__()
        self.session_factory = session_factory
