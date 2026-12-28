"""Course video metadata. Only the configured public feed is contacted."""
from datetime import datetime, timezone
from pathlib import Path
import json
import logging
import re
import time
from urllib.parse import parse_qs, urlparse
import xml.etree.ElementTree as ET

import requests
from pydantic import BaseModel, Field
from typing import Literal

SEED = Path(__file__).resolve().parents[2] / "content/seed"
SOURCE = json.loads((SEED / "youtube-sources.json").read_text(encoding="utf8"))[0]
TOPICS = {t["id"]: t["title"] for unit in json.loads(
    (SEED / "syllabus.json").read_text(encoding="utf8"))["units"] for t in unit["topics"]}


class Chapter(BaseModel):
    seconds: int = Field(ge=0)
    label: str = Field(min_length=1, max_length=250)


class VideoEdit(BaseModel):
    assignedTopicId: str | None = None
    assignedTopicIds: list[str] | None = None
    status: Literal["pending_review", "published", "rejected"] | None = None
    chapters: list[Chapter] | None = None


class VideoCreate(BaseModel):
    urlOrId: str = Field(min_length=5, max_length=500)
    title: str = Field(min_length=2, max_length=250)
    assignedTopicIds: list[str] | None = None
    assignedTopicId: str | None = None
    publish: bool = False


_VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")


def parse_youtube_video_id(raw: str) -> str:
    """Extract a validated 11-character YouTube video ID from a URL or raw ID."""
    value = raw.strip()
    if _VIDEO_ID_RE.fullmatch(value):
        return value
    parsed = urlparse(value)
    host = parsed.netloc.lower()
    if host.startswith("www."):
        host = host[4:]
    candidate = ""
    if host == "youtu.be":
        candidate = parsed.path.strip("/").split("/")[0]
    elif host in {"youtube.com", "m.youtube.com", "youtube-nocookie.com"}:
        if parsed.path == "/watch":
            candidate = parse_qs(parsed.query).get("v", [""])[0]
        else:
            parts = [p for p in parsed.path.split("/") if p]
            if len(parts) >= 2 and parts[0] in {"embed", "shorts", "live", "v"}:
                candidate = parts[1]
    if not _VIDEO_ID_RE.fullmatch(candidate):
        raise ValueError("Enter a valid YouTube video URL or 11-character video ID")
    return candidate


def create_manual_video(payload: VideoCreate) -> dict:
    """Build a normalized VideoQueueItem record from a faculty-submitted YouTube URL or ID."""
    key = parse_youtube_video_id(payload.urlOrId)
    title = payload.title.strip()
    if len(title) < 2:
        raise ValueError("Enter a video title")
    suggested, score = suggest(title)
    topics = payload.assignedTopicIds
    if topics is None and payload.assignedTopicId:
        topics = [payload.assignedTopicId]
    if topics is not None:
        topics = [t for t in dict.fromkeys(topics) if t]
        if any(t not in TOPICS for t in topics):
            raise ValueError("Select valid syllabus topic IDs")
    else:
        topics = []
    if payload.publish and not topics:
        raise ValueError("Select at least one syllabus topic before publishing")
    return {
        "id": key,
        "sourceId": SOURCE["id"],
        "youtubeVideoId": key,
        "title": title,
        "publishedAt": datetime.now(timezone.utc).isoformat(),
        "status": "published" if payload.publish else "pending_review",
        "suggestedTopicId": suggested,
        "confidence": score,
        "assignedTopicId": topics[0] if topics else "",
        "assignedTopicIds": topics,
        "chapters": [],
    }


def update_mapping(item, patch):
    result = dict(item)
    topics = patch.assignedTopicIds
    if topics is None and patch.assignedTopicId is not None:
        topics = [patch.assignedTopicId]
    if topics is not None:
        if not topics or any(t not in TOPICS for t in topics):
            raise ValueError("Select at least one valid syllabus topic")
        result.update(assignedTopicId=topics[0], assignedTopicIds=list(dict.fromkeys(topics)))
    if patch.chapters is not None:
        chapters = []
        for chapter in sorted(patch.chapters, key=lambda c: c.seconds):
            seconds = chapter.seconds
            if not chapter.label.strip() or (chapters and chapters[-1]["seconds"] == seconds):
                raise ValueError("Use unique timestamps and nonempty labels")
            chapters.append({"time": "%02d:%02d" % divmod(seconds, 60), "seconds": seconds,
                             "label": chapter.label.strip()})
        result["chapters"] = chapters
    if patch.status:
        result["status"] = patch.status
    if result["status"] == "published" and not result["assignedTopicIds"]:
        raise ValueError("Confirm the topic before publishing")
    return result


def suggest(title):
    def tokens(value):
        return set(re.findall(r"[a-z0-9]+", value.lower())) - {"the", "and", "of", "to", "in"}
    words = tokens(title)
    scores = {k: len(words & tokens(v)) / max(1, len(tokens(v))) for k, v in TOPICS.items()}
    best = max(scores, key=scores.get)
    return (best if scores[best] else ""), round(scores[best], 3)


def import_feed(records, xml):
    if len(xml) > 2_000_000 or b"<!DOCTYPE" in xml.upper():
        raise ValueError("Unexpected feed")
    root = ET.fromstring(xml)
    if root.findtext("{*}channelId") not in {SOURCE["channel_id"], SOURCE["channel_id"][2:]}:
        raise ValueError("Channel ID mismatch")
    imported = 0
    for entry in root.findall("{*}entry"):
        key = entry.findtext("{*}videoId", "")
        title = entry.findtext("{*}title", "").strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{11}", key) or not title:
            continue
        topic, score = suggest(title)
        item = dict(id=key, sourceId=SOURCE["id"], youtubeVideoId=key, title=title,
                    publishedAt=entry.findtext("{*}published", ""), status="pending_review",
                    suggestedTopicId=topic, confidence=score, assignedTopicId="",
                    assignedTopicIds=[], chapters=[])
        imported += records.put("videos", item, new_only=True)
    return imported


def sync(records):
    response = requests.get("https://www.youtube.com/feeds/videos.xml",
                            params={"channel_id": SOURCE["channel_id"]}, timeout=15)
    response.raise_for_status()
    return import_feed(records, response.content)


if __name__ == "__main__":
    import os
    from course_records import CourseRecords
    from db import create_engine, session_factory
    create_engine(os.environ["DATABASE_URL"])
    store = CourseRecords(session_factory())
    while True:
        start = time.monotonic()
        try:
            logging.info("Imported %d queued videos", sync(store))
        except Exception:
            logging.exception("Video metadata sync failed")
        time.sleep(max(0, 3600 - (time.monotonic() - start)))
