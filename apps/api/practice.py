"""Phase 2: Server-side practice grading, hint ladder, mastery, spaced repetition, and exam mode."""
import csv
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
import io
import uuid
from secrets import SystemRandom

from content import Question, public_question
from grading import grade
from store import InMemoryAuthStore

SPACED_INTERVALS = (2, 5, 10)


@dataclass
class AttemptRecord:
    id: str
    user_id: str
    question_id: str
    topic: str
    answer: str | list[str]
    correct: bool
    partial_credit: float
    first_wrong_position: int | None
    error_category: str | None
    hints_used: int
    time_taken_seconds: int
    simulator_snapshot: dict | None
    created_at: datetime = field(default_factory=lambda: datetime.now(timezone.utc))


@dataclass
class ExamRecord:
    id: str
    user_id: str
    question_ids: list[str]
    started_at: datetime
    expires_at: datetime
    submitted_at: datetime | None = None
    score: float | None = None


class PracticeStore:
    """Authoritative server-side store for questions, attempts, hints, mastery, and exams."""

    def __init__(self, initial_questions: list[Question] | None = None):
        self.questions: dict[str, Question] = {}
        for q in initial_questions or []:
            self.questions[q.id] = q
        self.attempts: list[AttemptRecord] = []
        self.hint_views: dict[tuple[str, str], set[int]] = {}
        self.progress: dict[tuple[str, str], tuple[float, datetime]] = {}
        self.review_schedule: dict[tuple[str, str], tuple[int, datetime]] = {}
        self.exams: dict[str, ExamRecord] = {}

    def learner(self, user_id):
        return self

    def list_published(self, topic: str | None = None) -> list[dict]:
        items = [
            public_question(q)
            for q in self.questions.values()
            if q.status == "published" and (topic is None or q.topic == topic)
        ]
        return items

    def upsert_question(self, q: Question) -> Question:
        existing = self.questions.get(q.id)
        if existing:
            q = q.model_copy(update={"version": existing.version + 1})
        self.questions[q.id] = q
        return q

    def publish_question(
        self,
        question_id: str,
        actor_id: str,
        auth_store: InMemoryAuthStore,
        clear_ai_flag: bool = False,
        ip: str | None = None,
    ) -> Question | None:
        q = self.questions.get(question_id)
        if not q:
            return None
        before = {"status": q.status, "ai_generated": q.ai_generated, "version": q.version}
        updated = q.model_copy(
            update={
                "status": "published",
                "ai_generated": False if clear_ai_flag else q.ai_generated,
                "version": q.version + 1,
            }
        )
        self.questions[question_id] = updated
        auth_store.record_audit(
            actor_id=actor_id,
            action="question.publish",
            target_type="question",
            target_id=question_id,
            before_json=before,
            after_json={
                "status": updated.status,
                "ai_generated": updated.ai_generated,
                "version": updated.version,
            },
            ip=ip,
        )
        return updated

    def import_csv(self, csv_text: str) -> list[Question]:
        reader = csv.DictReader(io.StringIO(csv_text))
        imported: list[Question] = []
        for row in reader:
            kind = row["kind"].strip()
            raw_expected = row["expected"].strip()
            expected: str | list[str] = (
                [part.strip() for part in raw_expected.split("|")]
                if kind == "trace"
                else raw_expected
            )
            q = Question(
                id=row["id"].strip(),
                topic=row["topic"].strip(),
                stem=row["stem"].strip(),
                kind=kind,  # type: ignore[arg-type]
                expected=expected,
                difficulty=int(row["difficulty"]),
                co=row["co"].strip(),  # type: ignore[arg-type]
                hints=[
                    row["hint1"].strip(),
                    row["hint2"].strip(),
                    row["hint3"].strip(),
                    row["hint4"].strip(),
                ],
                status="draft",
                ai_generated=row.get("ai_generated", "").strip().lower() == "true",
            )
            imported.append(self.upsert_question(q))
        return imported

    def submit_attempt(
        self,
        user_id: str,
        question_id: str,
        answer: str | list[str],
        time_taken_seconds: int = 0,
        simulator_snapshot: dict | None = None,
        now: datetime | None = None,
    ) -> dict:
        q = self.questions.get(question_id)
        if not q or q.status != "published":
            raise KeyError("Question not found")

        current = now or datetime.now(timezone.utc)
        if any(e.user_id == user_id and e.submitted_at is None
               and current < e.expires_at and question_id in e.question_ids
               for e in self.exams.values()):
            raise PermissionError("Feedback is disabled during the exam")
        verdict = grade(q.kind, q.expected, answer)
        viewed = self.hint_views.get((user_id, question_id), set())
        hints_used = len(viewed)

        record = AttemptRecord(
            id=str(uuid.uuid4()),
            user_id=user_id,
            question_id=question_id,
            topic=q.topic,
            answer=answer,
            correct=bool(verdict["correct"]),
            partial_credit=float(verdict["partial_credit"]),
            first_wrong_position=verdict["first_wrong_position"],
            error_category=verdict["error_category"],
            hints_used=hints_used,
            time_taken_seconds=time_taken_seconds,
            simulator_snapshot=simulator_snapshot,
            created_at=current,
        )
        self.attempts.append(record)
        if record.correct:
            self.hint_views.pop((user_id, question_id), None)

        mastery = self._update_mastery(user_id, q.topic, q.difficulty, record, current)
        next_review = self._update_review_schedule(user_id, q.topic, record.correct, current)
        escalate = (3 in viewed) and (not record.correct)

        return {
            "attempt_id": record.id,
            "correct": record.correct,
            "partial_credit": record.partial_credit,
            "first_wrong_position": record.first_wrong_position,
            "error_category": record.error_category,
            "mastery": round(mastery, 2),
            "next_review_at": next_review.isoformat(),
            "escalate_to_doubt_hub": escalate,
        }

    def get_user_attempts(self, user_id: str, question_id: str | None = None) -> list[dict]:
        """Return only attempts belonging to user_id (IDOR-safe)."""
        return [
            {
                "id": a.id,
                "question_id": a.question_id,
                "topic": a.topic,
                "correct": a.correct,
                "partial_credit": a.partial_credit,
                "first_wrong_position": a.first_wrong_position,
                "error_category": a.error_category,
                "hints_used": a.hints_used,
                "created_at": a.created_at.isoformat(),
            }
            for a in self.attempts
            if a.user_id == user_id and (question_id is None or a.question_id == question_id)
        ]

    def unlock_hint(self, user_id: str, question_id: str, level: int) -> dict:
        if level not in (1, 2, 3, 4):
            raise ValueError("Hint level must be 1–4")
        q = self.questions.get(question_id)
        if not q or q.status != "published":
            raise KeyError("Question not found")

        # Prevent hints during an active unsubmitted exam containing this question
        now = datetime.now(timezone.utc)
        for exam in self.exams.values():
            if (
                exam.user_id == user_id
                and exam.submitted_at is None
                and now < exam.expires_at
                and question_id in exam.question_ids
            ):
                raise PermissionError("Hints are disabled during exam mode")

        viewed = self.hint_views.setdefault((user_id, question_id), set())
        attempts_for_q = [
            a for a in self.attempts if a.user_id == user_id and a.question_id == question_id
        ]

        if not set(range(1, level)).issubset(viewed):
            raise PermissionError("Open earlier hints first")
        if level == 4:
            if len(attempts_for_q) < 2 or 3 not in viewed:
                raise PermissionError(
                    "Level 4 solution requires at least 2 attempts and viewing Level 3"
                )

        viewed.add(level)
        escalate = (level >= 3) and bool(attempts_for_q) and (not attempts_for_q[-1].correct)
        return {
            "question_id": question_id,
            "level": level,
            "hint": q.hints[level - 1],
            "ai_generated": q.ai_generated,
            "escalate_to_doubt_hub": escalate,
        }

    def get_mastery(self, user_id: str, now: datetime | None = None) -> dict[str, float]:
        current = now or datetime.now(timezone.utc)
        result: dict[str, float] = {}
        for (uid, topic), (score, last_seen) in self.progress.items():
            if uid != user_id:
                continue
            days = max(0.0, (current - last_seen).total_seconds() / 86400.0)
            result[topic] = round(score * (0.98 ** days), 2)
        return result

    def get_due_reviews(self, user_id: str, now: datetime | None = None) -> list[dict]:
        current = now or datetime.now(timezone.utc)
        return [
            {"topic": topic, "interval_days": interval, "due_at": due_at.isoformat()}
            for (uid, topic), (interval, due_at) in self.review_schedule.items()
            if uid == user_id and due_at <= current
        ]

    def next_question(self, user_id: str) -> dict | None:
        published = [q for q in self.questions.values() if q.status == "published"]
        if not published:
            return None
        mastery_map = self.get_mastery(user_id)
        # Prefer weakest topic, then lowest difficulty matching current mastery
        last = {a.question_id: i for i, a in enumerate(self.attempts) if a.user_id == user_id}
        published.sort(key=lambda q: (mastery_map.get(q.topic, 0.0), last.get(q.id, -1), q.difficulty))
        return public_question(published[0])

    def start_exam(
        self,
        user_id: str,
        duration_minutes: int = 20,
        limit: int = 10,
        now: datetime | None = None,
    ) -> dict:
        published = [q for q in self.questions.values() if q.status == "published"]
        published = SystemRandom().sample(published, min(limit, len(published)))
        if not published:
            raise ValueError("No published questions available for exam")
        current = now or datetime.now(timezone.utc)
        exam = ExamRecord(
            id=str(uuid.uuid4()),
            user_id=user_id,
            question_ids=[q.id for q in published],
            started_at=current,
            expires_at=current + timedelta(minutes=duration_minutes),
        )
        self.exams[exam.id] = exam
        return {
            "exam_id": exam.id,
            "started_at": exam.started_at.isoformat(),
            "expires_at": exam.expires_at.isoformat(),
            "questions": [public_question(q) for q in published],
        }

    def submit_exam(
        self,
        user_id: str,
        exam_id: str,
        answers: dict[str, str | list[str]],
        now: datetime | None = None,
    ) -> dict:
        exam = self.exams.get(exam_id)
        if not exam or exam.user_id != user_id:
            raise KeyError("Exam session not found")
        if exam.submitted_at is not None:
            raise ValueError("Exam already submitted")
        current = now or datetime.now(timezone.utc)
        if current > exam.expires_at:
            raise PermissionError("Exam time limit exceeded")

        mistakes = []
        total_credit = 0.0
        for qid in exam.question_ids:
            q = self.questions[qid]
            ans = answers.get(qid, "")
            verdict = grade(q.kind, q.expected, ans)
            total_credit += float(verdict["partial_credit"])
            record = AttemptRecord(
                id=str(uuid.uuid4()), user_id=user_id, question_id=qid, topic=q.topic,
                answer=ans, correct=verdict["correct"], partial_credit=verdict["partial_credit"],
                first_wrong_position=verdict["first_wrong_position"],
                error_category=verdict["error_category"], hints_used=0,
                time_taken_seconds=0, simulator_snapshot=None, created_at=current,
            )
            self.attempts.append(record)
            self._update_mastery(user_id, q.topic, q.difficulty, record, current)
            self._update_review_schedule(user_id, q.topic, record.correct, current)
            if not verdict["correct"]:
                mistakes.append(
                    {
                        "question_id": qid,
                        "topic": q.topic,
                        "your_answer": ans,
                        "error_category": verdict["error_category"],
                        "first_wrong_position": verdict["first_wrong_position"],
                    }
                )

        score = round((total_credit / max(len(exam.question_ids), 1)) * 100.0, 2)
        exam.submitted_at = current
        exam.score = score
        return {
            "exam_id": exam.id,
            "score": score,
            "total_questions": len(exam.question_ids),
            "mistakes": mistakes,
        }

    def _update_mastery(
        self,
        user_id: str,
        topic: str,
        difficulty: int,
        attempt: AttemptRecord,
        now: datetime,
    ) -> float:
        prev_score, last_seen = self.progress.get((user_id, topic), (0.0, now))
        days = max(0.0, (now - last_seen).total_seconds() / 86400.0)
        decayed = prev_score * (0.98 ** days)

        hint_penalty = max(0.68, 1.0 - 0.08 * attempt.hints_used)
        diff_weight = 0.9 + 0.1 * difficulty
        attempt_score = min(100.0, attempt.partial_credit * 100.0 * hint_penalty * diff_weight)

        updated = min(100.0, max(0.0, 0.6 * decayed + 0.4 * attempt_score))
        self.progress[(user_id, topic)] = (updated, now)
        return updated

    def _update_review_schedule(
        self,
        user_id: str,
        topic: str,
        correct: bool,
        now: datetime,
    ) -> datetime:
        previous = self.review_schedule.get((user_id, topic))
        prev_interval, due = previous or (2, now)
        if previous and correct and now < due:
            return due
        if previous is None or not correct:
            next_interval = 2
        else:
            idx = SPACED_INTERVALS.index(prev_interval) if prev_interval in SPACED_INTERVALS else 0
            next_interval = SPACED_INTERVALS[min(idx + 1, len(SPACED_INTERVALS) - 1)]
        due_at = now + timedelta(days=next_interval)
        self.review_schedule[(user_id, topic)] = (next_interval, due_at)
        return due_at
