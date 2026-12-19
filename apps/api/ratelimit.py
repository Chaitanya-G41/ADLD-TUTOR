"""Redis-backed fixed-window rate limiter with an in-memory fallback.

Used to protect auth/login and mutating endpoints from brute-force and
abuse. Falls back to an in-memory counter when Redis is unavailable so the
app remains usable in local development and tests.
"""

from __future__ import annotations

import time
from typing import Optional

from redis_cache import redis_client


class RateLimiter:
    """Fixed-window rate limiter keyed by an arbitrary string (e.g. IP+route)."""

    def __init__(self, limit: int, window_seconds: int):
        self.limit = limit
        self.window_seconds = window_seconds
        # In-memory fallback: {key: [timestamp, ...]}
        self._memory: dict[str, list[float]] = {}

    def _window_key(self, key: str) -> str:
        now = int(time.time())
        window = now // self.window_seconds
        return f"rl:{window}:{key}"

    async def is_allowed(self, key: str) -> tuple[bool, int]:
        """Return (allowed, remaining) for the given key."""
        client = redis_client()
        if client is not None:
            try:
                k = self._window_key(key)
                current = await client.incr(k)
                if current == 1:
                    await client.expire(k, self.window_seconds)
                remaining = max(0, self.limit - current)
                return current <= self.limit, remaining
            except Exception:
                # Fall through to in-memory on any Redis error.
                pass

        # In-memory fallback.
        now = time.time()
        window_start = int(now // self.window_seconds) * self.window_seconds
        stamps = self._memory.get(key, [])
        stamps = [t for t in stamps if t >= window_start]
        stamps.append(now)
        self._memory[key] = stamps
        remaining = max(0, self.limit - len(stamps))
        return len(stamps) <= self.limit, remaining

    def is_allowed_sync(self, key: str, client=None) -> tuple[bool, int]:
        """Use a single Redis transaction across workers when configured."""
        if client is not None:
            bucket = self._window_key(key)
            with client.pipeline(transaction=True) as pipe:
                current, _ = pipe.incr(bucket).expire(bucket, self.window_seconds).execute()
            return current <= self.limit, max(0, self.limit - current)
        now = time.time()
        window_start = int(now // self.window_seconds) * self.window_seconds
        stamps = self._memory.get(key, [])
        stamps = [t for t in stamps if t >= window_start]
        stamps.append(now)
        self._memory[key] = stamps
        remaining = max(0, self.limit - len(stamps))
        return len(stamps) <= self.limit, remaining
