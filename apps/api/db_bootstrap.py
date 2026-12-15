"""Optional Postgres persistence bootstrap.

This module is imported lazily so the API can still start in in-memory mode
when SQLAlchemy/asyncpg are not installed (e.g. CI running without DB deps).
"""

from __future__ import annotations

def __getattr__(name):
    if name in ("create_engine", "session_factory", "init_db", "get_session", "Base"):
        from db import Base, create_engine, get_session, init_db, session_factory
        return {
            "create_engine": create_engine,
            "session_factory": session_factory,
            "init_db": init_db,
            "get_session": get_session,
            "Base": Base,
        }[name]
    raise AttributeError(name)
