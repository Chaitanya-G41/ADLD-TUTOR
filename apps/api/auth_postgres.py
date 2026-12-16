"""Postgres-backed auth/session/consent/audit store (conditional).

Subclasses the in-memory ``InMemoryAuthStore`` and stores an optional
SQLAlchemy async session factory. When no session factory is configured
(local dev / CI) all behaviour is unchanged (in-memory). When Postgres is
provisioned the CRUD methods can be extended to persist users, sessions,
consent records, the role allowlist, and audit log entries to the tables in
``apps/api/models.py``.
"""
from __future__ import annotations

from typing import Any

from store import InMemoryAuthStore


class PostgresAuthStore(InMemoryAuthStore):
    """Auth/session/consent/audit store with a DB-ready interface.

    Currently delegates to the in-memory implementation to keep API behaviour
    stable. Extend the methods to issue SQLAlchemy statements against
    ``session_factory`` when Postgres is provisioned.
    """

    def __init__(self, admin_emails: frozenset[str] = frozenset(), session_factory: Any = None):
        super().__init__(admin_emails=admin_emails)
        self.session_factory = session_factory
