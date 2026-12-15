"""Optional Redis client for caching, sessions, and rate limiting.

Gracefully degrades to a no-op client when REDIS_URL is not configured or
Redis is unreachable, so the app keeps working in local dev / tests without
a running Redis instance.
"""

from __future__ import annotations

from typing import Optional

try:  # redis is optional in environments without a running Redis
    from redis.asyncio import Redis as _Redis
    from redis.asyncio.connection import ConnectionPool as _ConnectionPool
except Exception:  # pragma: no cover - redis not installed
    _Redis = None  # type: ignore[assignment]
    _ConnectionPool = None  # type: ignore[assignment]

_client: Optional[_Redis] = None


def redis_client():
    """Return a lazily-created async Redis client, or None if unavailable."""
    global _client
    if _client is not None:
        return _client
    import os

    url = os.getenv("REDIS_URL", "")
    if not url or _Redis is None:
        _client = None  # type: ignore[assignment]
        return None
    try:
        _client = _Redis.from_url(url, decode_responses=True)
    except Exception:
        _client = None
    return _client


async def redis_ping() -> bool:
    client = redis_client()
    if client is None:
        return False
    try:
        return await client.ping()
    except Exception:
        return False
