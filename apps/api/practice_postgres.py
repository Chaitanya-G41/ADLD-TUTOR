"""Run practice rules on a transaction-local view. Serialize writes by learner."""
import asyncio
from dataclasses import asdict
import json

from sqlalchemy import text
from sqlalchemy.dialects.postgresql import insert

from content import Question
from models import Attempt
from practice import AttemptRecord, ExamRecord, PracticeStore as Rules


class PracticeStore:
    def __init__(self, questions, session_factory):
        self.seeds = questions
        self.factory = session_factory
        self._seeded = False

    def _sync_seeds(self, db):
        if self._seeded or not self.seeds:
            return
        db.execute(text("""
            INSERT INTO questions(id,topic,stem,kind,answer_spec,difficulty,co,status,ai_generated,version)
            VALUES (:id,:topic,:stem,:kind,CAST(:spec AS jsonb),:difficulty,:co,:status,:ai_generated,:version)
            ON CONFLICT (id) DO NOTHING
        """), [{**q.model_dump(), "spec": json.dumps({"expected": q.expected})} for q in self.seeds])
        db.execute(text("""
            INSERT INTO hints(question_id,level,body,ai_generated) VALUES (:id,:level,:body,:ai)
            ON CONFLICT (question_id,level) DO NOTHING
        """), [{"id": q.id, "level": i, "body": hint, "ai": q.ai_generated}
               for q in self.seeds for i, hint in enumerate(q.hints, 1)])

    def _transaction(self, operation):
        async def run():
            async with self.factory.begin() as session:
                def wrapped(db):
                    self._sync_seeds(db)
                    return operation(db)
                return await session.run_sync(wrapped)
        res = asyncio.run(run())
        self._seeded = True
        return res

    def _bank(self, db):
        rules = Rules(self.seeds)
        rows = db.execute(text("""
            SELECT q.id, q.topic, q.stem, q.kind, q.answer_spec, q.difficulty, q.co,
                   q.status, q.ai_generated, q.version, array_agg(h.body ORDER BY h.level) hints
            FROM questions q JOIN hints h ON h.question_id=q.id
            WHERE q.status IN ('draft','published') GROUP BY q.id ORDER BY q.id
        """)).mappings()
        for row in rows:
            data = dict(row)
            data["expected"] = data.pop("answer_spec")["expected"]
            rules.questions[row.id] = Question(**data)
        return rules

    @property
    def questions(self):
        return self._transaction(self._bank).questions

    def list_published(self, topic=None):
        return self._transaction(self._bank).list_published(topic)

    def _edit(self, change):
        def edit(db):
            db.execute(text("LOCK TABLE questions IN SHARE ROW EXCLUSIVE MODE"))
            rules = self._bank(db)
            result = change(rules)
            for q in result if isinstance(result, list) else [result]:
                if q is None:
                    continue
                db.execute(text("""
                    INSERT INTO questions(id,topic,stem,kind,answer_spec,difficulty,co,status,ai_generated,version)
                    VALUES (:id,:topic,:stem,:kind,CAST(:spec AS jsonb),:difficulty,:co,:status,:ai_generated,:version)
                    ON CONFLICT (id) DO UPDATE SET topic=excluded.topic,stem=excluded.stem,
                    kind=excluded.kind,answer_spec=excluded.answer_spec,difficulty=excluded.difficulty,
                    co=excluded.co,status=excluded.status,ai_generated=excluded.ai_generated,version=excluded.version
                """), {**q.model_dump(), "spec": json.dumps({"expected": q.expected})})
                db.execute(text("""
                    INSERT INTO hints(question_id,level,body,ai_generated) VALUES (:id,:level,:body,:ai)
                    ON CONFLICT (question_id,level) DO UPDATE SET body=excluded.body,ai_generated=excluded.ai_generated
                """), [{"id": q.id, "level": i, "body": hint, "ai": q.ai_generated}
                       for i, hint in enumerate(q.hints, 1)])
            return result
        return self._transaction(edit)

    def import_csv(self, csv_text):
        return self._edit(lambda rules: rules.import_csv(csv_text))

    def upsert_question(self, question):
        return self._edit(lambda rules: rules.upsert_question(question))

    def publish_question(self, question_id, actor_id, auth_store, clear_ai_flag=False, ip=None):
        class Audit:
            def record_audit(self, **kwargs):
                self.entry = kwargs
        audit = Audit()
        result = self._edit(lambda rules: rules.publish_question(
            question_id, actor_id, audit, clear_ai_flag, ip))
        if result:
            auth_store.record_audit(**audit.entry)
        return result

    @staticmethod
    def _attempts(db, uid=None):
        sql = """
            SELECT CAST(a.id AS text) id, CAST(a.user_id AS text) user_id,
            a.question_id,q.topic,a.answer_json AS answer,a.correct,a.partial_credit,
            a.first_wrong_position,a.error_category,a.hints_used,a.time_taken_seconds,
            a.simulator_snapshot,a.created_at FROM attempts a JOIN questions q ON q.id=a.question_id
        """
        if uid:
            sql += " WHERE a.user_id=:uid"
        sql += " ORDER BY a.created_at, a.id"
        return [AttemptRecord(**row) for row in db.execute(text(sql), {"uid": uid}).mappings()]

    @property
    def attempts(self):
        return self._transaction(self._attempts)

    def _run(self, uid, action=None, *args, **kwargs):
        def execute(db):
            if action:
                db.execute(text("SELECT id FROM users WHERE id=:uid FOR UPDATE"), {"uid": uid})
            rules = self._bank(db)
            rules.attempts = self._attempts(db, uid)
            count = len(rules.attempts)
            for row in db.execute(text("SELECT * FROM progress WHERE user_id=:uid"), {"uid": uid}):
                rules.progress[uid, row.topic] = row.mastery, row.last_seen_at
            for row in db.execute(text("SELECT * FROM review_schedule WHERE user_id=:uid"), {"uid": uid}):
                rules.review_schedule[uid, row.topic] = row.interval_days, row.due_at
            for row in db.execute(text("SELECT * FROM exam_sessions WHERE user_id=:uid AND submitted_at IS NULL"),
                                  {"uid": uid}):
                rules.exams[str(row.id)] = ExamRecord(str(row.id), uid, row.question_ids,
                    row.started_at, row.expires_at, row.submitted_at, row.score)
            for row in db.execute(text("""
                SELECT record_id,payload FROM course_records WHERE collection='hint_views' AND owner_key=:uid
            """), {"uid": uid}):
                rules.hint_views[uid, row.record_id] = set(row.payload)
            if not action:
                return rules
            result = getattr(rules, action)(uid, *args, **kwargs)
            for attempt in rules.attempts[count:]:
                data = asdict(attempt)
                data.pop("topic")
                data["answer_json"] = data.pop("answer")
                db.execute(insert(Attempt).values(**data))
            for topic in {a.topic for a in rules.attempts[count:]}:
                score, seen = rules.progress[uid, topic]
                interval, due = rules.review_schedule[uid, topic]
                db.execute(text("""
                    INSERT INTO progress(user_id,topic,mastery,last_seen_at) VALUES (:uid,:topic,:score,:seen)
                    ON CONFLICT (user_id,topic) DO UPDATE SET mastery=excluded.mastery,last_seen_at=excluded.last_seen_at
                """), dict(uid=uid, topic=topic, score=score, seen=seen))
                db.execute(text("""
                    INSERT INTO review_schedule(user_id,topic,interval_days,due_at) VALUES (:uid,:topic,:days,:due)
                    ON CONFLICT (user_id,topic) DO UPDATE SET interval_days=excluded.interval_days,due_at=excluded.due_at
                """), dict(uid=uid, topic=topic, days=interval, due=due))
            if action in ("start_exam", "submit_exam"):
                exam = rules.exams[result["exam_id"]]
                db.execute(text("""
                    INSERT INTO exam_sessions(id,user_id,question_ids,started_at,expires_at,submitted_at,score)
                    VALUES (:id,:user_id,:question_ids,:started_at,:expires_at,:submitted_at,:score)
                    ON CONFLICT (id) DO UPDATE SET submitted_at=excluded.submitted_at,score=excluded.score
                """), asdict(exam))
            if action in ("unlock_hint", "submit_attempt"):
                question = kwargs.get("question_id") or args[0]
                levels = sorted(rules.hint_views.get((uid, question), set()))
                db.execute(text("""
                    INSERT INTO course_records(collection,owner_key,record_id,payload)
                    VALUES ('hint_views',:uid,:qid,CAST(:levels AS jsonb))
                    ON CONFLICT (collection,owner_key,record_id) DO UPDATE SET payload=excluded.payload
                """), dict(uid=uid, qid=question, levels=json.dumps(levels)))
            return result
        return self._transaction(execute)

    def learner(self, user_id):
        return self._run(user_id)

    def submit_attempt(self, user_id, *args, **kwargs):
        return self._run(user_id, "submit_attempt", *args, **kwargs)

    def unlock_hint(self, user_id, *args, **kwargs):
        return self._run(user_id, "unlock_hint", *args, **kwargs)

    def start_exam(self, user_id, *args, **kwargs):
        return self._run(user_id, "start_exam", *args, **kwargs)

    def submit_exam(self, user_id, *args, **kwargs):
        return self._run(user_id, "submit_exam", *args, **kwargs)

    def get_mastery(self, user_id, now=None):
        return self.learner(user_id).get_mastery(user_id, now)

    def get_due_reviews(self, user_id, now=None):
        return self.learner(user_id).get_due_reviews(user_id, now)

    def get_user_attempts(self, user_id, question_id=None):
        return self.learner(user_id).get_user_attempts(user_id, question_id)

    def next_question(self, user_id):
        return self.learner(user_id).next_question(user_id)
