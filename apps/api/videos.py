"""Course video metadata. Only the configured public feed is contacted."""
from pathlib import Path
import json
import logging
import re
import time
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
