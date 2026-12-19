"""Phase 3: Doubt Hub Q&A, sanitization, duplicate search, moderation, anonymity, and notifications."""
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta
import html
import re
import uuid

from store import InMemoryAuthStore

MAX_THREADS_PER_DAY = 5
MAX_POSTS_PER_DAY = 30
OFF_TRACK_COLLAPSE_THRESHOLD = 3


def sanitize_markdown(text: str) -> str:
    """Neutralize HTML/XSS payloads while preserving plain Markdown and KaTeX delimiters."""
    escaped = html.escape(text, quote=False)
    # Neutralize javascript: or data: URLs in markdown links
    escaped = re.sub(r"(?i)(javascript|data(?=\s*:\s*[^\s,]+/)|(?<=\()data)\s*:", "blocked:", escaped)
    return escaped


@dataclass
class ThreadRecord:
    id: str
    topic: str
    title: str
    what_i_tried: str
    where_stuck: str
    author_id: str
    is_anonymous: bool
    question_id: str | None = None
    wrong_attempt: str | None = None
    simulator_snapshot: dict | None = None
    state: str = "open"
    solved_post_id: str | None = None
    pinned_faq: bool = False
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


@dataclass
class PostRecord:
    id: str
    thread_id: str
    author_id: str
    is_anonymous: bool
    body: str
    verified: bool = False
    collapsed: bool = False
    hidden: bool = False
    reactions: dict[str, set[str]] = field(
        default_factory=lambda: {
            "helpful": set(),
            "clear": set(),
            "needs_detail": set(),
            "off_track": set(),
        }
    )
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


@dataclass
class NotificationRecord:
    id: str
    user_id: str
    kind: str
    payload: dict
    read: bool = False
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


class DoubtHubStore:
    """Authoritative server-side store for Doubt Hub threads, posts, moderation, and notifications."""

    def __init__(self):
        self.threads: dict[str, ThreadRecord] = {}
        self.posts: dict[str, PostRecord] = {}
        self.thread_follows: dict[str, set[str]] = {}
        self.notifications: list[NotificationRecord] = []

    def snapshot(self, auth=None, thread_id=None):
        return self

    def notifications_for(self, uid):
        return [n for n in self.notifications if n.user_id == uid]

    def mark_read(self, uid, key=None):
        found = 0
        for notice in self.notifications_for(uid):
            if key is None or key == notice.id:
                notice.read = True
                found += 1
        return found

    def _check_daily_limit(self, records: list[datetime], limit: int, label: str) -> None:
        campus = timezone(timedelta(hours=5, minutes=30))
        today = datetime.now(campus).date()
        count_today = sum(1 for ts in records if ts.astimezone(campus).date() == today)
        if count_today >= limit:
            raise PermissionError(f"Daily limit reached ({limit} {label} per day)")

    def create_thread(
        self,
        author_id: str,
        topic: str,
        title: str,
        what_i_tried: str,
        where_stuck: str,
        is_anonymous: bool = False,
        question_id: str | None = None,
        wrong_attempt: str | None = None,
        simulator_snapshot: dict | None = None,
    ) -> ThreadRecord:
        self._check_daily_limit(
            [t.created_at for t in self.threads.values() if t.author_id == author_id],
            MAX_THREADS_PER_DAY,
            "threads",
        )
        thread = ThreadRecord(
            id=str(uuid.uuid4()),
            topic=topic.strip(),
            title=sanitize_markdown(title.strip()),
            what_i_tried=sanitize_markdown(what_i_tried.strip()),
            where_stuck=sanitize_markdown(where_stuck.strip()),
            author_id=author_id,
            is_anonymous=is_anonymous,
            question_id=question_id,
            wrong_attempt=sanitize_markdown(wrong_attempt) if wrong_attempt else None,
            simulator_snapshot=simulator_snapshot,
        )
        self.threads[thread.id] = thread
        self.thread_follows.setdefault(thread.id, set()).add(author_id)
        return thread

    def create_post(
        self,
        thread_id: str,
        author_id: str,
        body: str,
        is_anonymous: bool = False,
    ) -> PostRecord:
        thread = self.threads.get(thread_id)
        if not thread:
            raise KeyError("Thread not found")
        self._check_daily_limit(
            [p.created_at for p in self.posts.values() if p.author_id == author_id],
            MAX_POSTS_PER_DAY,
            "posts",
        )
        post = PostRecord(
            id=str(uuid.uuid4()),
            thread_id=thread_id,
            author_id=author_id,
            is_anonymous=is_anonymous,
            body=sanitize_markdown(body.strip()),
        )
        self.posts[post.id] = post
        if thread.state == "open" and author_id != thread.author_id:
            thread.state = "answered"

        # Notify followers except the poster
        for follower_id in self.thread_follows.get(thread_id, set()):
            if follower_id != author_id:
                self.notifications.append(
                    NotificationRecord(
                        id=str(uuid.uuid4()),
                        user_id=follower_id,
                        kind="thread_reply",
                        payload={"thread_id": thread_id, "post_id": post.id},
                    )
                )
        self.thread_follows.setdefault(thread_id, set()).add(author_id)
        return post

    def react(self, post_id: str, user_id: str, kind: str) -> PostRecord:
        post = self.posts.get(post_id)
        if not post:
            raise KeyError("Post not found")
        if kind not in post.reactions:
            raise ValueError("Unsupported reaction")
        post.reactions[kind].add(user_id)
        if kind == "off_track" and not post.verified and len(post.reactions["off_track"]) >= OFF_TRACK_COLLAPSE_THRESHOLD:
            post.collapsed = True
        return post

    def moderation_queue(self) -> list[dict]:
        return [
            {
                "post_id": p.id,
                "thread_id": p.thread_id,
                "body": p.body,
                "off_track_count": len(p.reactions["off_track"]),
                "created_at": p.created_at.isoformat(),
                "collapsed": p.collapsed,
                "hidden": p.hidden,
            }
            for p in self.posts.values()
            if len(p.reactions["off_track"]) >= OFF_TRACK_COLLAPSE_THRESHOLD or p.hidden
        ]

    def moderate_post(
        self,
        post_id: str,
        action: str,
        reason: str,
        moderator_id: str,
        auth_store: InMemoryAuthStore,
        ip: str | None = None,
    ) -> PostRecord:
        post = self.posts.get(post_id)
        if not post:
            raise KeyError("Post not found")
        if not reason.strip():
            raise ValueError("Moderation reason is required")

        before = {"collapsed": post.collapsed, "hidden": post.hidden}
        if action == "restore":
            post.collapsed = False
            post.hidden = False
            post.reactions["off_track"].clear()
        elif action == "hide":
            post.hidden = True
            post.collapsed = True
        else:
            raise ValueError("Action must be restore or hide")

        auth_store.record_audit(
            actor_id=moderator_id,
            action=f"moderation.{action}",
            target_type="post",
            target_id=post_id,
            before_json=before,
            after_json={"collapsed": post.collapsed, "hidden": post.hidden, "reason": reason},
            ip=ip,
        )
        return post

    def mark_solved(self, thread_id: str, post_id: str, actor_id: str) -> ThreadRecord:
        thread = self.threads.get(thread_id)
        post = self.posts.get(post_id)
        if not thread or not post or post.thread_id != thread_id:
            raise KeyError("Thread or post not found")
        if thread.author_id != actor_id:
            raise PermissionError("Only the thread asker can mark a solution")
        thread.solved_post_id = post_id
        thread.state = "resolved"
        return thread

    def verify_post(self, post_id: str, pin_faq: bool = False) -> PostRecord:
        post = self.posts.get(post_id)
        if not post:
            raise KeyError("Post not found")
        post.verified = True
        thread = self.threads[post.thread_id]
        thread.state = "verified"
        if pin_faq:
            thread.pinned_faq = True
        return post

    def find_similar(self, query: str, topic: str | None = None) -> list[dict]:
        tokens = {t for t in re.findall(r"[a-z0-9]+", query.lower()) if len(t) > 2}
        if not tokens:
            return []
        matches = []
        for thread in self.threads.values():
            if topic and thread.topic != topic:
                continue
            if thread.state not in ("answered", "verified", "resolved"):
                continue
            haystack = set(re.findall(r"[a-z0-9]+", f"{thread.title} {thread.where_stuck}".lower()))
            overlap = len(tokens & haystack)
            if overlap > 0:
                matches.append((overlap, thread))
        matches.sort(key=lambda item: item[0], reverse=True)
        return [
            {"id": t.id, "title": t.title, "topic": t.topic, "state": t.state}
            for _, t in matches[:5]
        ]

    def verified_faq_passages(self, topic: str | None = None) -> list[dict]:
        passages = []
        for thread in self.threads.values():
            if not thread.pinned_faq:
                continue
            if topic and thread.topic != topic:
                continue
            verified_posts = [
                p for p in self.posts.values() if p.thread_id == thread.id and p.verified and not p.hidden
            ]
            if verified_posts:
                passages.append(
                    {
                        "source": f"faq:{thread.id}",
                        "topic": thread.topic,
                        "text": verified_posts[0].body,
                    }
                )
        return passages

    def reveal_anonymous_author(
        self,
        target_type: str,
        target_id: str,
        reason: str,
        admin_id: str,
        auth_store: InMemoryAuthStore,
        ip: str | None = None,
    ) -> dict:
        if not reason.strip():
            raise ValueError("Written reason is required to reveal anonymous identity")
        if target_type == "thread":
            rec = self.threads.get(target_id)
        elif target_type == "post":
            rec = self.posts.get(target_id)
        else:
            raise ValueError("target_type must be thread or post")
        if not rec:
            raise KeyError("Target not found")

        user = auth_store.users_by_id.get(rec.author_id)
        auth_store.record_audit(
            actor_id=admin_id,
            action="anonymous.reveal",
            target_type=target_type,
            target_id=target_id,
            before_json={"is_anonymous": rec.is_anonymous},
            after_json={"revealed_user_id": rec.author_id, "reason": reason},
            ip=ip,
        )
        return {
            "target_type": target_type,
            "target_id": target_id,
            "author_id": rec.author_id,
            "author_email": user.email if user else None,
            "author_name": user.name if user else None,
        }

    def serialize_thread(self, thread: ThreadRecord, auth_store: InMemoryAuthStore) -> dict:
        """Never leak anonymous author identity in public/faculty/TA responses."""
        author_display = (
            "Anonymous junior"
            if thread.is_anonymous
            else auth_store.users_by_id.get(thread.author_id).name
            if thread.author_id in auth_store.users_by_id
            else "Student"
        )
        posts = [
            self.serialize_post(p, auth_store)
            for p in self.posts.values()
            if p.thread_id == thread.id
        ]
        return {
            "id": thread.id,
            "topic": thread.topic,
            "title": thread.title,
            "created_at": thread.created_at.isoformat(),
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
            "posts": posts,
        }

    def serialize_post(self, post: PostRecord, auth_store: InMemoryAuthStore) -> dict:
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
            "created_at": post.created_at.isoformat(),
            "verified": post.verified,
            "collapsed": post.collapsed,
            "hidden": post.hidden,
            "reactions": {k: len(v) for k, v in post.reactions.items()},
        }
