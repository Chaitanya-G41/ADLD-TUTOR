"""Security, authentication, RBAC, CSRF, TOTP, and audit log tests."""
import sys
import time
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages/engines-py"))

from fastapi.testclient import TestClient
from config import Settings
from main import create_app
from practice import PracticeStore
from store import InMemoryAuthStore
from totp import _totp_at


def make_test_app(tokens: dict[str, dict], admin_emails: frozenset[str] = frozenset({"admin@rvce.edu.in"})):
    settings = Settings(
        google_client_id="test-client-id",
        database_url="",
        redis_url="",
        public_origin="http://localhost:5173",
        admin_emails=admin_emails,
        cookie_secure=False,
    )
    store = InMemoryAuthStore(admin_emails=admin_emails)

    def fake_verifier(token: str, client_id: str) -> dict:
        if token not in tokens:
            from fastapi import HTTPException
            raise HTTPException(status_code=401, detail="Invalid token")
        return tokens[token]

    return (
        create_app(
            settings=settings,
            auth_store=store,
            practice_store=PracticeStore([]),
            token_verifier=fake_verifier,
        ),
        store,
    )


class AuthSecurityTests(unittest.TestCase):
    def setUp(self):
        self.tokens = {
            "student-tok": {
                "email": "student@rvce.edu.in",
                "email_verified": True,
                "hd": "rvce.edu.in",
                "name": "Junior Student",
            },
            "faculty-tok": {
                "email": "faculty@rvce.edu.in",
                "email_verified": True,
                "hd": "rvce.edu.in",
                "name": "Faculty Member",
            },
            "admin-tok": {
                "email": "admin@rvce.edu.in",
                "email_verified": True,
                "hd": "rvce.edu.in",
                "name": "Site Admin",
            },
            "wrong-domain": {
                "email": "user@gmail.com",
                "email_verified": True,
                "hd": "gmail.com",
                "name": "Outsider",
            },
            "substring-domain": {
                "email": "user@rvce.edu.in.evil.com",
                "email_verified": True,
                "hd": "rvce.edu.in",
                "name": "Spoof",
            },
            "wrong-hd": {
                "email": "user@rvce.edu.in",
                "email_verified": True,
                "hd": "other.edu",
                "name": "Wrong HD",
            },
            "unverified": {
                "email": "user@rvce.edu.in",
                "email_verified": False,
                "hd": "rvce.edu.in",
                "name": "Unverified",
            },
        }
        self.app, self.store = make_test_app(self.tokens)
        self.client = TestClient(self.app)

    def test_domain_and_claim_restrictions(self):
        self.assertEqual(self.client.post("/api/auth/google", json={"id_token": "wrong-domain"}).status_code, 403)
        self.assertEqual(self.client.post("/api/auth/google", json={"id_token": "substring-domain"}).status_code, 403)
        self.assertEqual(self.client.post("/api/auth/google", json={"id_token": "wrong-hd"}).status_code, 403)
        self.assertEqual(self.client.post("/api/auth/google", json={"id_token": "unverified"}).status_code, 401)

    def test_student_rbac_and_csrf(self):
        login = self.client.post("/api/auth/google", json={"id_token": "student-tok"})
        self.assertEqual(login.status_code, 200)
        body = login.json()
        self.assertEqual(body["user"]["role"], "student")
        csrf = body["csrf_token"]

        # Student cannot call faculty or admin routes
        self.assertEqual(self.client.get("/api/faculty/health").status_code, 403)
        self.assertEqual(self.client.get("/api/admin/allowlist").status_code, 403)

        # State-changing request without CSRF fails
        self.assertEqual(
            self.client.post("/api/auth/onboarding", json={"section": "3A"}).status_code,
            403,
        )
        # With CSRF succeeds
        ok = self.client.post(
            "/api/auth/onboarding",
            json={"section": "3A"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["section"], "3A")

    def test_admin_totp_allowlist_audit_and_deactivation(self):
        # Login as admin
        login = self.client.post("/api/auth/google", json={"id_token": "admin-tok"})
        self.assertEqual(login.status_code, 200)
        csrf = login.json()["csrf_token"]
        self.assertTrue(login.json()["user"]["needs_totp"])

        # Admin endpoints blocked until TOTP verified
        self.assertEqual(self.client.get("/api/admin/allowlist").status_code, 403)

        admin_user = self.store.users_by_email["admin@rvce.edu.in"]
        code = _totp_at(admin_user.totp_secret, int(time.time()) // 30)
        totp_res = self.client.post(
            "/api/auth/admin/totp",
            json={"code": code},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(totp_res.status_code, 200)

        # Promote faculty via allowlist and verify audit log
        add_res = self.client.post(
            "/api/admin/allowlist",
            json={"email": "faculty@rvce.edu.in", "role": "faculty"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(add_res.status_code, 200)

        audit_res = self.client.get("/api/admin/audit-log")
        self.assertEqual(audit_res.status_code, 200)
        self.assertEqual(audit_res.json()["entries"][0]["action"], "allowlist.set")

        # Faculty client logs in and accesses faculty endpoint
        faculty_client = TestClient(self.app)
        fac_login = faculty_client.post("/api/auth/google", json={"id_token": "faculty-tok"})
        self.assertEqual(fac_login.json()["user"]["role"], "faculty")
        self.assertEqual(faculty_client.get("/api/faculty/health").status_code, 200)

        # Admin deactivates faculty -> faculty immediately loses access
        fac_id = fac_login.json()["user"]["id"]
        deact = self.client.post(
            f"/api/admin/users/{fac_id}/deactivate",
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(deact.status_code, 200)
        self.assertEqual(faculty_client.get("/api/faculty/health").status_code, 401)
        self.assertEqual(
            faculty_client.post("/api/auth/google", json={"id_token": "faculty-tok"}).status_code,
            403,
        )


if __name__ == "__main__":
    unittest.main()
