"""Postgres-backed DoubtHubStore (write-through + read-through).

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
    """Doubt Hub store with Postgres write-through + read-through persistence."""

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
    # Async read helpers
    # ------------------------------------------------------------------
    async def _load_threads_from_db(self, topic: str | None = None, states: list[str] | None = None) -> list[ThreadRecord]:
        """Load threads from Postgres into ThreadRecord objects."""
        if self.session_factory is None:
            return []
        from models import Thread

        def _load():
            async def _go():
                async with self.session_factory() as session:
                    stmt = select(Thread)
                    if topic:
                        stmt = stmt.where(Thread.topic == topic)
                    if states:
                        stmt = stmt.where(Thread.state.in_(states))
                    stmt = stmt.order_by(Thread.created_at.desc())
                    result = await session.execute(stmt)
                    return result.scalars().all()

            return asyncio.run(_go())

        rows = _load()
        threads: list[ThreadRecord] = []
        for row in rows:
            threads.append(
                ThreadRecord(
                    id=row.id,
                    topic=row.topic,
                    title=row.title,
                    what_i_tried=row.what_i_tried,
                    where_stuck=row.where_stuck,
                    author_id=row.author_id,
                    is_anonymous=row.is_anonymous,
                    question_id=row.question_id,
                    wrong_attempt=row.wrong_attempt,
                    simulator_snapshot=row.simulator_snapshot,
                    state=row.state,
                    solved_post_id=row.solved_post_id,
                    pinned_faq=row.pinned_faq,
                    created_at=row.created_at or datetime.now(timezone.utc),
                )
            )
        return threads

    async def _load_posts_from_db(self, thread_id: str | None = None) -> list[PostRecord]:
        """Load posts from Postgres into PostRecord objects."""
        if self.session_factory is None:
            return []
        from models import Post

        def _load():
            async def _go():
                async with self.session_factory() as session:
                    stmt = select(Post)
                    if thread_id:
                        stmt = stmt.where(Post.thread_id == thread_id)
                    stmt = stmt.order_by(Post.created_at.asc())
                    result = await session.execute(stmt)
                    return result.scalars().all()

            return asyncio.run(_go())

        rows = _load()
        posts: list[PostRecord] = []
        for row in rows:
            posts.append(
                PostRecord(
                    id=row.id,
                    thread_id=row.thread_id,
                    author_id=row.author_id,
                    is_anonymous=row.is_anonymous,
                    body=row.body,
                    verified=row.verified,
                    collapsed=row.collapsed,
                    hidden=row.hidden,
                    reactions={
                        "helpful": set(),
                        "clear": set(),
                        "needs_detail": set(),
                        "off_track": set(),
                    },
                    created_at=row.created_at or datetime.now(timezone.utc),
                )
            )
        return posts

    async def _load_notifications_from_db(self, user_id: str) -> list[NotificationRecord]:
        """Load notifications for a user from Postgres."""
        if self.session_factory is None:
            return []
        from models import Notification

        def _load():
            async def _go():
                async with self.session_factory() as session:
                    stmt = (
                        select(Notification)
                        .where(Notification.user_id == user_id)
                        .order_by(Notification.created_at.desc())
                    )
                    result = await session.execute(stmt)
                    return result.scalars().all()

            return asyncio.run(_go())

        rows = _load()
        notifications: list[NotificationRecord] = []
        for row in rows:
            notifications.append(
                NotificationRecord(
                    id=row.id,
                    user_id=row.user_id,
                    kind=row.kind,
                    payload=row.payload_json or {},
                    read=row.read,
                    created_at=row.created_at or datetime.now(timezone.utc),
                )
            )
        return notifications

    # ------------------------------------------------------------------
    # Overrides with write-through + read-through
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

    def find_similar(self, query: str, topic: str | None = None) -> list[dict]:
        if self.session_factory is not None:
            db_threads = _run_async(self._load_threads_from_db(topic=topic, states=["answered", "verified", "resolved"]))
            if db_threads:
                import re

                tokens = {t for t in re.findall(r"[a-z0-9]+", query.lower()) if len(t) > 2}
                if tokens:
                    matches = []
                    for thread in db_threads:
                        haystack = set(
                            re.findall(
                                r"[a-z0-9]+",
                                f"{thread.title} {thread.where_stuck}".lower(),
                            )
                        )
                        overlap = len(tokens & haystack)
                        if overlap > 0:
                            matches.append((overlap, thread))
                    matches.sort(key=lambda item: item[0], reverse=True)
                    return [
                        {"id": t.id, "title": t.title, "topic": t.topic, "state": t.state}
                        for _, t in matches[:5]
                    ]
        return super().find_similar(query, topic=topic)

    def verified_faq_passages(self, topic: str | None = None) -> list[dict]:
        if self.session_factory is not None:
            db_threads = _run_async(
                self._load_threads_from_db(topic=topic, states=["verified"])
            )
            if db_threads:
                passages = []
                for thread in db_threads:
                    if not thread.pinned_faq:
                        continue
                    db_posts = _run_async(self._load_posts_from_db(thread_id=thread.id))
                    verified_posts = [
                        p for p in db_posts if p.verified and not p.hidden
                    ]
                    if verified_posts:
                        passages.append(
                            {
                                "source": f"faq:{thread.id}",
                                "topic": thread.topic,
                                "text": f"{thread.title} — {verified_posts[0].body}",
                            }
                        )
                if passages:
                    return passages
        return super().verified_faq_passages(topic=topic)

    def moderation_queue(self) -> list[dict]:
        if self.session_factory is not None:
            db_posts = _run_async(self._load_posts_from_db())
            if db_posts is not None:
                items = []
                for p in db_posts:
                    off_track_count = len(p.reactions.get("off_track", set()))
                    if off_track_count >= 3 or p.hidden:
                        items.append(
                            {
                                "post_id": p.id,
                                "thread_id": p.thread_id,
                                "body": p.body,
                                "off_track_count": off_track_count,
                                "collapsed": p.collapsed,
                                "hidden": p.hidden,
                            }
                        )
                if items:
                    return items
        return super().moderation_queue()

    def serialize_thread(self, thread: ThreadRecord, auth_store: Any) -> dict:
        """Never leak anonymous author identity in public/faculty/TA responses."""
        # Load posts from Postgres when configured
        if self.session_factory is not None:
            db_posts = _run_async(self._load_posts_from_db(thread_id=thread.id))
            if db_posts is not None:
                post_list = [
                    self._serialize_post_from_db(p, auth_store)
                    for p in db_posts
                ]
            else:
                post_list = []
        else:
            post_list = [
                self.serialize_post(p, auth_store)
                for p in self.posts.values()
                if p.thread_id == thread.id
            ]

        author_display = (
            "Anonymous junior"
            if thread.is_anonymous
            else auth_store.users_by_id.get(thread.author_id).name
            if thread.author_id in auth_store.users_by_id
            else "Student"
        )
        return {
            "id": thread.id,
            "topic": thread.topic,
            "title": thread.title,
            "what_i_tried": thread.what_i_tried,
            "where_stuck": thread.where_stuck,
            "question_id": thread.question_id,
            "wrong_attempt": thread.wrong_attempt,
            "simulator_snapshot": thread.simulator_snapshot,
            "author": author_display,
            "is_anonymous": thread.is_anonymous,
            "state": thread.state,
            "solved_post_id": thread.solved_post_id,
            "pinned_faq": thread.pinned_faq,
            "posts": post_list,
        }

    def _serialize_post_from_db(self, post: PostRecord, auth_store: Any) -> dict:
        author_display = (
            "Anonymous junior"
            if post.is_anonymous
            else auth_store.users_by_id.get(post.author_id).name
            if post.author_id in auth_store.users_by_id
            else "Student"
        )
        return {
            "id": post.id,
            "thread_id": post.thread_id,
            "author": author_display,
            "is_anonymous": post.is_anonymous,
            "body": "[Hidden by moderator]" if post.hidden else post.body,
            "verified": post.verified,
            "collapsed": post.collapsed,
            "hidden": post.hidden,
            "reactions": {k: len(v) for k, v in post.reactions.items()},
        }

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
