from datetime import datetime, timedelta, timezone
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "packages/engines-py"))
from content import Question, load_questions
from doubts import DoubtHubStore, sanitize_markdown
from grading import grade
from practice import PracticeStore


class AuditRegressionTests(unittest.TestCase):
    def setUp(self):
        self.store = PracticeStore([
            Question(id=qid, kind="numeric", stem="fixture", topic="test", co="CO1",
                     difficulty=1, expected="1", hints=list("abcd"), status="published")
            for qid in ("U1-A", "U1-B")
        ])

    def test_roster_rollback(self):
        from store import InMemoryAuthStore
        store = InMemoryAuthStore()
        valid = "usn,name,email,section,branch,semester\n1,A,a@rvce.edu.in,3A,CS,3\n"
        for row in ("2,B", "2,B,b@rvce.edu.in,3B,CS,bad"):
            with self.assertRaises(ValueError):
                store.import_roster_csv(valid + row, "admin")
            self.assertFalse(store.roster)

    def test_quarantine(self):
        questions = load_questions(ROOT / "content/seed/questions.json")
        self.assertEqual(len(questions), 209)
        quarantined_ids = {"U2-IC-38", "U2-IC-39", "U5-IC-130"}
        quarantined = [q for q in questions if q.id in quarantined_ids]
        verified = [q for q in questions if q.id not in quarantined_ids]
        self.assertEqual(len(quarantined), 3)
        self.assertEqual(PracticeStore(quarantined).list_published(), [])
        self.assertEqual(len(verified), 206)
        self.assertEqual(len(PracticeStore(verified).list_published()), 206)
        for q in verified:
            if q.kind == "choice":
                is_tf = str(q.expected).strip().lower() in {"true", "false"}
                self.assertTrue(is_tf or "Options:" in q.stem, f"Missing options on {q.id}")
        self.assertTrue(grade("choice", "True", "true")["correct"])

    def test_rotation_review_and_hint_reset(self):
        s = self.store
        now = datetime.now(timezone.utc)
        s.unlock_hint("u", "U1-A", 1)
        for i in range(3):
            s.submit_attempt("u", "U1-A", "1", now=now + timedelta(minutes=i))
        self.assertEqual(s.next_question("u")["id"], "U1-B")
        self.assertEqual([a.hints_used for a in s.attempts], [1, 0, 0])
        self.assertEqual(s.review_schedule["u", "test"], (2, now + timedelta(days=2)))
        s.submit_attempt("u", "U1-A", "1", now=now + timedelta(days=2))
        self.assertEqual(s.review_schedule["u", "test"][0], 5)

    def test_exam(self):
        s = self.store
        exam = s.start_exam("u")
        with self.assertRaises(PermissionError):
            s.submit_attempt("u", "U1-A", "1")
        s.submit_exam("u", exam["exam_id"], {"U1-A": "1", "U1-B": "1"})
        self.assertGreater(s.get_mastery("u")["test"], 0)
        with self.assertRaises(ValueError):
            s.submit_exam("u", exam["exam_id"], {})
        self.assertEqual(len(s.attempts), 2)

    def test_replies_and_notation(self):
        hub = DoubtHubStore()
        title = "A' and B' data: 0100"
        self.assertEqual(sanitize_markdown(title), title)
        self.assertNotIn("data:", sanitize_markdown("[x](data:text/html,foo)"))
        t = hub.create_thread("u", "test", title, "fixture", "fixture")
        hub.create_post(t.id, "u", "more")
        self.assertEqual(t.state, "open")
        post = hub.create_post(t.id, "v", "reply")
        self.assertEqual(t.state, "answered")
        hub.verify_post(post.id)
        for user in "abc":
            hub.react(post.id, user, "off_track")
        self.assertFalse(post.collapsed)
