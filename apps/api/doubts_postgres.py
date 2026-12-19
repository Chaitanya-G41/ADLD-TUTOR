"""Transactional thread operations. Domain rules run against a request-local snapshot."""
import asyncio
from dataclasses import asdict
import json
from uuid import UUID
from sqlalchemy import text

from doubts import DoubtHubStore, ThreadRecord, PostRecord, NotificationRecord
from store import UserRecord


def _row(row):
    return {k: str(v) if isinstance(v, UUID) else v for k, v in row.items()}


class PostgresDoubtHubStore:
    def __init__(self, session_factory):
        self.factory = session_factory

    def transaction(self, operation):
        async def run():
            async with self.factory.begin() as session:
                return await session.run_sync(operation)
        return asyncio.run(run())

    def _load(self, db, thread_id=None, auth=None):
        hub = DoubtHubStore()
        args = {"tid": thread_id}
        clause = " WHERE id=:tid" if thread_id else ""
        for r in db.execute(text("SELECT * FROM threads" + clause), args).mappings():
            row = _row(r)
            row.pop("updated_at", None)
            t = ThreadRecord(**row)
            hub.threads[t.id] = t
            hub.thread_follows[t.id] = {t.author_id}
        clause = " WHERE thread_id=:tid" if thread_id else ""
        for r in db.execute(text("SELECT * FROM posts" + clause + " ORDER BY created_at,id"), args).mappings():
            p = PostRecord(**_row(r))
            if p.thread_id in hub.threads:
                hub.posts[p.id] = p
                hub.thread_follows[p.thread_id].add(p.author_id)
        for r in db.execute(text("SELECT r.* FROM reactions r JOIN posts p ON p.id=r.post_id" + clause), args):
            post = hub.posts.get(str(r.post_id))
            if post:
                post.reactions[r.kind].add(str(r.user_id))
        if auth is not None:
            ids = {obj.author_id for obj in [*hub.threads.values(), *hub.posts.values()]}
            for row in db.execute(text("""
                SELECT id,name,email,role FROM users WHERE id=ANY(CAST(:ids AS uuid[]))
            """), {"ids": list(ids)}):
                auth.users_by_id.setdefault(str(row.id), UserRecord(str(row.id), row.email, row.name, row.role))
        return hub

    def snapshot(self, auth=None, thread_id=None):
        return self.transaction(lambda db: self._load(db, thread_id, auth))

    @property
    def threads(self):
        return self.snapshot().threads

    def find_similar(self, query, topic=None):
        return self.snapshot().find_similar(query, topic)

    def verified_faq_passages(self, topic=None):
        return self.snapshot().verified_faq_passages(topic)

    def moderation_queue(self):
        return self.snapshot().moderation_queue()

    def reveal_anonymous_author(self, target_type, target_id, reason, admin_id, auth_store, ip=None):
        return self.snapshot(auth_store).reveal_anonymous_author(
            target_type, target_id, reason, admin_id, auth_store, ip)

    def serialize_thread(self, thread, auth_store):
        hub = self.snapshot(auth_store, thread.id)
        return hub.serialize_thread(hub.threads[thread.id], auth_store)

    def serialize_post(self, post, auth_store):
        return self.snapshot(auth_store, post.thread_id).serialize_post(post, auth_store)

    @staticmethod
    def _lock_author(db, uid):
        db.execute(text("SELECT id FROM users WHERE id=:uid FOR UPDATE"), {"uid": uid})

    def create_thread(self, **values):
        def save(db):
            uid = values["author_id"]
            self._lock_author(db, uid)
            hub = DoubtHubStore()
            for row in db.execute(text("SELECT * FROM threads WHERE author_id=:uid"), {"uid": uid}).mappings():
                data = _row(row)
                data.pop("updated_at")
                hub.threads[data["id"]] = ThreadRecord(**data)
            item = hub.create_thread(**values)
            db.execute(text("""
                INSERT INTO threads(id,author_id,topic,title,what_i_tried,where_stuck,
                  question_id,wrong_attempt,simulator_snapshot,is_anonymous,created_at)
                VALUES (:id,:author_id,:topic,:title,:what_i_tried,:where_stuck,
                  :question_id,:wrong_attempt,CAST(:snapshot AS jsonb),:is_anonymous,:created_at)
            """), {**asdict(item), "snapshot": json.dumps(item.simulator_snapshot)})
            return item
        return self.transaction(save)

    @staticmethod
    def _lock_thread(db, tid):
        if not db.scalar(text("SELECT id FROM threads WHERE CAST(id AS text)=:tid FOR UPDATE"), {"tid": tid}):
            raise KeyError("Thread not found")

    def create_post(self, **values):
        def save(db):
            tid, uid = values["thread_id"], values["author_id"]
            self._lock_author(db, uid)
            self._lock_thread(db, tid)
            hub = self._load(db, tid)
            for row in db.execute(text("SELECT * FROM posts WHERE author_id=:uid AND thread_id<>:tid"),
                                  {"uid": uid, "tid": tid}).mappings():
                post = PostRecord(**_row(row))
                hub.posts[post.id] = post
            item = hub.create_post(**values)
            db.execute(text("""
                INSERT INTO posts(id,thread_id,author_id,is_anonymous,body,created_at)
                VALUES (:id,:thread_id,:author_id,:is_anonymous,:body,:created_at)
            """), asdict(item))
            db.execute(text("UPDATE threads SET state=:state,updated_at=now() WHERE id=:tid"),
                       {"state": hub.threads[tid].state, "tid": tid})
            for notice in hub.notifications:
                db.execute(text("""
                    INSERT INTO notifications(id,user_id,kind,payload_json)
                    VALUES (:id,:user_id,:kind,CAST(:payload AS jsonb))
                """), {**asdict(notice), "payload": json.dumps(notice.payload)})
            return item
        return self.transaction(save)

    def _update(self, post_id, action):
        def save(db):
            tid = db.scalar(text("SELECT thread_id FROM posts WHERE CAST(id AS text)=:pid"), {"pid": post_id})
            if not tid:
                raise KeyError("Post not found")
            tid = str(tid)
            self._lock_thread(db, tid)
            hub = self._load(db, tid)
            result = action(hub)
            post = hub.posts[post_id]
            db.execute(text("""
                UPDATE threads SET state=:state,pinned_faq=:pinned_faq,solved_post_id=:solved_post_id,
                updated_at=now() WHERE id=:id
            """), asdict(hub.threads[tid]))
            db.execute(text("""
                UPDATE posts SET verified=:verified,collapsed=:collapsed,hidden=:hidden WHERE id=:id
            """), asdict(post))
            db.execute(text("DELETE FROM reactions WHERE post_id=:pid"), {"pid": post_id})
            values = [{"pid": post_id, "uid": uid, "kind": kind}
                      for kind, users in post.reactions.items() for uid in users]
            if values:
                db.execute(text("INSERT INTO reactions(post_id,user_id,kind) VALUES (:pid,:uid,:kind)"), values)
            return result
        return self.transaction(save)

    def react(self, post_id, user_id, kind):
        return self._update(post_id, lambda hub: hub.react(post_id, user_id, kind))

    def moderate_post(self, post_id, action, reason, moderator_id, auth_store, ip=None):
        class Audit:
            def record_audit(self, **kwargs):
                self.entry = kwargs
        audit = Audit()
        updated = self._update(post_id, lambda hub: hub.moderate_post(
            post_id, action, reason, moderator_id, audit, ip))
        auth_store.record_audit(**audit.entry)
        return updated

    def verify_post(self, post_id, pin_faq=False):
        return self._update(post_id, lambda hub: hub.verify_post(post_id, pin_faq))

    def mark_solved(self, thread_id, post_id, actor_id):
        return self._update(post_id, lambda hub: hub.mark_solved(thread_id, post_id, actor_id))

    def notifications_for(self, uid):
        return self.transaction(lambda db: [NotificationRecord(**_row(r)) for r in db.execute(text("""
            SELECT id,user_id,kind,payload_json AS payload,read,created_at
            FROM notifications WHERE user_id=:uid ORDER BY created_at DESC
        """), {"uid": uid}).mappings()])

    def mark_read(self, uid, key=None):
        clause = " AND CAST(id AS text)=:key" if key is not None else ""
        return self.transaction(lambda db: db.execute(text(
            "UPDATE notifications SET read=true WHERE user_id=:uid" + clause
        ), {"uid": uid, "key": key}).rowcount)
