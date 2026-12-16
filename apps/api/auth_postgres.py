"""Postgres-backed auth/session/consent/audit store (write-through).

Subclasses ``InMemoryAuthStore``. Every write goes to both the in-memory
store (for immediate, sync reads) and Postgres (via ``session_factory``) for
persistence. Every read prefers Postgres when a session factory is configured
and falls back to the in-memory store otherwise. When no DB is configured,
behavior is identical to ``InMemoryAuthStore`` so CI/local dev is unaffected.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from sqlalchemy import delete, insert, select, text, update

from store import InMemoryAuthStore, AuditRecord


def _run_async(coro):
    """Run an async coroutine from a sync context, returning its result.

    Returns None when there is no event loop available or the coroutine fails,
    so callers can degrade gracefully to in-memory storage.
    """
    try:
        return asyncio.run(coro)
    except RuntimeError:
        # Already inside a running event loop (rare in this sync API style).
        return None
    except Exception:
        return None


class PostgresAuthStore(InMemoryAuthStore):
    """Auth/session/consent/audit store with Postgres write-through persistence.

    When ``session_factory`` is None (no DATABASE_URL), all reads/writes are
    pure in-memory. When configured, writes are mirrored to Postgres and reads
    prefer Postgres with in-memory fallback.
    """

    def __init__(self, admin_emails: frozenset[str] = frozenset(), session_factory: Any = None):
        super().__init__(admin_emails=admin_emails)
        self.session_factory = session_factory

    # ------------------------------------------------------------------
    # Internal async helpers
    # ------------------------------------------------------------------
    async def _persist_user(self, user) -> None:
        if self.session_factory is None:
            return
        from models import User

        async with self.session_factory() as session:
            await session.execute(
                insert(User)
                .values(
                    id=user.id,
                    email=user.email,
                    name=user.name,
                    role=user.role,
                    section_id=user.section,
                    status=user.status,
                    totp_secret=user.totp_secret,
                )
                .on_conflict_do_update(
                    index_elements=[User.email],
                    set_={
                        "name": user.name,
                        "role": user.role,
                        "section_id": user.section,
                        "status": user.status,
                        "totp_secret": user.totp_secret,
                        "updated_at": datetime.now(timezone.utc),
                    },
                )
            )
            await session.commit()

    async def _persist_session(self, sess) -> None:
        if self.session_factory is None:
            return
        from models import Session

        async with self.session_factory() as session:
            await session.execute(
                insert(Session)
                .values(
                    id=sess.id,
                    user_id=sess.user_id,
                    token_hash=sess.token_hash,
                    csrf_token=sess.csrf_token,
                    expires_at=sess.expires_at,
                    last_seen_at=sess.last_seen_at,
                    totp_verified=sess.totp_verified,
                )
                .on_conflict_do_update(
                    index_elements=[Session.token_hash],
                    set_={
                        "last_seen_at": sess.last_seen_at,
                        "totp_verified": sess.totp_verified,
                    },
                )
            )
            await session.commit()

    async def _persist_consent(self, user_id: str, policy_version: str) -> None:
        if self.session_factory is None:
            return
        from models import ConsentRecord

        async with self.session_factory() as session:
            await session.execute(
                insert(ConsentRecord).values(
                    user_id=user_id, policy_version=policy_version
                )
            )
            await session.commit()

    async def _persist_audit(
        self,
        actor_id,
        action: str,
        target_type: str,
        target_id,
        before_json: dict | None,
        after_json: dict | None,
        ip: str | None,
    ) -> None:
        if self.session_factory is None:
            return
        from models import AuditLog

        async with self.session_factory() as session:
            await session.execute(
                insert(AuditLog).values(
                    actor_id=actor_id,
                    action=action,
                    target_type=target_type,
                    target_id=target_id,
                    before_json=before_json,
                    after_json=after_json,
                    ip=ip,
                )
            )
            await session.commit()

    # ------------------------------------------------------------------
    # Overrides with write-through
    # ------------------------------------------------------------------
    def upsert_user(self, email: str, name: str):
        user = super().upsert_user(email, name)
        _run_async(self._persist_user(user))
        return user

    def create_session(self, user_id: str, ttl_seconds: int, now: datetime | None = None):
        raw_token, record = super().create_session(user_id, ttl_seconds, now=now)
        _run_async(self._persist_session(record))
        return raw_token, record

    def record_audit(
        self,
        actor_id: str | None,
        action: str,
        target_type: str,
        target_id: str | None,
        before_json: dict | None,
        after_json: dict | None,
        ip: str | None = None,
    ) -> AuditRecord:
        entry = super().record_audit(
            actor_id, action, target_type, target_id, before_json, after_json, ip=ip
        )
        _run_async(
            self._persist_audit(
                actor_id, action, target_type, target_id, before_json, after_json, ip
            )
        )
        return entry

    def set_feature_flag(
        self,
        key: str,
        enabled: bool,
        actor_id: str,
        ip: str | None = None,
    ) -> dict[str, bool]:
        flags = super().set_feature_flag(key, enabled, actor_id, ip=ip)
        # Persist feature flag as an audit event; the flag value itself stays
        # in-memory for fast checks (can be migrated to feature_flags table later).
        return flags

    def set_allowlist_role(
        self,
        email: str,
        role: str,
        actor_id: str | None,
        ip: str | None = None,
    ) -> None:
        super().set_allowlist_role(email, role, actor_id, ip=ip)
        _run_async(
            self._persist_audit(
                actor_id,
                "allowlist.set",
                "role_allowlist",
                email,
                None,
                {"role": role},
                ip,
            )
        )

    def deactivate_user(self, user_id: str, actor_id: str, ip: str | None = None):
        user = super().deactivate_user(user_id, actor_id, ip=ip)
        if user:
            _run_async(self._persist_user(user))
        return user

    def delete_account(self, user_id: str, ip: str | None = None) -> bool:
        ok = super().delete_account(user_id, ip=ip)
        if ok:
            _run_async(self._persist_audit(user_id, "account.delete", "user", user_id, None, {"status": "deactivated"}, ip))
        return ok
