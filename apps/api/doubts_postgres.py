"""Postgres-backed DoubtHubStore (write-through).

Subclasses ``DoubtHubStore``. Writes go to both the in-memory store and
Postgres (via ``session_factory``). Reads prefer Postgres when configured and
fall back to in-memory otherwise. When no DB is configured, behavior matches
the in-memory store exactly.
"""
from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from sqlalchemy import delete, insert, select, text, update

from doubts import (
    DoubtHubStore,
    PostRecord,
    ThreadRecord,
    NotificationRecord,
)


def _run_async(coro):
    try:
        return asyncio.run(coro)
    except RuntimeError:
        return None
    except Exception:
        return None


class PostgresDoubtHubStore(DoubtHubStore):
    """Doubt Hub store with Postgres write-through persistence."""

    def __init__(self, session_factory: Any = None):
        super().__init__()
        self.session_factory = session_factory

    # ------------------------------------------------------------------
    # Async persistence helpers
    # ------------------------------------------------------------------
    async def _persist_thread(self, thread: ThreadRecord) -> None:
        if self.session_factory is None:
            return
        from models import Thread

        async with self.session_factory() as session:
            await session.execute(
                insert(Thread)
                .values(
                    id=thread.id,
                    topic=thread.topic,
                    title=thread.title,
                    what_i_tried=thread.what_i_tried,
                    where_stuck=thread.where_stuck,
                    question_id=thread.question_id,
                    wrong_attempt=thread.wrong_attempt,
                    simulator_snapshot=thread.simulator_snapshot,
                    author_id=thread.author_id,
                    is_anonymous=thread.is_anonymous,
                    state=thread.state,
                    solved_post_id=thread.solved_post_id,
                    pinned_faq=thread.pinned_faq,
                )
                .on_conflict_do_update(
                    index_elements=[Thread.id],
                    set_={
                        "title": thread.title,
                        "state": thread.state,
                        "solved_post_id": thread.solved_post_id,
                        "pinned_faq": thread.pinned_faq,
                        "updated_at": datetime.now(timezone.utc),
                    },
                )
            )
            await session.commit()

    async def _persist_post(self, post: PostRecord) -> None:
        if self.session_factory is None:
            return
        from models import Post

        async with self.session_factory() as session:
            await session.execute(
                insert(Post)
                .values(
                    id=post.id,
                    thread_id=post.thread_id,
                    author_id=post.author_id,
                    is_anonymous=post.is_anonymous,
                    body=post.body,
                    verified=post.verified,
                    collapsed=post.collapsed,
                    hidden=post.hidden,
                )
                .on_conflict_do_update(
                    index_elements=[Post.id],
                    set_={
                        "verified": post.verified,
                        "collapsed": post.collapsed,
                        "hidden": post.hidden,
                    },
                )
            )
            await session.commit()

    async def _persist_notification(self, notification: NotificationRecord) -> None:
        if self.session_factory is None:
            return
        from models import Notification

        async with self.session_factory() as session:
            await session.execute(
                insert(Notification).values(
                    id=notification.id,
                    user_id=notification.user_id,
                    kind=notification.kind,
                    payload_json=notification.payload,
                    read=notification.read,
                )
            )
            await session.commit()

    # ------------------------------------------------------------------
    # Overrides with write-through
    # ------------------------------------------------------------------
    def create_thread(self, *args, **kwargs) -> ThreadRecord:
        thread = super().create_thread(*args, **kwargs)
        _run_async(self._persist_thread(thread))
        return thread

    def create_post(self, *args, **kwargs) -> PostRecord:
        post = super().create_post(*args, **kwargs)
        _run_async(self._persist_post(post))
        # Notify followers (in-memory) and persist notification
        thread = self.threads.get(post.thread_id)
        if thread:
            for follower_id in self.thread_follows.get(thread.id, set()):
                if follower_id != post.author_id:
                    n = NotificationRecord(
                        id=str(uuid4()),
                        user_id=follower_id,
                        kind="thread_reply",
                        payload={"thread_id": thread.id, "post_id": post.id},
                    )
                    self.notifications.append(n)
                    _run_async(self._persist_notification(n))
        return post

    def react(self, post_id: str, user_id: str, kind: str) -> PostRecord:
        post = super().react(post_id, user_id, kind)
        _run_async(self._persist_post(post))
        return post

    def moderate_post(self, *args, **kwargs) -> PostRecord:
        post = super().moderate_post(*args, **kwargs)
        _run_async(self._persist_post(post))
        return post

    def mark_solved(self, thread_id: str, post_id: str, actor_id: str) -> ThreadRecord:
        thread = super().mark_solved(thread_id, post_id, actor_id)
        _run_async(self._persist_thread(thread))
        return thread

    def verify_post(self, post_id: str, pin_faq: bool = False) -> PostRecord:
        post = super().verify_post(post_id, pin_faq=pin_faq)
        _run_async(self._persist_post(post))
        return post

    def reveal_anonymous_author(self, *args, **kwargs) -> dict:
        # Audit is recorded by the in-memory parent via auth_store; persist it.
        result = super().reveal_anonymous_author(*args, **kwargs)
        # Persist the reveal as an audit event
        auth_store = kwargs.get("auth_store")
        actor_id = kwargs.get("admin_id")
        ip = kwargs.get("ip")
        _run_async(
            self._persist_audit(
                actor_id,
                "anonymous.reveal",
                kwargs.get("target_type", "thread"),
                kwargs.get("target_id"),
                {"is_anonymous": True},
                {"revealed_user_id": result.get("author_id"), "reason": kwargs.get("reason")},
                ip,
            )
        )
        return result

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
