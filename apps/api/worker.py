"""Arq worker entrypoint.

Run with::

    python -m apps.api.arq_worker

or via the Arq CLI::

    arq arq_worker.WorkerSettings

Requires ``REDIS_URL`` and the ``arq`` package. Degrades gracefully when
either is absent.
"""
from __future__ import annotations

import asyncio
import sys

from arq_worker import Worker, WorkerSettings, arq_available, redis_settings


async def _main() -> None:
    settings = redis_settings()
    if not settings:
        print("REDIS_URL not configured; not starting Arq worker.", file=sys.stderr)
        sys.exit(0)
    if not arq_available():
        print("arq package not installed; not starting Arq worker.", file=sys.stderr)
        sys.exit(0)

    from arq import create_pool
    from arq.connections import RedisSettings as _RedisSettings
    from arq.worker import Worker as ArqWorker

    pool = await create_pool(_RedisSettings(**settings))
    worker = ArqWorker(
        functions=[
            Worker.process_tutor_message,
            Worker.send_notification_email,
            Worker.scan_upload,
        ],
        redis_settings=_RedisSettings(**settings),
        pool=pool,
    )
    await worker.run()
    await pool.close()


if __name__ == "__main__":
    asyncio.run(_main())
