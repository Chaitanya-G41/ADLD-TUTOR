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
from content import Question, load_questions, public_question
from practice import PracticeStore
from store import InMemoryAuthStore, hash_token
from totp import generate_totp_secret, verify_totp


class AttemptSubmitRequest(BaseModel):
    question_id: str = Field(min_length=1)
    answer: str | list[str]
    time_taken_seconds: int = Field(default=0, ge=0, le=36000)
    simulator_snapshot: dict | None = None


class ExamStartRequest(BaseModel):
    duration_minutes: int = Field(default=20, ge=1, le=180)
    limit: int = Field(default=10, ge=1, le=50)


class ExamSubmitRequest(BaseModel):
    answers: dict[str, str | list[str]]


class PublishQuestionRequest(BaseModel):
    clear_ai_flag: bool = False


class CsvImportRequest(BaseModel):
    csv_text: str = Field(min_length=1)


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
    practice_store: PracticeStore | None = None,
) -> FastAPI:
    app = FastAPI(title="ADLD Tutor", version="0.1.0")
    resolved_settings = settings or load_settings()
    app.state.settings = resolved_settings
    app.state.auth_store = auth_store or InMemoryAuthStore(resolved_settings.admin_emails)
    app.state.token_verifier = token_verifier or verify_google_id_token
    if practice_store is not None:
        app.state.practice_store = practice_store
    else:
        try:
            seeded_questions = load_questions(ROOT / "content/seed/questions.json")
        except (ValueError, OSError):
            seeded_questions = []
        app.state.practice_store = PracticeStore(seeded_questions)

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

    @app.get("/api/practice/questions")
    def practice_questions(
        request: Request,
        topic: str | None = None,
        _: Principal = Depends(current_principal),
    ):
        return request.app.state.practice_store.list_published(topic=topic)

    @app.get("/api/practice/next")
    def practice_next(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        q = request.app.state.practice_store.next_question(principal.user_id)
        if not q:
            raise HTTPException(status_code=404, detail="No published questions available")
        return q

    @app.post("/api/practice/attempts")
    def practice_submit_attempt(
        body: AttemptSubmitRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        try:
            return request.app.state.practice_store.submit_attempt(
                user_id=principal.user_id,
                question_id=body.question_id,
                answer=body.answer,
                time_taken_seconds=body.time_taken_seconds,
                simulator_snapshot=body.simulator_snapshot,
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Question not found")

    @app.get("/api/practice/attempts")
    def practice_list_attempts(
        request: Request,
        question_id: str | None = None,
        principal: Principal = Depends(current_principal),
    ):
        return {
            "attempts": request.app.state.practice_store.get_user_attempts(
                principal.user_id, question_id=question_id
            )
        }

    @app.post("/api/practice/questions/{question_id}/hints/{level}")
    def practice_unlock_hint(
        question_id: str,
        level: int,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        try:
            return request.app.state.practice_store.unlock_hint(
                principal.user_id, question_id, level
            )
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        except KeyError:
            raise HTTPException(status_code=404, detail="Question not found")
        except PermissionError as err:
            raise HTTPException(status_code=403, detail=str(err))

    @app.get("/api/practice/mastery")
    def practice_mastery(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        return {"mastery": request.app.state.practice_store.get_mastery(principal.user_id)}

    @app.get("/api/practice/reviews")
    def practice_reviews(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        return {"due": request.app.state.practice_store.get_due_reviews(principal.user_id)}

    @app.post("/api/practice/exam/start")
    def practice_exam_start(
        body: ExamStartRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        try:
            return request.app.state.practice_store.start_exam(
                principal.user_id,
                duration_minutes=body.duration_minutes,
                limit=body.limit,
            )
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))

    @app.post("/api/practice/exam/{exam_id}/submit")
    def practice_exam_submit(
        exam_id: str,
        body: ExamSubmitRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        try:
            return request.app.state.practice_store.submit_exam(
                principal.user_id, exam_id, body.answers
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Exam session not found")
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        except PermissionError as err:
            raise HTTPException(status_code=403, detail=str(err))

    @app.get("/api/faculty/questions")
    def faculty_list_questions(
        request: Request,
        _: Principal = Depends(require_roles("faculty", "admin")),
    ):
        return [
            q.model_dump()
            for q in request.app.state.practice_store.questions.values()
        ]

    @app.post("/api/faculty/questions")
    def faculty_upsert_question(
        question: Question,
        request: Request,
        _: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        saved = request.app.state.practice_store.upsert_question(question)
        return saved.model_dump()

    @app.post("/api/faculty/questions/{question_id}/publish")
    def faculty_publish_question(
        question_id: str,
        body: PublishQuestionRequest,
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        _: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        published = request.app.state.practice_store.publish_question(
            question_id,
            actor_id=principal.user_id,
            auth_store=get_store(request),
            clear_ai_flag=body.clear_ai_flag,
            ip=ip,
        )
        if not published:
            raise HTTPException(status_code=404, detail="Question not found")
        return published.model_dump()

    @app.post("/api/faculty/questions/import-csv")
    def faculty_import_csv(
        body: CsvImportRequest,
        request: Request,
        _: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        try:
            imported = request.app.state.practice_store.import_csv(body.csv_text)
        except (ValueError, KeyError) as err:
            raise HTTPException(status_code=400, detail=f"Invalid CSV: {err}")
        return {"imported": len(imported), "ids": [q.id for q in imported]}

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
