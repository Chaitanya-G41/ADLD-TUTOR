"""pgvector similarity search for knowledge chunk retrieval.

Provides a ``similarity_search`` helper over a ``knowledge_chunks`` table with
a pgvector ``embedding`` column. Degrades gracefully when pgvector is not
installed, no async session is available, or the table does not exist (local
dev / CI). Callers should treat an empty list as "no similar chunks".
"""
from __future__ import annotations

from typing import Any, Optional


def pgvector_available() -> bool:
    """True when the ``pgvector`` Python package is importable."""
    try:
        import pgvector  # type: ignore  # noqa: F401

        return True
    except Exception:
        return False


async def ensure_extension(session) -> bool:
    """Run ``CREATE EXTENSION IF NOT EXISTS vector`` on the given async session.

    Returns False when pgvector is unavailable or the statement fails.
    """
    if not pgvector_available() or session is None:
        return False
    from sqlalchemy import text

    try:
        await session.execute(text("CREATE EXTENSION IF NOT EXISTS vector"))
        await session.commit()
        return True
    except Exception:
        try:
            await session.rollback()
        except Exception:
            pass
        return False


def _similarity_sql(embedding_column: str = "embedding") -> str:
    """SQL fragment ordering rows by cosine distance (pgvector <=> operator)."""
    return f"1 - ({embedding_column} <=> :q) AS similarity, {embedding_column} <=> :q AS distance"


async def similarity_search(
    session,
    query_embedding,
    top_k: int = 5,
    threshold: Optional[float] = None,
) -> list[Any]:
    """Return knowledge chunks ordered by cosine similarity to ``query_embedding``.

    Expects a ``knowledge_chunks(id, topic, source, text, embedding vector)``
    table. Returns ``[]`` when pgvector/the session is unavailable or the query
    fails (e.g. table missing).
    """
    if not pgvector_available() or session is None:
        return []
    from sqlalchemy import text

    try:
        sql = (
            "SELECT id, topic, source, body, "
            "1 - (embedding <=> :q) AS similarity "
            "FROM knowledge_chunks "
            "WHERE embedding IS NOT NULL "
            "ORDER BY embedding <=> :q "
            "LIMIT :k"
        )
        params: dict[str, Any] = {"q": query_embedding, "k": int(top_k)}
        result = await session.execute(text(sql), params)
        return result.mappings().all()
    except Exception:
        try:
            await session.rollback()
        except Exception:
            pass
        return []


async def upsert_chunk(
    session,
    chunk_id: str,
    topic: str,
    source: str,
    body: str,
    embedding,
) -> bool:
    """Insert or update a knowledge chunk (with its embedding) by id.

    Returns False when pgvector/the session is unavailable or the write fails.
    """
    if not pgvector_available() or session is None:
        return False
    from sqlalchemy import text

    try:
        sql = text(
            "INSERT INTO knowledge_chunks (id, topic, source, body, embedding) "
            "VALUES (:id, :topic, :source, :body, :embedding) "
            "ON CONFLICT (id) DO UPDATE SET "
            "topic = EXCLUDED.topic, source = EXCLUDED.source, "
            "body = EXCLUDED.body, embedding = EXCLUDED.embedding"
        )
        await session.execute(
            sql,
            {
                "id": chunk_id,
                "topic": topic,
                "source": source,
                "body": body,
                "embedding": embedding,
            },
        )
        await session.commit()
        return True
    except Exception:
        try:
            await session.rollback()
        except Exception:
            pass
        return False
