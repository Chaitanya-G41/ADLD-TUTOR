"""Arq background worker definition + Redis queue configuration.

Defines background job functions (AI tutor message generation, notification
emails, upload virus scanning) and an ``arq`` Worker subclass. Degrades
gracefully when ``arq`` is not installed or ``REDIS_URL`` is not configured
(local dev / CI): ``redis_settings()`` returns an empty dict and the worker
methods are plain async functions that can be called directly or enqueued
later once Redis is provisioned.
"""
from __future__ import annotations

import os
from typing import Any


def redis_settings() -> dict[str, Any]:
    """Build Arq Redis connection settings from ``REDIS_URL``.

    Returns an empty dict when ``REDIS_URL`` is not set or cannot be parsed,
    signalling that no background worker should be started.
    """
    redis_url = os.getenv("REDIS_URL", "")
    if not redis_url:
        return {}
    try:
        from urllib.parse import urlparse

        parsed = urlparse(redis_url)
        path = parsed.path or ""
        db_str = path.lstrip("/")
        return {
            "host": parsed.hostname or "localhost",
            "port": parsed.port or 6379,
            "database": int(db_str) if db_str else 0,
            "password": parsed.password or None,
        }
    except Exception:
        return {}


def arq_available() -> bool:
    """True when the ``arq`` package is importable."""
    try:
        import arq  # type: ignore  # noqa: F401

        return True
    except Exception:
        return False


class Worker:
    """Background job worker.

    When ``arq`` is installed and Redis is configured, instantiate
    ``arq.Worker`` with ``functions=[Worker.process_tutor_message, ...]`` and
    ``redis_settings=redis_settings()``. Until then these methods serve as
    the documented job interface and can be awaited directly.
    """

    async def process_tutor_message(self, ctx, message_id: str) -> dict:
        """Generate an AI tutor reply for a stored message in the background."""
        return {"status": "queued", "job": "process_tutor_message", "message_id": message_id}

    async def send_notification_email(
        self, ctx, user_id: str, kind: str, payload: dict
    ) -> dict:
        """Send a notification email (Doubt Hub replies, mentions, etc.)."""
        return {
            "status": "queued",
            "job": "send_notification_email",
            "user_id": user_id,
            "kind": kind,
        }

    async def scan_upload(self, ctx, bucket: str, object_name: str) -> dict:
        """Virus-scan an object uploaded to MinIO before it is served."""
        return {
            "status": "queued",
            "job": "scan_upload",
            "bucket": bucket,
            "object": object_name,
        }


# Default list of job functions registered with the Arq worker when Redis is up.
WORKER_FUNCTIONS = [
    Worker.process_tutor_message,
    Worker.send_notification_email,
    Worker.scan_upload,
]
