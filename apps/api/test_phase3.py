"""Phase 3 tests: Doubt Hub, XSS, moderation, anonymity, AI Tutor guardrails, and Pre-Lab Passports."""
import sys
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages/engines-py"))

from fastapi.testclient import TestClient
from content import Question
from test_auth import make_test_app, register_via_otp


class Phase3Tests(unittest.TestCase):
    def setUp(self):
        self.app, self.store = make_test_app()
        self.store.allowlist["ta@rvce.edu.in"] = "ta"

        self.c1 = TestClient(self.app)
        self.csrf1 = register_via_otp(self.c1, "s1@rvce.edu.in", "Student One")["csrf_token"]
        self.c2 = TestClient(self.app)
        self.csrf2 = register_via_otp(self.c2, "s2@rvce.edu.in", "Student Two")["csrf_token"]
        self.c3 = TestClient(self.app)
        self.csrf3 = register_via_otp(self.c3, "s3@rvce.edu.in", "Student Three")["csrf_token"]
        self.ta = TestClient(self.app)
        self.ta_csrf = register_via_otp(self.ta, "ta@rvce.edu.in", "Senior TA")["csrf_token"]

        self.admin = TestClient(self.app)
        self.admin_csrf = register_via_otp(self.admin, "admin@rvce.edu.in", "Admin")["csrf_token"]

    def test_doubt_hub_xss_anonymity_moderation_and_reveal(self):
        # Anonymous thread with XSS payload
        res = self.c1.post(
            "/api/doubts/threads",
            json={
                "topic": "Ring and Johnson counters",
                "title": "Why does <script>alert(1)</script> shift right?",
                "what_i_tried": "Checked [bad](javascript:alert(1))",
                "where_stuck": "Q0 to Q3 feedback",
                "is_anonymous": True,
                "simulator_snapshot": {"mode": "ring", "Q": "1000"},
            },
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertEqual(res.status_code, 200)
        thread = res.json()
        feed = self.ta.get("/api/doubts/threads").json()["threads"]
        self.assertEqual(feed[0]["author"], "Anonymous junior")
        self.assertNotIn("author_id", feed[0])
        self.assertEqual(thread["author"], "Anonymous junior")
        self.assertNotIn("<script>", thread["title"])
        self.assertNotIn("javascript:", thread["what_i_tried"])

        # TA posts a reply -> Student 1 receives notification
        post_res = self.ta.post(
            f"/api/doubts/threads/{thread['id']}/posts",
            json={"body": "Q0 wraps to Q3 on the rising clock edge."},
            headers={"X-CSRF-Token": self.ta_csrf},
        )
        self.assertEqual(post_res.status_code, 200)
        post_id = post_res.json()["id"]

        notifs = self.c1.get("/api/notifications").json()["notifications"]
        self.assertEqual(len(notifs), 1)
        self.assertEqual(notifs[0]["kind"], "thread_reply")

        # 3 distinct off_track flags collapse the post and add to moderation queue
        for client, csrf in ((self.c1, self.csrf1), (self.c2, self.csrf2), (self.c3, self.csrf3)):
            r = client.post(
                f"/api/doubts/posts/{post_id}/react",
                json={"kind": "off_track"},
                headers={"X-CSRF-Token": csrf},
            )
            self.assertEqual(r.status_code, 200)

        queue = self.ta.get("/api/moderation/queue").json()["items"]
        self.assertEqual(len(queue), 1)
        self.assertTrue(queue[0]["collapsed"])

        # TA restores post with written reason (audited)
        restored = self.ta.post(
            f"/api/moderation/posts/{post_id}",
            json={"action": "restore", "reason": "Valid explanation, false flags"},
            headers={"X-CSRF-Token": self.ta_csrf},
        )
        self.assertEqual(restored.status_code, 200)
        self.assertFalse(restored.json()["collapsed"])

        # TA cannot reveal anonymous author (403); Admin can with reason (audited)
        self.assertEqual(
            self.ta.post(
                "/api/admin/doubts/reveal",
                json={"target_type": "thread", "target_id": thread["id"], "reason": "curious"},
                headers={"X-CSRF-Token": self.ta_csrf},
            ).status_code,
            403,
        )
        reveal = self.admin.post(
            "/api/admin/doubts/reveal",
            json={"target_type": "thread", "target_id": thread["id"], "reason": "Malpractice investigation"},
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        self.assertEqual(reveal.status_code, 200)
        self.assertEqual(reveal.json()["author_email"], "s1@rvce.edu.in")

    def test_ai_tutor_guardrails_and_kill_switch(self):
        # Seed a published question and a knowledge chunk
        q = Question(
            id="U2-RING-Q",
            topic="Ring and Johnson counters",
            stem="Next state after 1000?",
            kind="binary",
            expected="0100",
            difficulty=1,
            co="CO2",
            hints=["h1", "h2", "h3", "h4"],
            status="published",
        )
        self.app.state.practice_store.upsert_question(q)
        self.app.state.tutor_store.add_chunk(
            "Ring and Johnson counters",
            "lesson:U2",
            "In a 4-bit ring counter, Q0 feeds back into Q3 on each clock edge.",
        )
        self.app.state.tutor_store.llm_provider = lambda ctx: "The feedback shifts Q0 to Q3, giving 0100."

        # Before hint level 4, answer '0100' is redacted
        ask = self.c1.post(
            "/api/tutor/ask",
            json={
                "topic": "Ring and Johnson counters",
                "prompt": "How does Q0 feed back into Q3 in a ring counter?",
                "question_id": "U2-RING-Q",
                "hint_level": 1,
            },
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertEqual(ask.status_code, 200)
        body = ask.json()
        self.assertEqual(body["mode"], "llm")
        self.assertTrue(body["ai_generated"])
        self.assertNotIn("0100", body["reply"])

        forged = self.c1.post(
            "/api/tutor/ask",
            json={"topic": q.topic, "prompt": "How does Q0 feed back into Q3 in a ring counter?",
                  "question_id": q.id, "hint_level": 4},
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertEqual(forged.status_code, 200)
        self.assertNotIn("0100", forged.json()["reply"])

        # Admin kill switch forces retrieval-only mode
        ks = self.admin.post(
            "/api/admin/tutor/kill-switch",
            json={"enabled": True},
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        self.assertEqual(ks.status_code, 200)

        ask2 = self.c1.post(
            "/api/tutor/ask",
            json={
                "topic": "Ring and Johnson counters",
                "prompt": "How does Q0 feed back into Q3 in a ring counter?",
            },
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertEqual(ask2.json()["mode"], "retrieval_only")
        self.assertFalse(ask2.json()["ai_generated"])

        # Low-confidence query escalates to Doubt Hub
        low = self.c1.post(
            "/api/tutor/ask",
            json={"topic": "Cache mapping", "prompt": "completely unrelated quantum xyz"},
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertTrue(low.json()["escalate_to_doubt_hub"])

    def test_materials(self):
        import json
        from tempfile import TemporaryDirectory
        from unittest.mock import patch
        from urllib.parse import quote
        meta = {"unit": 2, "title": "fixture", "description": "test", "attested": False}
        with TemporaryDirectory() as directory, patch.dict("os.environ", {"MATERIALS_DIR": directory}):
            def send(data=b"%PDF-1.7"):
                return self.ta.post("/api/materials", content=data, headers={
                    "X-Material": quote(json.dumps(meta)), "X-CSRF-Token": self.ta_csrf,
                    "Content-Type": "application/pdf"})
            self.assertEqual(send().status_code, 422)
            meta["attested"] = True
            self.assertEqual(send(b"other").status_code, 415)
            self.assertEqual(send(b"x" * (10 * 1024 * 1024 + 1)).status_code, 413)
            key = send().json()["id"]
            url = "/api/materials/" + key
            self.assertEqual(self.c1.get(url).status_code, 404)
            self.assertEqual(self.ta.post(url + "/approve", headers={"X-CSRF-Token": self.ta_csrf}).status_code, 403)
            headers = {"X-CSRF-Token": self.admin_csrf}
            self.admin.post(url + "/approve", headers=headers).raise_for_status()
            self.assertEqual(self.c1.get(url).content, b"%PDF-1.7")
            self.admin.delete(url, headers=headers).raise_for_status()
            self.assertEqual(self.c1.get(url).status_code, 404)
            self.assertEqual([a.action for a in self.store.audit_log if a.target_id == key],
                             ["material.upload", "material.approve", "material.remove"])
            meta["url"] = "http://example.org"
            self.assertEqual(send().status_code, 422)
            meta["url"] = "https://example.org"
            self.assertEqual(send().json()["status"], "pending")

    def test_role_overview(self):
        self.assertIn("health", self.admin.get("/api/overview").json())
        self.assertIn("queues", self.ta.get("/api/overview").json())
        topic = "U2-ADDERS"
        for step in ("learn", "learned", "try"):
            self.c1.post(f"/api/learning/{topic}/{step}",
                         headers={"X-CSRF-Token": self.csrf1}).raise_for_status()
        summary = self.c1.get("/api/overview").json()
        self.assertEqual(summary["status"][topic], "Learned")
        self.assertEqual(summary["resume"], {"id": "last", "topic": topic, "step": "try"})
        self.assertEqual(self.c2.get("/api/overview").json()["status"][topic], "Not started")

    def test_mapped_video_visibility(self):
        import videos
        feed = f"""<feed><channelId>{videos.SOURCE['channel_id']}</channelId>
            <entry><videoId>abcdefghijk</videoId><title>Test fixture</title></entry></feed>"""
        records = self.app.state.course_records
        self.assertEqual(videos.import_feed(records, feed.encode()), 1)
        self.assertEqual(self.c1.get("/api/videos").json()["items"], [])
        self.assertEqual(self.c1.get("/api/faculty/videos").status_code, 403)
        topics = list(videos.TOPICS)[:2]
        route = "/api/faculty/videos/abcdefghijk"
        headers = {"X-CSRF-Token": self.ta_csrf}
        self.assertEqual(self.ta.patch(route, json={"status": "published"}, headers=headers).status_code, 422)
        data = {"assignedTopicIds": topics, "status": "published",
                "chapters": [{"seconds": 75, "label": "fixture"}]}
        self.assertEqual(self.ta.patch(route, json=data, headers=headers).status_code, 200)
        self.assertEqual(videos.import_feed(records, feed.encode()), 0)
        for topic in topics:
            items = self.c1.get("/api/videos", params={"topic": topic}).json()["items"]
            self.assertEqual(items[0]["chapters"][0]["time"], "01:15")
        self.ta.patch(route, json={"status": "rejected"}, headers=headers).raise_for_status()
        self.assertEqual(self.c1.get("/api/videos").json()["items"], [])

        manual = self.ta.post(
            "/api/faculty/videos",
            json={
                "urlOrId": "https://youtu.be/dQw4w9WgXcQ",
                "title": "Manual Shift Register Lecture",
                "assignedTopicIds": [topics[0]],
                "publish": True,
            },
            headers=headers,
        )
        self.assertEqual(manual.status_code, 200)
        self.assertEqual(manual.json()["id"], "dQw4w9WgXcQ")
        self.assertEqual(manual.json()["status"], "published")
        self.assertEqual(len(self.c1.get("/api/videos", params={"topic": topics[0]}).json()["items"]), 1)
        dup = self.ta.post(
            "/api/faculty/videos",
            json={"urlOrId": "dQw4w9WgXcQ", "title": "Duplicate"},
            headers=headers,
        )
        self.assertEqual(dup.status_code, 409)

    def test_prelab_passport_and_faculty_readiness(self):
        sub = self.c1.post(
            "/api/lab/prelab/1",
            json={
                "pin_answers": {"7483_vcc": "5", "7483_gnd": "12"},
                "truth_table": [{"a": "0001", "b": "0010", "sum": "0011"}],
                "sketch_ref": "exp1-sketch.png",
            },
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertEqual(sub.status_code, 200)
        self.assertTrue(sub.json()["ready"])

        # IDOR check: student 2 cannot read student 1's prelab
        self.assertEqual(self.c2.get("/api/lab/prelab/1").status_code, 404)
        # Student cannot view class readiness
        self.assertEqual(self.c1.get("/api/faculty/lab/prelab/1").status_code, 403)

    def test_announcement_notifications_and_utc_timestamps(self):
        # Publish two announcements (one naive legacy UTC, one explicit Z) + one future scheduled
        pub1 = self.admin.post(
            "/api/announcements",
            json={
                "id": "ann-live-1",
                "title": "Lab 4 Schedule",
                "message": "Bring lab observation notebooks.",
                "status": "published",
                "publishAt": "2026-12-28T07:08",
            },
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        self.assertEqual(pub1.status_code, 200)
        self.assertIn("+00:00", pub1.json()["publishAt"])

        pub2 = self.admin.post(
            "/api/announcements",
            json={
                "id": "ann-live-2",
                "title": "Quiz Reminder",
                "message": "Unit 2 quiz opens at 5 PM IST.",
                "status": "published",
                "publishAt": "2026-12-28T07:40:00Z",
            },
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        self.assertEqual(pub2.status_code, 200)

        future = self.admin.post(
            "/api/announcements",
            json={
                "id": "ann-future",
                "title": "Future Notice",
                "message": "Should stay hidden until publishAt.",
                "status": "scheduled",
                "publishAt": "2099-01-01T00:00:00Z",
            },
            headers={"X-CSRF-Token": self.admin_csrf},
        )
        self.assertEqual(future.status_code, 200)

        # Student sees only live announcements in bell notifications, newest first, unread
        notifs = self.c1.get("/api/notifications").json()["notifications"]
        ann_notifs = [n for n in notifs if n["kind"] == "announcement"]
        self.assertEqual([n["target_id"] for n in ann_notifs], ["ann-live-2", "ann-live-1"])
        self.assertTrue(all(not n["read"] for n in ann_notifs))
        self.assertTrue(all(n["target_route"] == "/announcements" for n in ann_notifs))

        # Mark one announcement notification read -> reflects in both /api/notifications and /api/announcements
        mark1 = self.c1.post(
            "/api/notifications/ann:ann-live-1/read",
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertEqual(mark1.status_code, 200)

        anns = self.c1.get("/api/announcements").json()["items"]
        self.assertEqual([a["id"] for a in anns], ["ann-live-2", "ann-live-1"])
        by_id = {a["id"]: a for a in anns}
        self.assertTrue(by_id["ann-live-1"]["readByMe"])
        self.assertFalse(by_id["ann-live-2"]["readByMe"])

        # Mark all read -> marks ann-live-2 read as well
        mark_all = self.c1.post(
            "/api/notifications/read-all",
            headers={"X-CSRF-Token": self.csrf1},
        )
        self.assertEqual(mark_all.status_code, 200)
        notifs_after = self.c1.get("/api/notifications").json()["notifications"]
        self.assertTrue(all(n["read"] for n in notifs_after))


if __name__ == "__main__":
    unittest.main()
