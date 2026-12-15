"""Postgres-backed LabStore (conditional).

Subclasses the in-memory ``LabStore`` and stores an optional SQLAlchemy
async session factory. When no session factory is configured (local dev / CI
without Postgres) every method delegates to the in-memory parent so existing
behaviour and unit tests are unchanged. Pre-lab records can later be persisted
to the ``prelab_submissions`` table (with ``sketch_ref`` pointing at MinIO).
"""
from __future__ import annotations

from typing import Any

from lab import LabStore


class PostgresLabStore(LabStore):
    """Pre-Lab Passport store with a DB-ready interface.

    Currently delegates to the in-memory implementation to keep API behaviour
    stable. Extend ``submit_prelab`` to write to ``prelab_submissions`` when
    Postgres is provisioned; ``sketch_ref`` values reference MinIO objects.
    """

    def __init__(self, session_factory: Any = None):
        super().__init__()
        self.session_factory = session_factory
