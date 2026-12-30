"""Security, Email + Password + Email OTP auth, RBAC, CSRF, and audit log tests."""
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


def make_test_app(
    tokens: dict | None = None,
    admin_emails: frozenset[str] = frozenset({"admin@rvce.edu.in"}),
    admin_require_totp: bool = False,
    owner_admin_email: str | None = None,
):
    del tokens  # Kept optional only for backward compatibility of helper signature.
    resolved_owner = (
        owner_admin_email
        if owner_admin_email is not None
        else next(iter(sorted(admin_emails)), "asnemitha.cd25@rvce.edu.in")
    )
    settings = Settings(
        database_url="",
        redis_url="",
        public_origin="http://localhost:5173",
        admin_emails=admin_emails,
        cookie_secure=False,
        admin_require_totp=admin_require_totp,
        owner_admin_email=resolved_owner,
    )
    store = InMemoryAuthStore(admin_emails=admin_emails)
    sent_otps: dict[tuple[str, str], str] = {}

    def fake_otp_sender(email: str, code: str, purpose: str, _cfg: Settings) -> dict[str, str]:
        sent_otps[(email.lower(), purpose)] = code
        return {"delivered": "console"}

    app = create_app(
        settings=settings,
        auth_store=store,
        otp_sender=fake_otp_sender,
        practice_store=PracticeStore([]),
    )
    app.state.test_sent_otps = sent_otps
    return app, store


def register_via_otp(
    client: TestClient,
    email: str,
    name: str,
    password: str = "RvcePass123!",
):
    otp_req = client.post("/api/auth/otp/request", json={"email": email, "purpose": "register"})
    assert otp_req.status_code == 200, otp_req.text
    code = client.app.state.test_sent_otps[(email.lower(), "register")]
    res = client.post(
        "/api/auth/register",
        json={
            "email": email,
            "name": name,
            "otp": code,
            "password": password,
            "dpdp_accepted": True,
        },
    )
    assert res.status_code == 200, res.text
    return res.json()


class AuthSecurityTests(unittest.TestCase):
    def setUp(self):
        self.app, self.store = make_test_app()
        self.client = TestClient(self.app)

    def test_domain_otp_and_password_restrictions(self):
        for bad_email in ("user@gmail.com", "user@rvce.edu.in.evil.com"):
            self.assertEqual(
                self.client.post("/api/auth/otp/request", json={"email": bad_email, "purpose": "register"}).status_code,
                403,
            )
            self.assertEqual(
                self.client.post("/api/auth/login", json={"email": bad_email, "password": "Password123!"}).status_code,
                403,
            )

        # Request OTP for valid RVCE email, test wrong OTP + lockout + weak password
        self.assertEqual(
            self.client.post("/api/auth/otp/request", json={"email": "student@rvce.edu.in", "purpose": "register"}).status_code,
            200,
        )
        # Weak password rejected
        self.assertEqual(
            self.client.post(
                "/api/auth/register",
                json={
                    "email": "student@rvce.edu.in",
                    "name": "Junior",
                    "otp": self.app.state.test_sent_otps[("student@rvce.edu.in", "register")],
                    "password": "short",
                    "dpdp_accepted": True,
                },
            ).status_code,
            422,
        )
        # 5 wrong OTP attempts exhaust challenge even if real OTP entered afterwards
        for _ in range(5):
            r = self.client.post(
                "/api/auth/register",
                json={
                    "email": "student@rvce.edu.in",
                    "name": "Junior",
                    "otp": "000000",
                    "password": "RvcePassword123!",
                    "dpdp_accepted": True,
                },
            )
            self.assertEqual(r.status_code, 401)
        real_code = self.app.state.test_sent_otps[("student@rvce.edu.in", "register")]
        self.assertEqual(
            self.client.post(
                "/api/auth/register",
                json={
                    "email": "student@rvce.edu.in",
                    "name": "Junior",
                    "otp": real_code,
                    "password": "RvcePassword123!",
                    "dpdp_accepted": True,
                },
            ).status_code,
            401,
        )

    def test_student_rbac_and_csrf(self):
        body = register_via_otp(self.client, "student@rvce.edu.in", "Junior Student")
        self.assertEqual(body["user"]["role"], "student")
        csrf = body["csrf_token"]

        # Wrong password rejected on login
        other = TestClient(self.app)
        self.assertEqual(
            other.post("/api/auth/login", json={"email": "student@rvce.edu.in", "password": "WrongPassword!"}).status_code,
            401,
        )
        # Valid password login succeeds
        ok_login = other.post("/api/auth/login", json={"email": "student@rvce.edu.in", "password": "RvcePass123!"})
        self.assertEqual(ok_login.status_code, 200)

        # Student cannot call faculty or admin routes
        self.assertEqual(self.client.get("/api/faculty/health").status_code, 403)
        self.assertEqual(self.client.get("/api/admin/allowlist").status_code, 403)

        # State-changing request without CSRF fails
        self.assertEqual(
            self.client.post("/api/auth/onboarding", json={"section": "CD"}).status_code,
            403,
        )
        ok = self.client.post(
            "/api/auth/onboarding",
            json={"section": "CD"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(ok.status_code, 200)
        self.assertEqual(ok.json()["section"], "CD")

    def test_admin_allowlist_password_reset_and_deactivation(self):
        # Register admin (Option 2: password + Email OTP at setup, no Authenticator app required on login)
        admin_body = register_via_otp(self.client, "admin@rvce.edu.in", "Site Admin")
        csrf = admin_body["csrf_token"]
        self.assertFalse(admin_body["user"]["needs_totp"])
        self.assertEqual(self.client.get("/api/admin/allowlist").status_code, 200)

        # Student registers first, then Admin promotes them to faculty
        faculty_client = TestClient(self.app)
        fac_reg = register_via_otp(faculty_client, "faculty@rvce.edu.in", "Faculty Member")
        self.assertEqual(fac_reg["user"]["role"], "student")
        self.assertEqual(faculty_client.get("/api/faculty/health").status_code, 403)

        add_res = self.client.post(
            "/api/admin/allowlist",
            json={"email": "faculty@rvce.edu.in", "role": "faculty"},
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(add_res.status_code, 200)
        self.assertEqual(faculty_client.get("/api/faculty/health").status_code, 200)

        audit_res = self.client.get("/api/admin/audit-log")
        self.assertEqual(audit_res.status_code, 200)
        self.assertIn("allowlist.set", [e["action"] for e in audit_res.json()["entries"]])

        # Faculty resets password via Email OTP
        reset_req = faculty_client.post("/api/auth/otp/request", json={"email": "faculty@rvce.edu.in", "purpose": "reset"})
        self.assertEqual(reset_req.status_code, 200)
        reset_code = self.app.state.test_sent_otps[("faculty@rvce.edu.in", "reset")]
        reset_res = faculty_client.post(
            "/api/auth/password/reset",
            json={"email": "faculty@rvce.edu.in", "otp": reset_code, "new_password": "NewFacultyPass!99"},
        )
        self.assertEqual(reset_res.status_code, 200)
        self.assertEqual(
            TestClient(self.app).post("/api/auth/login", json={"email": "faculty@rvce.edu.in", "password": "RvcePass123!"}).status_code,
            401,
        )
        self.assertEqual(
            TestClient(self.app).post("/api/auth/login", json={"email": "faculty@rvce.edu.in", "password": "NewFacultyPass!99"}).status_code,
            200,
        )

        # Admin deactivates faculty -> faculty immediately loses access
        fac_id = fac_reg["user"]["id"]
        deact = self.client.post(
            f"/api/admin/users/{fac_id}/deactivate",
            headers={"X-CSRF-Token": csrf},
        )
        self.assertEqual(deact.status_code, 200)
        self.assertEqual(faculty_client.get("/api/faculty/health").status_code, 401)
        self.assertEqual(
            faculty_client.post("/api/auth/login", json={"email": "faculty@rvce.edu.in", "password": "NewFacultyPass!99"}).status_code,
            403,
        )

    def test_optional_admin_totp_flag(self):
        app, store = make_test_app(admin_require_totp=True)
        client = TestClient(app)
        body = register_via_otp(client, "admin@rvce.edu.in", "Strict Admin")
        self.assertTrue(body["user"]["needs_totp"])
        self.assertEqual(client.get("/api/admin/allowlist").status_code, 403)
        admin_user = store.users_by_email["admin@rvce.edu.in"]
        code = _totp_at(admin_user.totp_secret, int(time.time()) // 30)
        self.assertEqual(
            client.post("/api/auth/admin/totp", json={"code": code}, headers={"X-CSRF-Token": body["csrf_token"]}).status_code,
            200,
        )
        self.assertEqual(client.get("/api/admin/allowlist").status_code, 200)

    def test_https_otp_delivery(self):
        from unittest.mock import MagicMock, patch
        from password_otp import send_otp_email

        mock_resp = MagicMock(status_code=200)
        mock_resp.json.return_value = {"ok": True}
        with patch("password_otp.requests.post", return_value=mock_resp) as post:
            cfg = Settings(
                database_url="",
                redis_url="",
                public_origin="https://adld-tutor.vercel.app",
                admin_emails=frozenset(),
                cookie_secure=True,
                email_webhook_url="https://script.google.com/macros/s/test/exec",
                email_webhook_secret="sec",
            )
            self.assertEqual(send_otp_email("u@rvce.edu.in", "123456", "register", cfg)["delivered"], "webhook")
            self.assertEqual(post.call_args.kwargs["json"]["secret"], "sec")

            cfg_brevo = Settings(
                database_url="",
                redis_url="",
                public_origin="https://adld-tutor.vercel.app",
                admin_emails=frozenset(),
                cookie_secure=True,
                brevo_api_key="xkeysib-test",
                smtp_from="ADLD Tutor <test@gmail.com>",
            )
            self.assertEqual(send_otp_email("u@rvce.edu.in", "123456", "reset", cfg_brevo)["delivered"], "brevo")

    def test_only_owner_admin_can_access_admin_console_and_allowlist(self):
        owner_email = "asnemitha.cd25@rvce.edu.in"
        other_admin_email = "other.admin@rvce.edu.in"
        app, _ = make_test_app(
            admin_emails=frozenset({owner_email, other_admin_email}),
            owner_admin_email=owner_email,
        )
        owner_client = TestClient(app)
        owner_reg = register_via_otp(owner_client, owner_email, "Owner Admin")
        owner_csrf = owner_reg["csrf_token"]

        other_client = TestClient(app)
        other_reg = register_via_otp(other_client, other_admin_email, "Other Admin")
        other_csrf = other_reg["csrf_token"]

        # Owner can read and update allowlist
        self.assertEqual(owner_client.get("/api/admin/allowlist").status_code, 200)
        self.assertEqual(
            owner_client.post(
                "/api/admin/allowlist",
                json={"email": "fac.test@rvce.edu.in", "role": "faculty", "sections": ["3A"]},
                headers={"X-CSRF-Token": owner_csrf},
            ).status_code,
            200,
        )
        # Owner cannot be demoted even via API
        self.assertEqual(
            owner_client.post(
                "/api/admin/allowlist",
                json={"email": owner_email, "role": "faculty", "sections": ["3A"]},
                headers={"X-CSRF-Token": owner_csrf},
            ).status_code,
            409,
        )

        # Even another admin user is blocked from Admin Console & role allowlist
        self.assertEqual(other_client.get("/api/admin/allowlist").status_code, 403)
        self.assertEqual(
            other_client.post(
                "/api/admin/allowlist",
                json={"email": "hijack@rvce.edu.in", "role": "admin", "sections": []},
                headers={"X-CSRF-Token": other_csrf},
            ).status_code,
            403,
        )
        self.assertEqual(
            other_client.delete(
                "/api/admin/allowlist/fac.test@rvce.edu.in",
                headers={"X-CSRF-Token": other_csrf},
            ).status_code,
            403,
        )
        self.assertEqual(other_client.get("/api/admin/audit-log").status_code, 403)
        self.assertEqual(other_client.get("/api/admin/feature-flags").status_code, 403)


if __name__ == "__main__":
    unittest.main()
