"""Phase 4 tests: class insights, section scoping, CO attainment CSV, roster import, flags, and DPDP export/delete."""
import sys
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages/engines-py"))

from fastapi.testclient import TestClient
from content import Question
from test_auth import make_test_app, register_via_otp


class Phase4Tests(unittest.TestCase):
    def setUp(self):
        self.app, self.store = make_test_app()
        self.store.allowlist["fac@rvce.edu.in"] = "faculty"
        self.store.faculty_sections["fac@rvce.edu.in"] = {"3A"}

        self.admin = TestClient(self.app)
        self.admin_csrf = register_via_otp(self.admin, "admin@rvce.edu.in", "Admin")["csrf_token"]

        # Seed a published CO2 question
        self.app.state.practice_store.upsert_question(
            Question(
                id="U2-MUX-1",
                topic="Multiplexers",
                stem="Select line count for 8:1 mux?",
                kind="numeric",
                expected="3",
                difficulty=1,
                co="CO2",
                hints=["h1", "h2", "h3", "h4"],
                status="published",
            )
        )

    def test_roster_import_auto_assigns_section(self):
        csv_text = (
            "usn,name,email,section,branch,semester\n"
            "1RV24CS001,Student 3A,s3a@rvce.edu.in,3A,CS,3\n"
            "1RV24CS002,Student 3B,s3b@rvce.edu.in,3B,CS,3\n"
        )
        res = self.admin.post(
            "/api/admin/roster/import-csv",
            json={"csv_text": csv_text},
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["imported"], 2)

        c3a = TestClient(self.app)
        login_3a = register_via_otp(c3a, "s3a@rvce.edu.in", "Student 3A")
        self.assertEqual(login_3a["user"]["section"], "3A")
        self.assertFalse(login_3a["user"]["needs_onboarding"])

    def test_insights_section_scoping_co_attainment_and_dpdp(self):
        # Import roster and log in both students
        self.admin.post(
            "/api/admin/roster/import-csv",
            json={
                "csv_text": (
                    "usn,name,email,section,branch,semester\n"
                    "1RV24CS001,Student 3A,s3a@rvce.edu.in,3A,CS,3\n"
                    "1RV24CS002,Student 3B,s3b@rvce.edu.in,3B,CS,3\n"
                )
            },
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        c3a = TestClient(self.app)
        l3a = register_via_otp(c3a, "s3a@rvce.edu.in", "Student 3A")
        c3b = TestClient(self.app)
        l3b = register_via_otp(c3b, "s3b@rvce.edu.in", "Student 3B")

        # 3A student gets it wrong, 3B gets it right
        c3a.post(
            "/api/practice/attempts",
            json={"question_id": "U2-MUX-1", "answer": "2"},
            headers={"X-CSRF-Token": l3a["csrf_token"]},
        )
        c3b.post(
            "/api/practice/attempts",
            json={"question_id": "U2-MUX-1", "answer": "3"},
            headers={"X-CSRF-Token": l3b["csrf_token"]},
        )
        # 3A student posts one anonymous thread (must be excluded from named drill-down)
        c3a.post(
            "/api/doubts/threads",
            json={
                "topic": "Multiplexers",
                "title": "Secret doubt",
                "what_i_tried": "Tried 2",
                "where_stuck": "Formula",
                "is_anonymous": True,
            },
            headers={"X-CSRF-Token": l3a["csrf_token"]},
        )

        fac = TestClient(self.app)
        register_via_otp(fac, "fac@rvce.edu.in", "Prof A")

        for path in ("insights", "co-attainment", "co-attainment.csv"):
            self.assertEqual(fac.get(f"/api/faculty/{path}?section=3B").status_code, 403)
        # Class insights + misconception heatmap
        ins = fac.get("/api/faculty/insights?section=3A").json()
        self.assertEqual(ins["weakest_topics"][0]["accuracy"], 0.0)
        self.assertEqual(ins["misconception_heatmap"][0]["error_category"], "value_mismatch")

        # Named drill-down works for 3A and excludes anonymous thread
        drill_3a = fac.get(f"/api/faculty/insights/students/{l3a['user']['id']}").json()
        self.assertEqual(drill_3a["named_threads"], [])

        # Faculty cannot drill down into 3B student
        self.assertEqual(
            fac.get(f"/api/faculty/insights/students/{l3b['user']['id']}").status_code,
            403,
        )

        # CO attainment CSV export
        csv_res = fac.get("/api/faculty/co-attainment.csv")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("CO2,1,0.0", csv_res.text)
        self.assertNotIn("CO2,2,50.0", csv_res.text)
        csv_res = self.admin.get("/api/faculty/co-attainment.csv")
        self.assertEqual(csv_res.status_code, 200)
        self.assertIn("CO2,2,50.0", csv_res.text)

        # Feature flags
        flag_res = self.admin.post(
            "/api/admin/feature-flags",
            json={"key": "exam_week_mode", "enabled": True},
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        self.assertTrue(flag_res.json()["flags"]["exam_week_mode"])

        # DPDP export & account deletion
        exp = c3a.get("/api/account/export")
        self.assertEqual(exp.status_code, 200)
        self.assertEqual(len(exp.json()["attempts"]), 1)

        del_res = c3a.delete("/api/account", headers={"X-CSRF-Token": l3a["csrf_token"]})
        self.assertEqual(del_res.status_code, 200)
        self.assertEqual(c3a.get("/api/auth/me").status_code, 401)


if __name__ == "__main__":
    unittest.main()
