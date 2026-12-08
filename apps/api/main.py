"""FastAPI application for ADLD Tutor and Virtual Lab."""
import json
import sys
from pathlib import Path
from typing import Callable, Literal
from fastapi import Cookie, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "packages/engines-py"))

from auth import (
    SESSION_COOKIE_NAME,
    Principal,
    current_principal,
    get_settings,
    get_store,
    require_csrf,
    require_roles,
    validate_rvce_claims,
    verify_google_id_token,
)
from config import Settings, load_settings
from content import load_questions, public_question
from store import InMemoryAuthStore, hash_token
from totp import generate_totp_secret, verify_totp


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(min_length=1)


class ConsentRequest(BaseModel):
    policy_version: str = Field(min_length=1, max_length=32)


class OnboardingRequest(BaseModel):
    section: str = Field(min_length=1, max_length=32)


class TotpVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class AllowlistEntryRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    role: Literal["ta", "faculty", "admin"]


def create_app(
    settings: Settings | None = None,
    auth_store: InMemoryAuthStore | None = None,
    token_verifier: Callable[[str, str], dict] | None = None,
) -> FastAPI:
    app = FastAPI(title="ADLD Tutor", version="0.1.0")
    resolved_settings = settings or load_settings()
    app.state.settings = resolved_settings
    app.state.auth_store = auth_store or InMemoryAuthStore(resolved_settings.admin_emails)
    app.state.token_verifier = token_verifier or verify_google_id_token

    @app.get("/health")
    def health():
        return {"status": "ok"}

    @app.get("/readiness")
    def readiness():
        cfg = app.state.settings
        missing = [
            name
            for name, val in (
                ("DATABASE_URL", cfg.database_url),
                ("REDIS_URL", cfg.redis_url),
                ("GOOGLE_CLIENT_ID", cfg.google_client_id),
            )
            if not val
        ]
        if missing:
            return JSONResponse(
                status_code=503,
                content={"ready": False, "missing_config": missing},
            )
        return {"ready": True}

    @app.post("/api/auth/google")
    def auth_google(body: GoogleLoginRequest, request: Request, response: Response):
        cfg = get_settings(request)
        store = get_store(request)
        claims = request.app.state.token_verifier(body.id_token, cfg.google_client_id)
        email, name = validate_rvce_claims(claims)

        existing = store.users_by_email.get(email)
        if existing and existing.status != "active":
            raise HTTPException(status_code=403, detail="Account is deactivated")

        user = store.upsert_user(email, name)
        if user.role == "admin" and not user.totp_secret:
            user.totp_secret = generate_totp_secret()

        raw_token, session = store.create_session(user.id, cfg.session_ttl_seconds)
        response.set_cookie(
            key=SESSION_COOKIE_NAME,
            value=raw_token,
            httponly=True,
            secure=cfg.cookie_secure,
            samesite="lax",
            max_age=cfg.session_ttl_seconds,
            path="/",
        )
        return {
            "user": {
                "id": user.id,
                "email": user.email,
                "name": user.name,
                "role": user.role,
                "section": user.section,
                "needs_onboarding": user.section is None,
                "needs_totp": user.role == "admin" and not session.totp_verified,
            },
            "csrf_token": session.csrf_token,
        }

    @app.get("/api/auth/me")
    def auth_me(principal: Principal = Depends(current_principal)):
        return {
            "id": principal.user_id,
            "email": principal.email,
            "name": principal.name,
            "role": principal.role,
            "section": principal.section,
            "totp_verified": principal.totp_verified,
            "csrf_token": principal.csrf_token,
        }

    @app.post("/api/auth/logout")
    def auth_logout(
        request: Request,
        response: Response,
        _: Principal = Depends(require_csrf),
        session_cookie: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    ):
        if session_cookie:
            get_store(request).delete_session(session_cookie)
        response.delete_cookie(SESSION_COOKIE_NAME, path="/")
        return {"ok": True}

    @app.post("/api/auth/logout-all")
    def auth_logout_all(
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        revoked = get_store(request).delete_user_sessions(principal.user_id)
        response.delete_cookie(SESSION_COOKIE_NAME, path="/")
        return {"ok": True, "revoked_sessions": revoked}

    @app.post("/api/auth/consent")
    def auth_consent(
        body: ConsentRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        user = get_store(request).users_by_id[principal.user_id]
        user.consent_version = body.policy_version
        return {"ok": True, "policy_version": body.policy_version}

    @app.post("/api/auth/onboarding")
    def auth_onboarding(
        body: OnboardingRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        user = get_store(request).users_by_id[principal.user_id]
        user.section = body.section.strip()
        return {"ok": True, "section": user.section}

    @app.post("/api/auth/admin/totp")
    def admin_verify_totp(
        body: TotpVerifyRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
        session_cookie: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    ):
        if principal.role != "admin":
            raise HTTPException(status_code=403, detail="Admin role required")
        store = get_store(request)
        user = store.users_by_id[principal.user_id]
        if not user.totp_secret or not verify_totp(user.totp_secret, body.code):
            raise HTTPException(status_code=403, detail="Invalid TOTP code")
        if session_cookie:
            sess = store.sessions_by_hash.get(hash_token(session_cookie))
            if sess:
                sess.totp_verified = True
        return {"ok": True, "totp_verified": True}

    @app.get("/api/syllabus")
    def syllabus():
        path = ROOT / "content/seed/syllabus.json"
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            raise HTTPException(status_code=503, detail="Syllabus is temporarily unavailable")

    @app.get("/api/questions")
    def questions():
        try:
            return [
                public_question(q)
                for q in load_questions(ROOT / "content/seed/questions.json")
                if q.status == "published"
            ]
        except (ValueError, OSError):
            raise HTTPException(
                status_code=503, detail="Course content is temporarily unavailable"
            )

    @app.get("/api/faculty/health")
    def faculty_health(_: Principal = Depends(require_roles("faculty", "admin"))):
        return {"ok": True, "scope": "faculty"}

    @app.get("/api/admin/allowlist")
    def list_allowlist(
        request: Request,
        _: Principal = Depends(require_roles("admin")),
    ):
        return {"entries": get_store(request).allowlist}

    @app.post("/api/admin/allowlist")
    def add_allowlist(
        body: AllowlistEntryRequest,
        request: Request,
        principal: Principal = Depends(require_roles("admin")),
        _: Principal = Depends(require_csrf),
    ):
        email = body.email.strip().lower()
        if not email.endswith("@rvce.edu.in"):
            raise HTTPException(status_code=400, detail="Only @rvce.edu.in emails allowed")
        ip = request.client.host if request.client else None
        get_store(request).set_allowlist_role(email, body.role, principal.user_id, ip)
        return {"ok": True, "email": email, "role": body.role}

    @app.get("/api/admin/audit-log")
    def get_audit_log(
        request: Request,
        _: Principal = Depends(require_roles("admin")),
    ):
        entries = get_store(request).audit_log
        return {
            "entries": [
                {
                    "id": e.id,
                    "actor_id": e.actor_id,
                    "action": e.action,
                    "target_type": e.target_type,
                    "target_id": e.target_id,
                    "before": e.before_json,
                    "after": e.after_json,
                    "ip": e.ip,
                    "created_at": e.created_at.isoformat(),
                }
                for e in entries
            ]
        }

    @app.post("/api/admin/users/{user_id}/deactivate")
    def deactivate_user(
        user_id: str,
        request: Request,
        principal: Principal = Depends(require_roles("admin")),
        _: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        updated = get_store(request).deactivate_user(user_id, principal.user_id, ip)
        if not updated:
            raise HTTPException(status_code=404, detail="User not found")
        return {"ok": True, "user_id": user_id, "status": updated.status}

    return app


app = create_app()
