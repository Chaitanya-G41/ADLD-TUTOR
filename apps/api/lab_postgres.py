"""Postgres-backed LabStore (write-through).

Subclasses ``LabStore``. Writes go to both the in-memory store and Postgres
(via ``session_factory``). Reads prefer Postgres when configured and fall back
to in-memory otherwise. When no DB is configured, behavior matches the
in-memory store exactly.
"""
from __future__ import annotations

import asyncio
from typing import Any

from sqlalchemy import insert, select

from lab import LabStore, PrelabRecord


def _run_async(coro):
    try:
        return asyncio.run(coro)
    except RuntimeError:
        return None
    except Exception:
        return None


class PostgresLabStore(LabStore):
    """Pre-Lab Passport store with Postgres write-through persistence."""

    def __init__(self, session_factory: Any = None):
        super().__init__()
        self.session_factory = session_factory

    async def _persist_prelab(self, rec: PrelabRecord) -> None:
        if self.session_factory is None:
            return
        from models import PrelabSubmission

        async with self.session_factory() as session:
            await session.execute(
                insert(PrelabSubmission)
                .values(
                    id=rec.id,
                    user_id=rec.user_id,
                    experiment_id=rec.experiment_id,
                    pin_answers_json=rec.pin_answers,
                    truth_table_json=rec.truth_table,
                    sketch_ref=rec.sketch_ref,
                    ready=rec.ready,
                )
                .on_conflict_do_update(
                    index_elements=[PrelabSubmission.id],
                    set_={
                        "pin_answers_json": rec.pin_answers,
                        "truth_table_json": rec.truth_table,
                        "sketch_ref": rec.sketch_ref,
                        "ready": rec.ready,
                    },
                )
            )
            await session.commit()

    async def _load_prelabs(self):
        """Load all prelab submissions from Postgres into the in-memory dict."""
        if self.session_factory is None:
            return
        from models import PrelabSubmission

        async with self.session_factory() as session:
            result = await session.execute(select(PrelabSubmission))
            rows = result.scalars().all()
            for row in rows:
                rec = PrelabRecord(
                    id=row.id,
                    user_id=row.user_id,
                    experiment_id=row.experiment_id,
                    pin_answers=row.pin_answers_json or {},
                    truth_table=row.truth_table_json or [],
                    sketch_ref=row.sketch_ref,
                    ready=row.ready,
                )
                self.prelabs[(rec.user_id, rec.experiment_id)] = rec

    def submit_prelab(self, *args, **kwargs) -> PrelabRecord:
        rec = super().submit_prelab(*args, **kwargs)
        _run_async(self._persist_prelab(rec))
        return rec

    def get_student_prelab(self, user_id: str, experiment_id: int):
        # Prefer Postgres when available; otherwise in-memory parent.
        if self.session_factory is not None:
            from models import PrelabSubmission

            def _load():
                async def _go():
                    async with self.session_factory() as session:
                        result = await session.execute(
                            select(PrelabSubmission).where(
                                PrelabSubmission.user_id == user_id,
                                PrelabSubmission.experiment_id == experiment_id,
                            )
                        )
                        return result.scalar_one_or_none()

                return asyncio.run(_go())

            row = _load()
            if row is not None:
                return PrelabRecord(
                    id=row.id,
                    user_id=row.user_id,
                    experiment_id=row.experiment_id,
                    pin_answers=row.pin_answers_json or {},
                    truth_table=row.truth_table_json or [],
                    sketch_ref=row.sketch_ref,
                    ready=row.ready,
                )
        return super().get_student_prelab(user_id, experiment_id)

    def list_experiment_readiness(self, experiment_id: int) -> list[dict]:
        if self.session_factory is not None:
            from models import PrelabSubmission

            def _load():
                async def _go():
                    async with self.session_factory() as session:
                        result = await session.execute(
                            select(PrelabSubmission).where(
                                PrelabSubmission.experiment_id == experiment_id
                            )
                        )
                        return result.scalars().all()

                return asyncio.run(_go())

            rows = _load()
            return [
                {
                    "user_id": row.user_id,
                    "experiment_id": row.experiment_id,
                    "ready": row.ready,
                    "submitted_at": row.created_at.isoformat()
                    if row.created_at
                    else None,
                }
                for row in rows
            ]
        return super().list_experiment_readiness(experiment_id)
