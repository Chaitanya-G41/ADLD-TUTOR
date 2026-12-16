"""Retrieval-augmented generation helpers: local embeddings + chunk ranking.

Provides a dependency-free hashing embedding and cosine ranking so knowledge
chunks can be retrieved by semantic-ish similarity without an external model
or API. The pgvector-backed ``knowledge_chunks`` search (apps/api/vector_store.py)
is used when Postgres + pgvector are provisioned; otherwise the in-process
``rank_passages`` helper can rank the tutor's in-memory chunks.
"""
from __future__ import annotations

import hashlib
import math
from dataclasses import dataclass
from typing import Iterable, Optional

DEFAULT_DIM = 384  # matches the vector(384) column in knowledge_chunks


def embed(text: str, dim: int = DEFAULT_DIM) -> list[float]:
    """Deterministic, dependency-free hashing embedding (L2-normalised)."""
    vec = [0.0] * dim
    for token in text.lower().split():
        h = int(hashlib.sha256(token.encode("utf-8")).hexdigest(), 16)
        idx = h % dim
        sign = 1.0 if (h >> 8) % 2 == 0 else -1.0
        vec[idx] += sign
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


def cosine(a: list[float], b: list[float]) -> float:
    """Cosine similarity of two equal-length vectors (0.0 when incompatible)."""
    if not a or not b or len(a) != len(b):
        return 0.0
    return sum(x * y for x, y in zip(a, b))


@dataclass
class RankedChunk:
    source: str
    topic: str
    text: str
    score: float


def rank_passages(
    query: str,
    passages: Iterable[dict],
    top_k: int = 3,
    topic: Optional[str] = None,
) -> list[RankedChunk]:
    """Rank candidate passages by embedding cosine similarity (topic boosted).

    Accepts dicts with ``text`` (or ``body``), ``topic`` and ``source`` keys,
    matching both the tutor's in-memory chunks and pgvector query results.
    """
    q = embed(query)
    scored: list[RankedChunk] = []
    for p in passages:
        text = p.get("text") or p.get("body") or ""
        score = cosine(q, embed(text))
        if topic and p.get("topic") == topic:
            score *= 1.1
        if score > 0:
            scored.append(
                RankedChunk(
                    source=p.get("source", ""),
                    topic=p.get("topic", ""),
                    text=text,
                    score=round(score, 4),
                )
            )
    scored.sort(key=lambda c: c.score, reverse=True)
    return scored[:top_k]


async def search_knowledge_chunks(
    session_factory,
    query: str,
    top_k: int = 5,
) -> list[dict]:
    """Search ``knowledge_chunks`` via pgvector when a DB is configured.

    Falls back to ``[]`` when no session factory, pgvector, or table is
    available so callers can use the in-memory ranking instead.
    """
    if session_factory is None:
        return []
    try:
        from vector_store import pgvector_available, similarity_search
    except ImportError:
        return []
    if not pgvector_available():
        return []
    try:
        async with session_factory() as session:
            rows = await similarity_search(session, embed(query), top_k=top_k)
            return [
                {
                    "id": str(r["id"]),
                    "topic": r["topic"],
                    "source": r["source"],
                    "text": r["body"],
                    "similarity": float(r["similarity"]),
                }
                for r in rows
            ]
    except Exception:
        return []
