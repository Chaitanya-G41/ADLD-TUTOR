"""Run only against a disposable empty PostgreSQL database and Redis instance."""
import asyncio
import os
from pathlib import Path
from uuid import uuid4

import asyncpg
from redis import Redis
from ratelimit import RateLimiter


async def check_database():
    url = os.environ["TEST_DATABASE_URL"]
    db = await asyncpg.connect(url)
    try:
        for migration in sorted(Path(__file__).with_name("migrations").glob("*.sql")):
            await db.execute(migration.read_text(encoding="utf-8"))
        await db.execute("INSERT INTO sections(code,branch) VALUES ('probe','fixture')")
    finally:
        await db.close()
    db = await asyncpg.connect(url)
    try:
        if await db.fetchval("SELECT branch FROM sections WHERE code='probe'") != "fixture":
            raise AssertionError("Section missing on reconnect")
    finally:
        await db.close()


def check_limits():
    url = os.environ["TEST_REDIS_URL"]
    key = str(uuid4())
    with Redis.from_url(url) as a, Redis.from_url(url) as b:
        first, second = RateLimiter(1, 60), RateLimiter(1, 60)
        if first.is_allowed_sync(key, a) != (True, 0):
            raise AssertionError("First request denied")
        if second.is_allowed_sync(key, b) != (False, 0):
            raise AssertionError("Second worker missed the limit")
        if second.is_allowed_sync("other:" + key, b) != (True, 0):
            raise AssertionError("Independent limit collided")


if __name__ == "__main__":
    asyncio.run(check_database())
    check_limits()
    print("SQL migration/reconnect and Redis cross-client limits passed")
