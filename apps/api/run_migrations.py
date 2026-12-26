"""Idempotent SQL migration runner for PaaS deployments without psql."""
import asyncio
import os
from pathlib import Path

import asyncpg

from db import normalize_asyncpg_url


async def main() -> None:
    raw_url = os.getenv("DATABASE_URL", "").strip()
    if not raw_url:
        raise SystemExit("DATABASE_URL is required to run migrations")

    dsn = normalize_asyncpg_url(raw_url).replace("postgresql+asyncpg://", "postgresql://", 1)
    migrations_dir = Path(__file__).resolve().with_name("migrations")
    files = sorted(migrations_dir.glob("*.sql"))

    conn = await asyncpg.connect(dsn)
    try:
        await conn.execute("SELECT pg_advisory_lock(193234)")
        try:
            await conn.execute(
                "CREATE TABLE IF NOT EXISTS adld_migrations ("
                "name text PRIMARY KEY, "
                "applied_at timestamptz NOT NULL DEFAULT now()"
                ")"
            )
            for path in files:
                already = await conn.fetchval(
                    "SELECT EXISTS (SELECT 1 FROM adld_migrations WHERE name = $1)",
                    path.name,
                )
                if already:
                    continue
                sql = path.read_text(encoding="utf-8")
                async with conn.transaction():
                    await conn.execute(sql)
                    await conn.execute(
                        "INSERT INTO adld_migrations(name) VALUES ($1)",
                        path.name,
                    )
                print(f"Applied migration: {path.name}")
        finally:
            await conn.execute("SELECT pg_advisory_unlock(193234)")
    finally:
        await conn.close()


if __name__ == "__main__":
    asyncio.run(main())
