"""Postgres-backed TutorStore (write-through).

Subclasses ``TutorStore``. Writes (messages, chunks) go to both in-memory
and Postgres (via ``session_factory``). Reads prefer Postgres when configured
and fall back to in-memory otherwise. pgvector similarity search over
``knowledge_chunks`` is used when a DB session factory is available.
"""
from __future__ import annotations

import asyncio
from typing import Any, Optional

from sqlalchemy import insert, select, text, update

from tutor import TutorStore, KnowledgeChunk, TutorMessageRecord


def _run_async(coro):
    try:
        return asyncio.run(coro)
    except RuntimeError:
        return None
    except Exception:
        return None


class PostgresTutorStore(TutorStore):
    """AI Tutor store with Postgres write-through + pgvector retrieval."""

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

    # ------------------------------------------------------------------
    # Chunk persistence (+ pgvector upsert)
    # ------------------------------------------------------------------
    def add_chunk(self, topic: str, source: str, text: str) -> KnowledgeChunk:
        chunk = super().add_chunk(topic, source, text)
        _run_async(self._persist_chunk(chunk.id, topic, source, text))
        return chunk

    async def _persist_chunk(self, chunk_id: str, topic: str, source: str, text: str) -> None:
        if self.session_factory is None:
            return
        from rag import embed
        from vector_store import upsert_chunk

        embedding = embed(text)
        async with self.session_factory() as session:
            ok = await upsert_chunk(
                session, chunk_id, topic, source, text, embedding
            )
            if not ok:
                await session.rollback()

    # ------------------------------------------------------------------
    # Message persistence
    # ------------------------------------------------------------------
    async def _persist_message(self, msg: TutorMessageRecord) -> None:
        if self.session_factory is None:
            return
        from models import TutorMessage

        async with self.session_factory() as session:
            await session.execute(
                insert(TutorMessage).values(
                    id=msg.id,
                    user_id=msg.user_id,
                    topic=msg.topic,
                    question_id=msg.question_id,
                    prompt=msg.prompt,
                    reply=msg.reply,
                    mode=msg.mode,
                    confidence=msg.confidence,
                    sources_json=msg.sources,
                    ai_generated=msg.ai_generated,
                    escalate_to_doubt_hub=msg.escalate_to_doubt_hub,
                    feedback=msg.feedback,
                    feedback_reason=msg.feedback_reason,
                )
            )
            await session.commit()

    async def _update_feedback(self, message_id: str, rating: str, reason: str | None) -> None:
        if self.session_factory is None:
            return
        from models import TutorMessage

        async with self.session_factory() as session:
            await session.execute(
                update(TutorMessage)
                .where(TutorMessage.id == message_id)
                .values(feedback=rating, feedback_reason=reason)
            )
            await session.commit()

    def ask(self, *args, **kwargs) -> dict:
        result = super().ask(*args, **kwargs)
        # Persist the message record to Postgres
        record = self.messages.get(result["message_id"])
        if record:
            _run_async(self._persist_message(record))
        return result

    def record_feedback(self, message_id: str, user_id: str, rating: str, reason: str | None = None):
        msg = super().record_feedback(message_id, user_id, rating, reason)
        _run_async(self._update_feedback(message_id, rating, reason))
        return msg

    # ------------------------------------------------------------------
    # pgvector retrieval
    # ------------------------------------------------------------------
    def _retrieve_pgvector_sync(
        self,
        query: str,
        topic: str | None,
        doubt_store,
        top_k: int,
    ):
        """pgvector similarity search over knowledge_chunks (DB), run sync."""
        if self.session_factory is None:
            return None
        try:
            from rag import search_knowledge_chunks
        except ImportError:
            return None

        try:
            rows = asyncio.run(search_knowledge_chunks(self.session_factory, query, top_k=top_k))
        except RuntimeError:
            return None
        except Exception:
            return None
        if not rows:
            return None
        passages = [
            {
                "source": r["source"],
                "topic": r["topic"],
                "text": r["text"],
                "similarity": r["similarity"],
            }
            for r in rows
        ]
        best_confidence = round(max(r["similarity"] for r in rows), 2)
        return passages, best_confidence

    def retrieve(self, query: str, topic: str, doubt_store, top_k: int = 3):
        # pgvector-backed retrieval when a DB session factory is configured.
        pg_result = self._retrieve_pgvector_sync(query, topic, doubt_store, top_k)
        if pg_result is not None:
            return pg_result
        return super().retrieve(query, topic, doubt_store, top_k=top_k)
