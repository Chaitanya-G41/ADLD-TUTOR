"""Seed PostgreSQL with syllabus units, topics, and validated questions."""
import asyncio
import json
import os
from pathlib import Path
import sys
import uuid

from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import create_async_engine

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "packages/engines-py"))

from content import load_questions
from models import Hint, Question, Topic, Unit


async def seed_database(database_url: str) -> tuple[int, int, int]:
    syllabus = json.loads((ROOT / "content/seed/syllabus.json").read_text(encoding="utf-8"))
    questions = load_questions(ROOT / "content/seed/questions.json")

    engine = create_async_engine(database_url)
    unit_count = 0
    topic_count = 0
    question_count = 0

    async with engine.begin() as conn:
        for idx, unit in enumerate(syllabus, start=1):
            stmt = (
                pg_insert(Unit)
                .values(id=unit["id"], title=unit["title"], position=idx)
                .on_conflict_do_update(
                    index_elements=["id"],
                    set_={"title": unit["title"], "position": idx},
                )
            )
            await conn.execute(stmt)
            unit_count += 1

            for t_idx, topic_title in enumerate(unit["topics"], start=1):
                topic_id = f"{unit['id']}-T{t_idx}"
                t_stmt = (
                    pg_insert(Topic)
                    .values(id=topic_id, unit_id=unit["id"], title=topic_title)
                    .on_conflict_do_update(
                        index_elements=["id"],
                        set_={"title": topic_title, "unit_id": unit["id"]},
                    )
                )
                await conn.execute(t_stmt)
                topic_count += 1

        for q in questions:
            q_stmt = (
                pg_insert(Question)
                .values(
                    id=q.id,
                    topic=q.topic,
                    stem=q.stem,
                    kind=q.kind,
                    answer_spec={"expected": q.expected},
                    difficulty=q.difficulty,
                    co=q.co,
                    status=q.status,
                    ai_generated=q.ai_generated,
                    version=q.version,
                )
                .on_conflict_do_update(
                    index_elements=["id"],
                    set_={
                        "topic": q.topic,
                        "stem": q.stem,
                        "kind": q.kind,
                        "answer_spec": {"expected": q.expected},
                        "difficulty": q.difficulty,
                        "co": q.co,
                        "status": q.status,
                        "ai_generated": q.ai_generated,
                        "version": q.version,
                    },
                )
            )
            await conn.execute(q_stmt)
            question_count += 1

            for level, body in enumerate(q.hints, start=1):
                h_stmt = (
                    pg_insert(Hint)
                    .values(
                        id=str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{q.id}:{level}")),
                        question_id=q.id,
                        level=level,
                        body=body,
                        ai_generated=q.ai_generated,
                    )
                    .on_conflict_do_update(
                        index_elements=["question_id", "level"],
                        set_={"body": body, "ai_generated": q.ai_generated},
                    )
                )
                await conn.execute(h_stmt)

    await engine.dispose()
    return unit_count, topic_count, question_count


if __name__ == "__main__":
    db_url = os.getenv("DATABASE_URL")
    if not db_url:
        raise SystemExit("DATABASE_URL environment variable is required")
    u, t, q = asyncio.run(seed_database(db_url))
    print(f"Seeded {u} units, {t} topics, and {q} questions.")
