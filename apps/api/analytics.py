"""Phase 4: Faculty Class Insights rollups, misconception heatmap, and CO attainment."""
from collections import defaultdict
import csv
import io

from doubts import DoubtHubStore
from practice import PracticeStore
from store import InMemoryAuthStore


def compute_class_insights(
    practice_store: PracticeStore,
    doubt_store: DoubtHubStore,
    auth_store: InMemoryAuthStore,
    section: str | None = None,
) -> dict:
    """Aggregate accuracy, misconceptions, hint usage, and doubt volume."""
    allowed_user_ids: set[str] | None = None
    if section is not None:
        allowed_user_ids = {
            u.id for u in auth_store.users_by_id.values() if u.section == section
        }

    topic_stats: dict[str, dict] = defaultdict(
        lambda: {"attempts": 0, "correct": 0, "hints": 0}
    )
    misconceptions: dict[tuple[str, str], int] = defaultdict(int)

    for attempt in practice_store.attempts:
        if allowed_user_ids is not None and attempt.user_id not in allowed_user_ids:
            continue
        stat = topic_stats[attempt.topic]
        stat["attempts"] += 1
        stat["correct"] += int(attempt.correct)
        stat["hints"] += attempt.hints_used
        if not attempt.correct and attempt.error_category:
            misconceptions[(attempt.question_id, attempt.error_category)] += 1

    weakest_topics = []
    hint_usage = []
    for topic, stat in topic_stats.items():
        acc = round((stat["correct"] / stat["attempts"]) * 100.0, 2) if stat["attempts"] else 0.0
        avg_hints = round(stat["hints"] / stat["attempts"], 2) if stat["attempts"] else 0.0
        weakest_topics.append({"topic": topic, "accuracy": acc, "attempts": stat["attempts"]})
        hint_usage.append({"topic": topic, "avg_hints": avg_hints, "attempts": stat["attempts"]})

    weakest_topics.sort(key=lambda item: item["accuracy"])

    heatmap = [
        {"question_id": qid, "error_category": cat, "count": count}
        for (qid, cat), count in sorted(
            misconceptions.items(), key=lambda item: item[1], reverse=True
        )
    ]

    doubt_volume: dict[str, int] = defaultdict(int)
    for thread in doubt_store.threads.values():
        if allowed_user_ids is not None and thread.author_id not in allowed_user_ids:
            continue
        doubt_volume[thread.topic] += 1

    return {
        "section": section,
        "weakest_topics": weakest_topics,
        "misconception_heatmap": heatmap,
        "hint_usage_by_topic": hint_usage,
        "doubt_volume_by_topic": dict(doubt_volume),
    }


def student_drilldown(
    student_id: str,
    faculty_sections: set[str],
    practice_store: PracticeStore,
    doubt_store: DoubtHubStore,
    auth_store: InMemoryAuthStore,
) -> dict:
    """Named per-student drill-down scoped to faculty's sections; excludes anonymous posts."""
    student = auth_store.users_by_id.get(student_id)
    if not student:
        raise KeyError("Student not found")
    if student.section not in faculty_sections:
        raise PermissionError("Student is outside your assigned sections")

    attempts = practice_store.get_user_attempts(student_id)
    mastery = practice_store.get_mastery(student_id)
    # Explicitly exclude anonymous Doubt Hub threads
    named_threads = [
        {"id": t.id, "topic": t.topic, "title": t.title, "state": t.state}
        for t in doubt_store.threads.values()
        if t.author_id == student_id and not t.is_anonymous
    ]
    return {
        "student": {
            "id": student.id,
            "name": student.name,
            "email": student.email,
            "section": student.section,
        },
        "mastery": mastery,
        "attempts_count": len(attempts),
        "named_threads": named_threads,
    }


def compute_co_attainment(
    practice_store: PracticeStore,
    auth_store: InMemoryAuthStore,
    section: str | None = None,
) -> list[dict]:
    """Compute CO1-CO5 attainment percentages from graded attempts."""
    allowed_user_ids: set[str] | None = None
    if section is not None:
        allowed_user_ids = {
            u.id for u in auth_store.users_by_id.values() if u.section == section
        }

    co_totals: dict[str, list[float]] = {f"CO{i}": [] for i in range(1, 6)}
    questions = practice_store.questions
    for attempt in practice_store.attempts:
        if allowed_user_ids is not None and attempt.user_id not in allowed_user_ids:
            continue
        q = questions.get(attempt.question_id)
        if q and q.co in co_totals:
            co_totals[q.co].append(attempt.partial_credit * 100.0)

    report = []
    for co, scores in co_totals.items():
        avg = round(sum(scores) / len(scores), 2) if scores else 0.0
        report.append({"co": co, "attempts": len(scores), "attainment_percent": avg})
    return report


def co_attainment_csv(report: list[dict]) -> str:
    buf = io.StringIO()
    writer = csv.DictWriter(buf, fieldnames=["co", "attempts", "attainment_percent"])
    writer.writeheader()
    writer.writerows(report)
    return buf.getvalue()
