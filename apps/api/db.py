"""Async SQLAlchemy database setup for Postgres persistence.

Wires the existing SQLAlchemy 2.0 ORM models (apps/api/models.py) into the
FastAPI application. Intended to sit alongside the in-memory store during the
migration to real Postgres/Redis persistence so existing unit tests keep
passing while production deploys use a real database.

Environment variables (see config.py / .env):
  DATABASE_URL  e.g. postgresql+asyncpg://adld:adld@localhost:5432/adld
  DATABASE_ECHO  "1" to log SQL (default off)
"""

from __future__ import annotations

from typing import AsyncGenerator, Optional

from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import NullPool

# Import the declarative base + all models so they are registered on
# Base.metadata before Alembic autogenerate or create_all runs.
from models import Base  # noqa: F401  (models imports DeclarativeBase + tables)

_engine = None
_session_factory: Optional[async_sessionmaker[AsyncSession]] = None


def create_engine(database_url: str, echo: bool = False):
    """Create (or return the cached) async engine."""
    global _engine, _session_factory
    if _engine is None:
        _engine = create_async_engine(
            database_url,
            echo=echo,
            pool_pre_ping=True,
            # Sync route adapters use independent event loops. Never share asyncpg connections across loops.
            poolclass=NullPool,
        )
        _session_factory = async_sessionmaker(
            _engine, expire_on_commit=False, class_=AsyncSession
        )
    return _engine


def session_factory() -> async_sessionmaker[AsyncSession]:
    """Return the async session factory (engine must be created first)."""
    if _session_factory is None:
        raise RuntimeError("Database engine not initialized. Call create_engine first.")
    return _session_factory


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """FastAPI dependency that yields an AsyncSession and closes it after use."""
    factory = session_factory()
    async with factory() as session:
        try:
            yield session
        finally:
            await session.close()


async def init_db() -> None:
    """Create all tables from the ORM metadata.

    Safe to call on startup for local/dev first-time provisioning. In
    production, prefer Alembic migrations (alembic upgrade head) rather than
    create_all so schema changes are versioned.
    """
    engine = create_engine(_database_url())
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


def _database_url() -> str:
    import os

    url = os.getenv("DATABASE_URL", "")
    if not url:
        raise RuntimeError("DATABASE_URL is not configured")
    # Normalise a plain postgres URL to the asyncpg driver.
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif url.startswith("postgresql://") and "+asyncpg" not in url:
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    return url
