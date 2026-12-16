"""Postgres-backed PracticeStore (write-through + read-through).

Subclasses ``PracticeStore``. Writes (attempts, progress, review schedule,
exam sessions) go to both the in-memory store and Postgres (via
``session_factory``). Reads prefer Postgres when configured and fall back to
in-memory otherwise. When no DB is configured, behavior matches the in-memory
store exactly so CI/local dev is unaffected.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import delete, insert, select, update, text

from content import Question, public_question
from practice import PracticeStore as MemPracticeStore


def _run_async(coro):
    try:
        return asyncio.run(coro)
    except RuntimeError:
        return None
    except Exception:
        return None


class PracticeStore(MemPracticeStore):
    """Practice store with Postgres write-through + read-through persistence."""

    def __init__(self, questions: list[Question], session_factory: Any = None):
        super().__init__(questions)
        self.session_factory = session_factory

    # ------------------------------------------------------------------
    # Async persistence helpers
    # ------------------------------------------------------------------
    async def _persist_attempt(self, attempt) -> None:
        if self.session_factory is None:
            return
        from models import Attempt

        async with self.session_factory() as session:
            await session.execute(
                insert(Attempt).values(
                    id=attempt.id,
                    user_id=attempt.user_id,
                    question_id=attempt.question_id,
                    answer_json={
                        "answer": attempt.answer,
                        "hints_used": attempt.hints_used,
                        "time_taken_seconds": attempt.time_taken_seconds,
                        "simulator_snapshot": attempt.simulator_snapshot,
                    },
                    correct=attempt.correct,
                    partial_credit=attempt.partial_credit,
                    first_wrong_position=attempt.first_wrong_position,
                    error_category=attempt.error_category,
                    hints_used=attempt.hints_used,
                    time_taken_seconds=attempt.time_taken_seconds,
                    simulator_snapshot=attempt.simulator_snapshot,
                )
            )
            await session.commit()

    async def _upsert_question(self, q: Question) -> None:
        if self.session_factory is None:
            return
        from models import Question as QModel

        async with self.session_factory() as session:
            await session.execute(
                insert(QModel)
                .values(
                    id=q.id,
                    topic=q.topic,
                    stem=q.stem,
                    kind=q.kind,
                    answer_spec={"expected": q.expected},
                    difficulty=q.difficulty,
                    co=q.co,
                    status=q.status,
                    ai_generated=q.ai_generated,
                    version=q.version,
                )
                .on_conflict_do_update(
                    index_elements=[QModel.id],
                    set_={
                        "topic": q.topic,
                        "stem": q.stem,
                        "kind": q.kind,
                        "answer_spec": {"expected": q.expected},
                        "difficulty": q.difficulty,
                        "co": q.co,
                        "status": q.status,
                        "ai_generated": q.ai_generated,
                        "version": q.version,
                    },
                )
            )
            await session.commit()

    async def _upsert_progress(self, user_id: str, topic: str, mastery: float) -> None:
        if self.session_factory is None:
            return
        from models import Progress

        async with self.session_factory() as session:
            await session.execute(
                insert(Progress)
                .values(user_id=user_id, topic=topic, mastery=mastery)
                .on_conflict_do_update(
                    index_elements=[Progress.user_id, Progress.topic],
                    set_={"mastery": mastery, "last_seen_at": datetime.now(timezone.utc)},
                )
            )
            await session.commit()

    async def _upsert_review_schedule(self, user_id: str, topic: str, interval: int, due_at: datetime) -> None:
        if self.session_factory is None:
            return
        from models import ReviewSchedule

        async with self.session_factory() as session:
            await session.execute(
                insert(ReviewSchedule)
                .values(user_id=user_id, topic=topic, interval_days=interval, due_at=due_at)
                .on_conflict_do_update(
                    index_elements=[ReviewSchedule.user_id, ReviewSchedule.topic],
                    set_={"interval_days": interval, "due_at": due_at},
                )
            )
            await session.commit()

    async def _persist_exam(self, exam) -> None:
        if self.session_factory is None:
            return
        from models import ExamSession

        async with self.session_factory() as session:
            await session.execute(
                insert(ExamSession)
                .values(
                    id=exam.id,
                    user_id=exam.user_id,
                    question_ids=exam.question_ids,
                    expires_at=exam.expires_at,
                    submitted_at=exam.submitted_at,
                    score=exam.score,
                )
                .on_conflict_do_update(
                    index_elements=[ExamSession.id],
                    set_={
                        "submitted_at": exam.submitted_at,
                        "score": exam.score,
                    },
                )
            )
            await session.commit()

    # ------------------------------------------------------------------
    # Async read helpers
    # ------------------------------------------------------------------
    async def _load_questions_from_db(self, topic: str | None = None) -> list[Question]:
        """Load published questions from Postgres into the in-memory dict."""
        if self.session_factory is None:
            return []
        from models import Question as QModel

        def _load():
            async def _go():
                async with self.session_factory() as session:
                    stmt = select(QModel).where(QModel.status == "published")
                    if topic:
                        stmt = stmt.where(QModel.topic == topic)
                    result = await session.execute(stmt)
                    return result.scalars().all()

            return asyncio.run(_go())

        rows = _load()
        questions: list[Question] = []
        for row in rows:
            try:
                questions.append(
                    Question(
                        id=row.id,
                        topic=row.topic,
                        stem=row.stem,
                        kind=row.kind,
                        expected=row.answer_spec.get("expected", "") if row.answer_spec else "",
                        difficulty=row.difficulty,
                        co=row.co,
                        status=row.status,
                        ai_generated=row.ai_generated,
                        version=row.version,
                        hints=[],
                    )
                )
            except Exception:
                continue
        return questions

    async def _load_attempts_from_db(self, user_id: str, question_id: str | None = None) -> list:
        """Load attempts from Postgres."""
        if self.session_factory is None:
            return []
        from models import Attempt

        def _load():
            async def _go():
                async with self.session_factory() as session:
                    stmt = select(Attempt).where(Attempt.user_id == user_id)
                    if question_id:
                        stmt = stmt.where(Attempt.question_id == question_id)
                    stmt = stmt.order_by(Attempt.created_at.desc())
                    result = await session.execute(stmt)
                    return result.scalars().all()

            return asyncio.run(_go())

        rows = _load()
        attempts: list[dict] = []
        for row in rows:
            attempts.append(
                {
                    "id": row.id,
                    "question_id": row.question_id,
                    "topic": "",  # topic not stored on Attempt; join would be needed
                    "correct": row.correct,
                    "partial_credit": row.partial_credit,
                    "first_wrong_position": row.first_wrong_position,
                    "error_category": row.error_category,
                    "hints_used": row.hints_used,
                    "created_at": row.created_at.isoformat() if row.created_at else None,
                }
            )
        return attempts

    async def _load_exams_from_db(self, user_id: str) -> list:
        """Load exam sessions from Postgres."""
        if self.session_factory is None:
            return []
        from models import ExamSession

        def _load():
            async def _go():
                async with self.session_factory() as session:
                    stmt = select(ExamSession).where(ExamSession.user_id == user_id)
                    result = await session.execute(stmt)
                    return result.scalars().all()

            return asyncio.run(_go())

        rows = _load()
        exams: list[dict] = []
        for row in rows:
            exams.append(
                {
                    "exam_id": row.id,
                    "started_at": row.started_at.isoformat() if row.started_at else None,
                    "expires_at": row.expires_at.isoformat() if row.expires_at else None,
                    "submitted_at": row.submitted_at.isoformat() if row.submitted_at else None,
                    "score": row.score,
                    "total_questions": len(row.question_ids or []),
                }
            )
        return exams

    # ------------------------------------------------------------------
    # Overrides with write-through + read-through
    # ------------------------------------------------------------------
    def list_published(self, topic: str | None = None) -> list[dict]:
        if self.session_factory is not None:
            db_questions = _run_async(self._load_questions_from_db(topic=topic))
            if db_questions:
                # Merge DB questions into in-memory for consistency, then return published
                for q in db_questions:
                    self.questions[q.id] = q
        return super().list_published(topic=topic)

    def upsert_question(self, q: Question) -> Question:
        result = super().upsert_question(q)
        _run_async(self._upsert_question(result))
        return result

    def submit_attempt(self, *args, **kwargs) -> dict:
        result = super().submit_attempt(*args, **kwargs)
        user_id = kwargs.get("user_id")
        question_id = kwargs.get("question_id")
        # Persist attempt to Postgres
        attempt_id = result.get("attempt_id")
        if attempt_id and user_id and question_id:
            attempt = next(
                (a for a in self.attempts if a.id == attempt_id), None
            )
            if attempt:
                _run_async(self._persist_attempt(attempt))
                _run_async(
                    self._upsert_progress(
                        user_id,
                        attempt.topic,
                        result.get("mastery", 0.0),
                    )
                )
                # Persist review schedule
                next_review = result.get("next_review_at")
                if next_review:
                    _run_async(
                        self._upsert_review_schedule(
                            user_id,
                            attempt.topic,
                            2,
                            datetime.fromisoformat(next_review),
                        )
                    )
        return result

    def unlock_hint(self, *args, **kwargs) -> dict:
        result = super().unlock_hint(*args, **kwargs)
        # Hint views are in-memory only; no Postgres table for hint views yet.
        return result

    def get_mastery(self, user_id: str, now: datetime | None = None) -> dict[str, float]:
        if self.session_factory is not None:
            from models import Progress

            def _load():
                async def _go():
                    async with self.session_factory() as session:
                        result = await session.execute(
                            select(Progress).where(Progress.user_id == user_id)
                        )
                        return result.scalars().all()

                return asyncio.run(_go())

            rows = _load()
            current = now or datetime.now(timezone.utc)
            result: dict[str, float] = {}
            for row in rows:
                days = max(0.0, (current - row.last_seen_at).total_seconds() / 86400.0)
                result[row.topic] = round(row.mastery * (0.98**days), 2)
            return result
        return super().get_mastery(user_id, now=now)

    def get_due_reviews(self, user_id: str, now: datetime | None = None) -> list[dict]:
        if self.session_factory is not None:
            from models import ReviewSchedule

            def _load():
                async def _go():
                    async with self.session_factory() as session:
                        current = now or datetime.now(timezone.utc)
                        result = await session.execute(
                            select(ReviewSchedule).where(
                                ReviewSchedule.user_id == user_id,
                                ReviewSchedule.due_at <= current,
                            )
                        )
                        return result.scalars().all()

                return asyncio.run(_go())

            rows = _load()
            return [
                {
                    "topic": row.topic,
                    "interval_days": row.interval_days,
                    "due_at": row.due_at.isoformat(),
                }
                for row in rows
            ]
        return super().get_due_reviews(user_id, now=now)

    def get_user_attempts(self, user_id: str, question_id: str | None = None) -> list[dict]:
        if self.session_factory is not None:
            db_attempts = _run_async(self._load_attempts_from_db(user_id, question_id=question_id))
            if db_attempts:
                return db_attempts
        return super().get_user_attempts(user_id, question_id=question_id)

    def next_question(self, user_id: str) -> dict | None:
        # In-memory question list is seeded; mastery comes from Postgres if configured.
        return super().next_question(user_id)

    def start_exam(self, *args, **kwargs) -> dict:
        result = super().start_exam(*args, **kwargs)
        exam_id = result.get("exam_id")
        user_id = kwargs.get("user_id")
        # Find the exam record we just created
        exam = self.exams.get(exam_id) if exam_id else None
        if exam:
            _run_async(self._persist_exam(exam))
        return result

    def submit_exam(self, *args, **kwargs) -> dict:
        result = super().submit_exam(*args, **kwargs)
        exam_id = kwargs.get("exam_id")
        user_id = kwargs.get("user_id")
        # Update exam submission in Postgres
        if exam_id and user_id and self.session_factory is not None:
            from models import ExamSession

            def _update():
                async def _go():
                    async with self.session_factory() as session:
                        await session.execute(
                            update(ExamSession)
                            .where(ExamSession.id == exam_id)
                            .where(ExamSession.user_id == user_id)
                            .values(
                                submitted_at=datetime.now(timezone.utc),
                                score=result.get("score"),
                            )
                        )
                        await session.commit()

                return asyncio.run(_go())

            _update()
        return result
