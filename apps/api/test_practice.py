"""Phase 2 tests: grading, hint ladder gating, IDOR protection, mastery, spaced repetition, exam mode, and faculty CRUD."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages/engines-py"))

from fastapi.testclient import TestClient
from test_auth import make_test_app


class PracticePhase2Tests(unittest.TestCase):
    def setUp(self):
        self.tokens = {
            "student-a": {
                "email": "studenta@rvce.edu.in",
                "email_verified": True,
                "hd": "rvce.edu.in",
                "name": "Student A",
            },
            "student-b": {
                "email": "studentb@rvce.edu.in",
                "email_verified": True,
                "hd": "rvce.edu.in",
                "name": "Student B",
            },
            "faculty-tok": {
                "email": "faculty@rvce.edu.in",
                "email_verified": True,
                "hd": "rvce.edu.in",
                "name": "Faculty",
            },
        }
        self.app, self.store = make_test_app(self.tokens)
        self.store.allowlist["faculty@rvce.edu.in"] = "faculty"

        self.faculty = TestClient(self.app)
        fac_login = self.faculty.post("/api/auth/google", json={"id_token": "faculty-tok"})
        self.fac_csrf = fac_login.json()["csrf_token"]

        self.student_a = TestClient(self.app)
        a_login = self.student_a.post("/api/auth/google", json={"id_token": "student-a"})
        self.a_csrf = a_login.json()["csrf_token"]

        self.student_b = TestClient(self.app)
        b_login = self.student_b.post("/api/auth/google", json={"id_token": "student-b"})
        self.b_csrf = b_login.json()["csrf_token"]

        # Seed a draft question via faculty endpoint, then publish it
        q_payload = {
            "id": "U2-RING-1",
            "topic": "Ring and Johnson counters",
            "stem": "What is Q after 1 right-shift clock from 1000 in a 4-bit ring counter?",
            "kind": "binary",
            "expected": "0100",
            "difficulty": 2,
            "co": "CO2",
            "hints": [
                "Think about which bit feeds back to Q3.",
                "In right-shift ring mode, Q0 wraps around to Q3.",
                "1000 shifted right by 1 gives 0100.",
                "Full solution: Q3<-Q0(0), Q2<-1, Q1<-0, Q0<-0 => 0100.",
            ],
            "status": "draft",
            "ai_generated": True,
        }
        self.assertEqual(
            self.faculty.post(
                "/api/faculty/questions",
                json=q_payload,
                headers={"X-CSRF-Token": self.fac_csrf},
            ).status_code,
            200,
        )
        # Draft question is hidden from students
        visible_ids = [q["id"] for q in self.student_a.get("/api/practice/questions").json()]
        self.assertNotIn("U2-RING-1", visible_ids)

        pub = self.faculty.post(
            "/api/faculty/questions/U2-RING-1/publish",
            json={"clear_ai_flag": True},
            headers={"X-CSRF-Token": self.fac_csrf},
        )
        self.assertEqual(pub.status_code, 200)
        self.assertEqual(pub.json()["status"], "published")
        self.assertFalse(pub.json()["ai_generated"])

    def test_student_cannot_access_faculty_question_crud(self):
        res = self.student_a.get("/api/faculty/questions")
        self.assertEqual(res.status_code, 403)

    def test_hint_ladder_gating_escalation_and_idor(self):
        # Student cannot view Level 4 before 2 real attempts + Level 3 viewed
        res_l4 = self.student_a.post(
            "/api/practice/questions/U2-RING-1/hints/4",
            headers={"X-CSRF-Token": self.a_csrf},
        )
        self.assertEqual(res_l4.status_code, 403)

        # Make 2 wrong attempts and view Level 3 -> triggers Doubt Hub escalation
        for _ in range(2):
            att = self.student_a.post(
                "/api/practice/attempts",
                json={"question_id": "U2-RING-1", "answer": "0010"},
                headers={"X-CSRF-Token": self.a_csrf},
            )
            self.assertEqual(att.status_code, 200)
            self.assertFalse(att.json()["correct"])

        for level, status in [(3, 403), (2, 403), (1, 200), (2, 200)]:
            hint = self.student_a.post(
                f"/api/practice/questions/U2-RING-1/hints/{level}",
                headers={"X-CSRF-Token": self.a_csrf},
            )
            self.assertEqual(hint.status_code, status)
        res_l3 = self.student_a.post(
            "/api/practice/questions/U2-RING-1/hints/3",
            headers={"X-CSRF-Token": self.a_csrf},
        )
        self.assertEqual(res_l3.status_code, 200)
        self.assertTrue(res_l3.json()["escalate_to_doubt_hub"])

        # Now Level 4 unlocks
        res_l4_ok = self.student_a.post(
            "/api/practice/questions/U2-RING-1/hints/4",
            headers={"X-CSRF-Token": self.a_csrf},
        )
        self.assertEqual(res_l4_ok.status_code, 200)

        # IDOR check: Student B sees 0 attempts, not Student A's attempts
        b_attempts = self.student_b.get("/api/practice/attempts")
        self.assertEqual(b_attempts.status_code, 200)
        self.assertEqual(b_attempts.json()["attempts"], [])

        # Correct attempt updates mastery
        ok_att = self.student_a.post(
            "/api/practice/attempts",
            json={"question_id": "U2-RING-1", "answer": "0100"},
            headers={"X-CSRF-Token": self.a_csrf},
        )
        self.assertTrue(ok_att.json()["correct"])
        self.assertGreater(ok_att.json()["mastery"], 0)

    def test_exam_mode_blocks_hints_and_grades_mistakes(self):
        exam = self.student_a.post(
            "/api/practice/exam/start",
            json={"duration_minutes": 15, "limit": 5},
            headers={"X-CSRF-Token": self.a_csrf},
        )
        self.assertEqual(exam.status_code, 200)
        exam_id = exam.json()["exam_id"]

        # Hints disabled while exam is active
        hint_res = self.student_a.post(
            "/api/practice/questions/U2-RING-1/hints/1",
            headers={"X-CSRF-Token": self.a_csrf},
        )
        self.assertEqual(hint_res.status_code, 403)

        submit = self.student_a.post(
            f"/api/practice/exam/{exam_id}/submit",
            json={"answers": {"U2-RING-1": "0001"}},
            headers={"X-CSRF-Token": self.a_csrf},
        )
        self.assertEqual(submit.status_code, 200)
        self.assertEqual(submit.json()["score"], 0.0)
        self.assertEqual(len(submit.json()["mistakes"]), 1)

    def test_manual_cpu_check(self):
        url = "/api/practice/check/cpu"
        data = {"spec": {"source": "MOV #D, R4\nSUB R4,R1,R3"},
                "answer": {f"R{i}": "D" if i in (3, 4) else "0" for i in range(8)}}
        headers = {"X-CSRF-Token": self.a_csrf}
        self.assertEqual(self.student_a.post(url, json=data).status_code, 403)
        self.assertTrue(self.student_a.post(url, json=data, headers=headers).json()["correct"])
        data["answer"]["R3"] = "0"
        self.assertFalse(self.student_a.post(url, json=data, headers=headers).json()["correct"])
        data["answer"] = {}
        self.assertEqual(self.student_a.post(url, json=data, headers=headers).status_code, 422)

    def test_csv_bulk_import(self):
        csv_body = (
            "id,topic,stem,kind,expected,difficulty,co,hint1,hint2,hint3,hint4,ai_generated\n"
            "U1-ADD-1,Signed arithmetic,Add +3 and +2 in 4-bit two's complement,binary,0101,1,CO1,h1,h2,h3,h4,false\n"
        )
        res = self.faculty.post(
            "/api/faculty/questions/import-csv",
            json={"csv_text": csv_body},
            headers={"X-CSRF-Token": self.fac_csrf},
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["ids"], ["U1-ADD-1"])


if __name__ == "__main__":
    unittest.main()
