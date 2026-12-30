"""FastAPI application for ADLD Tutor and Virtual Lab."""
import json
import asyncio
import logging
import sys
from pathlib import Path
from typing import Callable, Literal
from fastapi import Cookie, Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, PlainTextResponse
from pydantic import BaseModel, Field

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "packages/engines-py"))

from analytics import (
    co_attainment_csv,
    compute_class_insights,
    compute_co_attainment,
    student_drilldown,
)
from auth import (
    SESSION_COOKIE_NAME,
    Principal,
    current_principal,
    get_settings,
    get_store,
    require_csrf,
    require_owner_admin,
    require_roles,
)
from password_otp import (
    OTP_MAX_ATTEMPTS,
    OTP_TTL_SECONDS,
    generate_otp_code,
    hash_otp_code,
    hash_password,
    normalize_rvce_email,
    send_otp_email,
    validate_password,
    verify_password,
)
from redis import Redis, RedisError
from datetime import datetime, timezone
import os
from config import Settings, load_settings
from ratelimit import RateLimiter
from content import Question, load_questions, public_question
from doubts import DoubtHubStore
from lab import LabStore
try:
    import db as _db
except ImportError:
    _db = None
try:
    from practice import PracticeStore as MemPracticeStore
except ImportError:
    MemPracticeStore = None
try:
    from practice_postgres import PracticeStore as PostgresPracticeStore
except ImportError:
    PostgresPracticeStore = None
try:
    from doubts_postgres import PostgresDoubtHubStore
except ImportError:
    PostgresDoubtHubStore = None
try:
    from tutor_postgres import PostgresTutorStore
except ImportError:
    PostgresTutorStore = None
try:
    from lab_postgres import PostgresLabStore
except ImportError:
    PostgresLabStore = None
try:
    from auth_postgres import PostgresAuthStore
except ImportError:
    PostgresAuthStore = None
from store import InMemoryAuthStore, hash_token
from totp import generate_totp_secret, verify_totp
from tutor import TutorStore
from models import (
    Assignment,
    AssignmentSubmission,
    Announcement,
    LabNotebookEntry,
    ELBatch,
    ContentVersion,
    YoutubeSource,
    YoutubeVideo,
)
from sqlalchemy import select, func, or_, and_, text as sa_text
from datetime import timedelta
try:
    from minio_storage import (
        BUCKET_ASSETS,
        BUCKET_SKETCHES,
        ensure_buckets as minio_ensure_buckets,
        get_minio_client as minio_get_client,
        presigned_get as minio_presigned_get,
        presigned_put as minio_presigned_put,
    )
except ImportError:
    BUCKET_ASSETS = "assets"
    BUCKET_SKETCHES = "sketches"
    minio_ensure_buckets = None
    minio_get_client = None
    minio_presigned_get = None
    minio_presigned_put = None
try:
    from vector_store import ensure_extension, pgvector_available, similarity_search
except ImportError:
    ensure_extension = None
    pgvector_available = None
    similarity_search = None
try:
    from arq_worker import (
        Worker as ArqWorker,
        arq_available,
        enqueue_job as arq_enqueue_job,
        redis_settings as arq_redis_settings,
    )
except ImportError:
    ArqWorker = None
    arq_available = None
    arq_enqueue_job = None
    arq_redis_settings = None


# ------------------------------------------------------------------
# Phase 4: in-memory stores (backed by Postgres when session_factory exists)
# These are transitional stores; full Postgres persistence is handled by
# the *_postgres.py write-through stores. These keep the API functional
# in CI/local-dev without a configured database.
# ------------------------------------------------------------------
import uuid as _uuid_module

from course_records import CourseRecords
import videos
from materials import register_materials


def _new_uuid() -> str:
    return str(_uuid_module.uuid4())


class CpuSpec(BaseModel):
    source: str = Field(min_length=1, max_length=8192)
    profile: Literal["A", "B", "RVCE"] = "RVCE"
    or_enabled: bool = False
    max_steps: int = Field(default=128, ge=1, le=512)
    initial_ram: list[int] = Field(default_factory=list, max_length=256)
    check: Literal["registers"] = "registers"


class CpuCheckRequest(BaseModel):
    spec: CpuSpec
    answer: dict[str, str]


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


class CreateThreadRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=120)
    title: str = Field(min_length=3, max_length=200)
    what_i_tried: str = Field(min_length=1, max_length=4000)
    where_stuck: str = Field(min_length=1, max_length=4000)
    is_anonymous: bool = False
    question_id: str | None = None
    wrong_attempt: str | None = None
    simulator_snapshot: dict | None = None


class CreatePostRequest(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    is_anonymous: bool = False


class ReactionRequest(BaseModel):
    kind: Literal["helpful", "clear", "needs_detail", "off_track"]


class ModeratePostRequest(BaseModel):
    action: Literal["restore", "hide"]
    reason: str = Field(min_length=1, max_length=500)


class VerifyPostRequest(BaseModel):
    pin_faq: bool = False


class RevealAuthorRequest(BaseModel):
    target_type: Literal["thread", "post"]
    target_id: str = Field(min_length=1)
    reason: str = Field(min_length=1, max_length=500)


class TutorAskRequest(BaseModel):
    topic: str = Field(min_length=1, max_length=120)
    prompt: str = Field(min_length=1, max_length=2000)
    question_id: str | None = None
    hint_level: int = Field(default=1, ge=1, le=4)


class TutorFeedbackRequest(BaseModel):
    rating: Literal["up", "down"]
    reason: str | None = Field(default=None, max_length=500)


class TutorKillSwitchRequest(BaseModel):
    enabled: bool


class PrelabSubmitRequest(BaseModel):
    pin_answers: dict[str, str]
    truth_table: list[dict]
    sketch_ref: str | None = None


class FeatureFlagRequest(BaseModel):
    key: str = Field(min_length=1, max_length=64)
    enabled: bool


class OtpRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    purpose: Literal["register", "reset"] = "register"


class RegisterRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    name: str = Field(min_length=1, max_length=120)
    otp: str = Field(min_length=6, max_length=6)
    password: str = Field(min_length=8, max_length=128)
    dpdp_accepted: bool = False


class PasswordLoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    dpdp_accepted: bool = False


class PasswordResetRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254)
    otp: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=128)


class ConsentRequest(BaseModel):
    policy_version: str = Field(min_length=1, max_length=32)


class OnboardingRequest(BaseModel):
    section: str = Field(min_length=1, max_length=32)


class TotpVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class AllowlistEntryRequest(BaseModel):
    sections: list[str] | None = None
    email: str = Field(min_length=5, max_length=254)
    role: Literal["ta", "faculty", "admin"]


def _enforce_rate_limit(request: Request, response: Response, name: str, key: str) -> None:
    """Apply a named rate limiter to the current request (falls back to memory on transient Redis error)."""
    limiter = request.app.state.rate_limiters.get(name)
    if limiter is None:
        return
    try:
        allowed, remaining = limiter.is_allowed_sync(f"{name}:{key}", request.app.state.redis)
    except RedisError as exc:
        logging.warning("Redis rate limiter error (%s); using in-memory fallback", exc)
        allowed, remaining = limiter.is_allowed_sync(f"{name}:{key}", None)
    response.headers["X-RateLimit-Remaining"] = str(remaining)
    if not allowed:
        raise HTTPException(status_code=429, detail="Too many requests. Try again later.")


def _require_role(request: Request, principal: Principal, allowed_roles: set[str]) -> None:
    """Server-side role enforcement; raises HTTPException 403 if not allowed."""
    if principal.role not in allowed_roles:
        raise HTTPException(status_code=403, detail=f"Role '{principal.role}' not authorized")


def _get_user_email(request: Request, principal: Principal) -> str:
    store = get_store(request)
    user = store.users_by_id.get(principal.user_id)
    return user.email if user else principal.user_id


def _parse_bool(val) -> bool:
    if isinstance(val, bool):
        return val
    return str(val).lower() in ("1", "true", "yes", "on")


def create_app(
    settings: Settings | None = None,
    auth_store: InMemoryAuthStore | None = None,
    otp_sender: Callable[[str, str, str, Settings], dict[str, str]] | None = None,
    practice_store: object | None = None,
    doubt_store: DoubtHubStore | None = None,
    tutor_store: TutorStore | None = None,
    lab_store: LabStore | None = None,
) -> FastAPI:
    app = FastAPI(title="ADLD Tutor", version="0.1.0")
    resolved_settings = settings or load_settings()
    app.state.settings = resolved_settings
    app.state.auth_store = None
    app.state.otp_sender = otp_sender or send_otp_email

    # --- Optional Postgres persistence (DATABASE_URL) ---
    app.state.db_engine = None
    app.state.session_factory = None
    database_url = getattr(resolved_settings, "database_url", "") or ""
    if database_url:
        from db_bootstrap import create_engine, session_factory
        if PostgresAuthStore is None:
            raise RuntimeError("PostgreSQL authentication adapter unavailable")
        app.state.db_engine = create_engine(database_url)
        app.state.session_factory = session_factory()

    records = app.state.course_records = CourseRecords(app.state.session_factory)
    if auth_store is not None:
        app.state.auth_store = auth_store
    elif database_url and app.state.session_factory is not None and PostgresAuthStore is not None:
        app.state.auth_store = PostgresAuthStore(
            resolved_settings.admin_emails,
            session_factory=app.state.session_factory,
        )
    else:
        app.state.auth_store = InMemoryAuthStore(resolved_settings.admin_emails)

    # --- Optional Redis (REDIS_URL) + rate limiters ---
    app.state.redis = None
    if resolved_settings.redis_url:
        try:
            app.state.redis = Redis.from_url(
                resolved_settings.redis_url,
                socket_timeout=5,
                socket_connect_timeout=5,
                health_check_interval=30,
                retry_on_timeout=True,
            )
        except Exception as exc:
            logging.warning("Could not initialize Redis client: %s", exc)
    app.state.rate_limiters = {
        "cpu_check": RateLimiter(limit=int(os.getenv("RATE_LIMIT_CPU_CHECK", "30")), window_seconds=60),
        "auth_login": RateLimiter(limit=int(os.getenv("RATE_LIMIT_AUTH_LOGIN", "20")), window_seconds=60),
        "auth_mutate": RateLimiter(limit=int(os.getenv("RATE_LIMIT_AUTH_MUTATE", "60")), window_seconds=60),
        "tutor_ask": RateLimiter(limit=int(os.getenv("RATE_LIMIT_TUTOR_ASK", "30")), window_seconds=60),
        "doubt_create": RateLimiter(limit=int(os.getenv("RATE_LIMIT_DOUBT_CREATE", "30")), window_seconds=60),
        "practice_hint": RateLimiter(limit=int(os.getenv("RATE_LIMIT_PRACTICE_HINT", "30")), window_seconds=60),
        "practice_exam": RateLimiter(limit=int(os.getenv("RATE_LIMIT_PRACTICE_EXAM", "10")), window_seconds=60),
        "faculty_question": RateLimiter(limit=int(os.getenv("RATE_LIMIT_FACULTY_QUESTION", "30")), window_seconds=60),
        "prelab_submit": RateLimiter(limit=int(os.getenv("RATE_LIMIT_PRELAB_SUBMIT", "20")), window_seconds=60),
    }

    if practice_store is not None:
        app.state.practice_store = practice_store
    else:
        try:
            seeded_questions = load_questions(ROOT / "content/seed/questions.json")
        except (ValueError, OSError):
            seeded_questions = []
        use_db = bool(getattr(app.state.settings, 'database_url', None)) and PostgresPracticeStore is not None
        if use_db:
            app.state.practice_store = PostgresPracticeStore(seeded_questions, session_factory=app.state.session_factory)
        else:
            store_cls = MemPracticeStore
            if store_cls is None:
                from practice import PracticeStore as store_cls
            app.state.practice_store = store_cls(seeded_questions)
    use_db = bool(database_url) and app.state.session_factory is not None
    if use_db and PostgresDoubtHubStore is not None:
        app.state.doubt_store = PostgresDoubtHubStore(session_factory=app.state.session_factory)
    else:
        app.state.doubt_store = doubt_store or DoubtHubStore()
    if use_db and PostgresTutorStore is not None:
        app.state.tutor_store = PostgresTutorStore(session_factory=app.state.session_factory)
    else:
        app.state.tutor_store = tutor_store or TutorStore()
    if use_db and PostgresLabStore is not None:
        app.state.lab_store = PostgresLabStore(session_factory=app.state.session_factory)
    else:
        app.state.lab_store = lab_store or LabStore()

    # --- Optional MinIO object storage (sketches / assets) ---
    app.state.minio_client = None
    app.state.minio_buckets = []
    if minio_get_client is not None:
        try:
            app.state.minio_client = minio_get_client()
            app.state.minio_buckets = minio_ensure_buckets()
        except Exception:
            app.state.minio_client = None
            app.state.minio_buckets = []

    # --- Optional pgvector + Arq background jobs ---
    app.state.pgvector_available = bool(pgvector_available is not None and pgvector_available())
    app.state.arq_settings = arq_redis_settings() if arq_redis_settings is not None else {}
    app.state.arq_worker = ArqWorker if ArqWorker is not None else None

    # Initialize pgvector extension on startup when a DB session is configured.
    if app.state.session_factory is not None and pgvector_available is not None and pgvector_available():
        from vector_store import ensure_extension

        def _init_pgvector():
            async def _go():
                async with app.state.session_factory() as session:
                    return await ensure_extension(session)

            return asyncio.run(_go())

        try:
            app.state.pgvector_extension_ready = _init_pgvector()
        except Exception:
            app.state.pgvector_extension_ready = False
    else:
        app.state.pgvector_extension_ready = False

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
            )
            if not val
        ]
        if missing:
            return JSONResponse(
                status_code=503,
                content={"ready": False, "missing_config": missing},
            )
        return {"ready": True}

    def _issue_session_payload(user, cfg: Settings, store: InMemoryAuthStore, response: Response) -> dict:
        require_totp = bool(cfg.admin_require_totp and user.role == "admin")
        setup_key = store.prepare_totp(user) if require_totp else None
        raw_token, session = store.create_session(
            user.id,
            cfg.session_ttl_seconds,
            totp_verified=not require_totp,
        )
        response.headers["Cache-Control"] = "no-store"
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
                "needs_onboarding": user.role == "student" and user.section is None,
                "needs_totp": require_totp and not session.totp_verified,
            },
            "csrf_token": session.csrf_token,
            **({"totp_setup_key": setup_key} if setup_key else {}),
        }

    @app.post("/api/auth/otp/request")
    def auth_request_otp(body: OtpRequest, request: Request, response: Response):
        cfg = get_settings(request)
        store = get_store(request)
        client_ip = request.client.host if request.client else "unknown"
        _enforce_rate_limit(request, response, "auth_login", client_ip)
        email = normalize_rvce_email(body.email)
        existing = store.get_user_by_email(email)
        if existing and existing.status != "active":
            raise HTTPException(status_code=403, detail="Account is deactivated")
        if body.purpose == "register" and existing and existing.password_hash and existing.email_verified:
            raise HTTPException(
                status_code=409,
                detail="Account already exists. Sign in with your password or reset it.",
            )
        if body.purpose == "reset" and not existing:
            raise HTTPException(
                status_code=404,
                detail="No account found for this @rvce.edu.in email. Create an account first.",
            )
        code = generate_otp_code()
        code_hash = hash_otp_code(email, body.purpose, code)
        store.create_otp(email, body.purpose, code_hash, ttl_seconds=OTP_TTL_SECONDS)
        delivery = request.app.state.otp_sender(email, code, body.purpose, cfg)
        response.headers["Cache-Control"] = "no-store"
        return {
            "ok": True,
            "delivery": delivery.get("delivered", "smtp"),
            "expires_in_seconds": OTP_TTL_SECONDS,
        }

    @app.post("/api/auth/register")
    def auth_register(body: RegisterRequest, request: Request, response: Response):
        cfg = get_settings(request)
        store = get_store(request)
        client_ip = request.client.host if request.client else "unknown"
        _enforce_rate_limit(request, response, "auth_login", client_ip)
        email = normalize_rvce_email(body.email)
        if not body.dpdp_accepted:
            raise HTTPException(status_code=400, detail="Please acknowledge the DPDP Act 2023 consent notice")
        validate_password(body.password)
        existing = store.get_user_by_email(email)
        if existing and existing.status != "active":
            raise HTTPException(status_code=403, detail="Account is deactivated")
        if existing and existing.password_hash and existing.email_verified:
            raise HTTPException(
                status_code=409,
                detail="Account already exists. Sign in with your password or reset it.",
            )
        code_hash = hash_otp_code(email, "register", body.otp)
        if not store.verify_and_consume_otp(email, "register", code_hash, max_attempts=OTP_MAX_ATTEMPTS):
            raise HTTPException(status_code=401, detail="Invalid or expired verification OTP")
        try:
            user = store.set_user_password(email, hash_password(body.password), name=body.name.strip())
        except PermissionError as exc:
            raise HTTPException(status_code=403, detail="Account is deactivated") from exc
        store.save_consent(user, "dpdp-2026-v1")
        ip = request.client.host if request.client else None
        store.record_audit(
            actor_id=user.id,
            action="auth.register",
            target_type="user",
            target_id=user.id,
            before_json=None,
            after_json={"email": user.email, "role": user.role},
            ip=ip,
        )
        return _issue_session_payload(user, cfg, store, response)

    @app.post("/api/auth/login")
    def auth_login(body: PasswordLoginRequest, request: Request, response: Response):
        cfg = get_settings(request)
        store = get_store(request)
        client_ip = request.client.host if request.client else "unknown"
        _enforce_rate_limit(request, response, "auth_login", client_ip)
        email = normalize_rvce_email(body.email)
        user = store.get_user_by_email(email)
        if not user or not user.password_hash or not user.email_verified:
            raise HTTPException(status_code=401, detail="Invalid email or password")
        if user.status != "active":
            raise HTTPException(status_code=403, detail="Account is deactivated")
        if not verify_password(body.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Invalid email or password")
        if user.consent_version is None:
            if not body.dpdp_accepted:
                raise HTTPException(status_code=400, detail="Please acknowledge the DPDP Act 2023 consent notice")
            store.save_consent(user, "dpdp-2026-v1")
        user = store.upsert_user(user.email, user.name)
        return _issue_session_payload(user, cfg, store, response)

    @app.post("/api/auth/password/reset")
    def auth_reset_password(body: PasswordResetRequest, request: Request, response: Response):
        cfg = get_settings(request)
        store = get_store(request)
        client_ip = request.client.host if request.client else "unknown"
        _enforce_rate_limit(request, response, "auth_login", client_ip)
        email = normalize_rvce_email(body.email)
        validate_password(body.new_password)
        existing = store.get_user_by_email(email)
        if not existing:
            raise HTTPException(status_code=404, detail="No account found for this @rvce.edu.in email")
        if existing.status != "active":
            raise HTTPException(status_code=403, detail="Account is deactivated")
        code_hash = hash_otp_code(email, "reset", body.otp)
        if not store.verify_and_consume_otp(email, "reset", code_hash, max_attempts=OTP_MAX_ATTEMPTS):
            raise HTTPException(status_code=401, detail="Invalid or expired password reset OTP")
        user = store.set_user_password(email, hash_password(body.new_password))
        store.delete_user_sessions(user.id)
        ip = request.client.host if request.client else None
        store.record_audit(
            actor_id=user.id,
            action="auth.password_reset",
            target_type="user",
            target_id=user.id,
            before_json=None,
            after_json={"email": user.email},
            ip=ip,
        )
        return _issue_session_payload(user, cfg, store, response)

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
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        store = get_store(request)
        user = store.users_by_id[principal.user_id]
        before = user.consent_version
        store.save_consent(user, body.policy_version)
        ip = request.client.host if request.client else None
        store.record_audit(
            actor_id=principal.user_id,
            action="consent.accept",
            target_type="consent",
            target_id=body.policy_version,
            before_json={"consent_version": before},
            after_json={"consent_version": body.policy_version},
            ip=ip,
        )
        return {"ok": True, "policy_version": body.policy_version}

    @app.post("/api/auth/onboarding")
    def auth_onboarding(
        body: OnboardingRequest,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        store = get_store(request)
        user = store.users_by_id[principal.user_id]
        before = user.section
        if user.section is not None and user.section != body.section.strip():
            raise HTTPException(status_code=403, detail="Ask an administrator to change sections")
        store.save_section(user, body.section.strip())
        ip = request.client.host if request.client else None
        store.record_audit(
            actor_id=principal.user_id,
            action="onboarding.complete",
            target_type="user",
            target_id=principal.user_id,
            before_json={"section": before},
            after_json={"section": user.section},
            ip=ip,
        )
        return {"ok": True, "section": user.section}

    @app.post("/api/auth/admin/totp")
    def admin_verify_totp(
        body: TotpVerifyRequest,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
        session_cookie: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        if principal.role != "admin":
            raise HTTPException(status_code=403, detail="Admin role required")
        store = get_store(request)
        user = store.users_by_id[principal.user_id]
        if not user.totp_secret or not verify_totp(user.totp_secret, body.code):
            raise HTTPException(status_code=403, detail="Invalid TOTP code")
        if not session_cookie or not store.confirm_totp(session_cookie, user):
            raise HTTPException(status_code=401, detail="Session expired")
        return {"ok": True, "totp_verified": True}

    @app.post("/api/learning/{topic_id}/{step}")
    def record_visit(topic_id: str, step: Literal["learn", "try", "predict", "practice", "doubts", "learned"],
                     request: Request, response: Response, principal: Principal = Depends(require_csrf)):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        if topic_id not in videos.TOPICS:
            raise HTTPException(status_code=404, detail="Unknown syllabus topic")
        uid = principal.user_id
        if step == "learned":
            records.put("learned", {"id": topic_id}, uid)
        else:
            records.put("resume", {"id": "last", "topic": topic_id, "step": step}, uid)
        return {"ok": True}

    @app.get("/api/overview")
    def overview(request: Request, principal: Principal = Depends(current_principal)):
        uid = principal.user_id
        if principal.role == "admin":
            if resolved_settings.admin_require_totp and not principal.totp_verified:
                raise HTTPException(status_code=403, detail="Verify administrator sign-in first")
            services = {"smtpConfigured": bool(
                resolved_settings.smtp_host
                or resolved_settings.email_webhook_url
                or resolved_settings.brevo_api_key
            ),
                        "postgres": False, "redis": False}
            if records.factory:
                services["postgres"] = bool(records._execute("SELECT 1"))
            if app.state.redis is not None:
                try:
                    services["redis"] = bool(app.state.redis.ping())
                except RedisError:
                    services["redis"] = False
            return {"health": services}
        practice = app.state.practice_store
        hub = app.state.doubt_store
        if principal.role in {"faculty", "ta"}:
            return {"queues": {
                "videos": sum(v["status"] == "pending_review" for v in records.list("videos")),
                "questions": sum(q.status == "draft" for q in practice.questions.values()),
                "moderation": len(hub.moderation_queue()),
                "unanswered": sum(t.state == "open" for t in hub.threads.values()),
            }, "sections": sorted(get_store(request).faculty_sections.get(principal.email, set()))}
        practice = practice.learner(uid)
        mastery = practice.get_mastery(uid)
        learned = {row["id"] for row in records.list("learned", uid)}
        threshold = os.getenv("MASTERY_THRESHOLD")
        status = {}
        for topic in videos.TOPICS:
            if topic in mastery:
                status[topic] = "Mastered" if threshold and mastery[topic] >= float(threshold) else "Practised"
            else:
                status[topic] = "Learned" if topic in learned else "Not started"
        return {
            "status": status, "mastery": mastery, "resume": records.get("resume", "last", uid),
            "due": practice.get_due_reviews(uid),
            "announcements": announcements_list(request, principal)["items"],
            "assignments": assignments_list(request, principal)["items"],
            "notebook": sorted({str(r["experimentNumber"]) for r in records.list("notebook", uid)
                                if r.get("experimentNumber")}),
            "prelabs": app.state.lab_store.submitted_experiments(uid),
        }

    @app.get("/api/syllabus")
    def syllabus():
        path = ROOT / "content/seed/syllabus.json"
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            raise HTTPException(status_code=503, detail="Syllabus is temporarily unavailable")

    @app.get("/api/questions")
    def questions():
        return app.state.practice_store.list_published()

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

    @app.post("/api/practice/check/cpu")
    def check_cpu_registers(body: CpuCheckRequest, request: Request, response: Response,
                            principal: Principal = Depends(require_csrf)):
        from cpu import check_cpu
        _enforce_rate_limit(request, response, "cpu_check", principal.user_id)
        if set(body.answer) != {f"R{i}" for i in range(8)} or any(
            len(v) != 1 or v not in "0123456789abcdefABCDEF" for v in body.answer.values()
        ):
            raise HTTPException(status_code=422, detail="Provide all eight hexadecimal registers")
        return check_cpu(body.spec.model_dump(), body.answer)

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

        except PermissionError as exc:
            raise HTTPException(status_code=403, detail=str(exc)) from exc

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
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "practice_hint", principal.user_id)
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
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "practice_exam", principal.user_id)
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
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "faculty_question", principal.user_id)
        saved = request.app.state.practice_store.upsert_question(question.model_copy(update={"status": "draft"}))
        return saved.model_dump()

    @app.post("/api/faculty/questions/{question_id}/publish")
    def faculty_publish_question(
        question_id: str,
        body: PublishQuestionRequest,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        _: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "faculty_question", principal.user_id)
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
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "faculty_question", principal.user_id)
        try:
            imported = request.app.state.practice_store.import_csv(body.csv_text)
        except (ValueError, KeyError) as err:
            raise HTTPException(status_code=400, detail=f"Invalid CSV: {err}")
        return {"imported": len(imported), "ids": [q.id for q in imported]}

    # --- Phase 3: Doubt Hub, Moderation, Notifications ---
    @app.get("/api/doubts/similar")
    def doubts_similar(
        q: str,
        request: Request,
        topic: str | None = None,
        _: Principal = Depends(current_principal),
    ):
        return {"matches": request.app.state.doubt_store.find_similar(q, topic=topic)}

    def serialize_feed_item(thread, hub, auth):
        item = hub.serialize_thread(thread, auth)
        votes = records.list("thread_votes", thread.id)
        item["helpful"] = sum(v["kind"] == "helpful" for v in votes)
        item["off_track"] = sum(v["kind"] == "off_track" for v in votes)
        return item

    @app.post("/api/doubts/threads/{thread_id}/react")
    def react_to_thread(thread_id: str, body: ReactionRequest, request: Request, response: Response,
                        principal: Principal = Depends(require_csrf)):
        _enforce_rate_limit(request, response, "doubt_create", principal.user_id)
        if thread_id not in app.state.doubt_store.threads:
            raise HTTPException(404, "Unknown thread")
        records.put("thread_votes", {"id": principal.user_id + ":" + body.kind, "kind": body.kind}, thread_id)
        return {"ok": True}

    @app.get("/api/doubts/threads")
    def doubts_list_threads(request: Request, _: Principal = Depends(current_principal)):
        hub = request.app.state.doubt_store.snapshot(get_store(request))
        threads = sorted(hub.threads.values(), key=lambda t: t.created_at, reverse=True)
        return {"threads": [serialize_feed_item(t, hub, get_store(request)) for t in threads]}

    @app.post("/api/doubts/threads")
    def doubts_create_thread(
        body: CreateThreadRequest,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "doubt_create", principal.user_id)
        try:
            thread = request.app.state.doubt_store.create_thread(
                author_id=principal.user_id,
                topic=body.topic,
                title=body.title,
                what_i_tried=body.what_i_tried,
                where_stuck=body.where_stuck,
                is_anonymous=body.is_anonymous,
                question_id=body.question_id,
                wrong_attempt=body.wrong_attempt,
                simulator_snapshot=body.simulator_snapshot,
            )
        except PermissionError as err:
            raise HTTPException(status_code=429, detail=str(err))
        return request.app.state.doubt_store.serialize_thread(thread, get_store(request))

    @app.get("/api/doubts/threads/{thread_id}")
    def doubts_get_thread(
        thread_id: str,
        request: Request,
        _: Principal = Depends(current_principal),
    ):
        thread = request.app.state.doubt_store.threads.get(thread_id) if thread_id else None
        if not thread:
            raise HTTPException(status_code=404, detail="Thread not found")
        return serialize_feed_item(thread, request.app.state.doubt_store, get_store(request))

    @app.post("/api/doubts/threads/{thread_id}/posts")
    def doubts_create_post(
        thread_id: str,
        body: CreatePostRequest,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "doubt_create", principal.user_id)
        try:
            post = request.app.state.doubt_store.create_post(
                thread_id=thread_id,
                author_id=principal.user_id,
                body=body.body,
                is_anonymous=body.is_anonymous,
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Thread not found")
        except PermissionError as err:
            raise HTTPException(status_code=429, detail=str(err))
        if request.app.state.arq_settings and arq_enqueue_job is not None:
            import asyncio

            try:
                asyncio.run(
                    arq_enqueue_job(
                        "send_notification_email",
                        principal.user_id,
                        "thread_reply",
                        {"thread_id": thread_id, "post_id": post.id},
                    )
                )
            except Exception:
                pass
        return request.app.state.doubt_store.serialize_post(post, get_store(request))

    @app.post("/api/doubts/posts/{post_id}/react")
    def doubts_react(
        post_id: str,
        body: ReactionRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        try:
            post = request.app.state.doubt_store.react(post_id, principal.user_id, body.kind)
        except KeyError:
            raise HTTPException(status_code=404, detail="Post not found")
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        return request.app.state.doubt_store.serialize_post(post, get_store(request))

    @app.post("/api/doubts/threads/{thread_id}/solve/{post_id}")
    def doubts_mark_solved(
        thread_id: str,
        post_id: str,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        try:
            thread = request.app.state.doubt_store.mark_solved(thread_id, post_id, principal.user_id)
        except KeyError:
            raise HTTPException(status_code=404, detail="Thread or post not found")
        except PermissionError as err:
            raise HTTPException(status_code=403, detail=str(err))
        return {"ok": True, "state": thread.state, "solved_post_id": thread.solved_post_id}

    @app.post("/api/doubts/posts/{post_id}/verify")
    def doubts_verify_post(
        post_id: str,
        body: VerifyPostRequest,
        request: Request,
        _: Principal = Depends(require_roles("ta", "faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        try:
            post = request.app.state.doubt_store.verify_post(post_id, pin_faq=body.pin_faq)
        except KeyError:
            raise HTTPException(status_code=404, detail="Post not found")
        return request.app.state.doubt_store.serialize_post(post, get_store(request))

    @app.get("/api/moderation/queue")
    def moderation_queue(
        request: Request,
        _: Principal = Depends(require_roles("ta", "faculty", "admin")),
    ):
        return {"items": request.app.state.doubt_store.moderation_queue()}

    @app.post("/api/moderation/posts/{post_id}")
    def moderation_act(
        post_id: str,
        body: ModeratePostRequest,
        request: Request,
        principal: Principal = Depends(require_roles("ta", "faculty", "admin")),
        _: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        try:
            post = request.app.state.doubt_store.moderate_post(
                post_id, body.action, body.reason, principal.user_id, get_store(request), ip=ip
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Post not found")
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        return request.app.state.doubt_store.serialize_post(post, get_store(request))

    @app.post("/api/admin/doubts/reveal")
    def admin_reveal_anonymous(
        body: RevealAuthorRequest,
        request: Request,
        principal: Principal = Depends(require_owner_admin()),
        _: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        try:
            return request.app.state.doubt_store.reveal_anonymous_author(
                body.target_type, body.target_id, body.reason, principal.user_id, get_store(request), ip=ip
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Target not found")
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))

    def _parse_iso_utc(raw: str) -> datetime | None:
        text = str(raw or "").strip()
        if not text:
            return None
        try:
            dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            return None
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)

    def _announcement_timestamp(item: dict) -> str:
        dt = _parse_iso_utc(item.get("publishAt", "")) or _parse_iso_utc(item.get("createdAt", ""))
        return (dt or datetime.now(timezone.utc)).isoformat()

    def _is_announcement_live(item: dict, now: datetime) -> bool:
        status = item.get("status")
        if status == "published":
            return True
        if status == "scheduled":
            dt = _parse_iso_utc(item.get("publishAt", ""))
            return dt is not None and dt <= now
        return False

    def _announcement_read_ids(user_id: str) -> set[str]:
        return {
            r["id"]
            for r in records.list("announcement_reads", user_id)
            if isinstance(r, dict) and r.get("id")
        }

    @app.get("/api/notifications")
    def list_notifications(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        now = datetime.now(timezone.utc)
        items = [
            {
                "id": n.id,
                "kind": n.kind,
                "payload": n.payload,
                "target_id": n.payload.get("thread_id", ""),
                "read": n.read,
                "created_at": n.created_at.isoformat(),
            }
            for n in request.app.state.doubt_store.notifications_for(principal.user_id)
            if n.user_id == principal.user_id
        ]
        read_ann_ids = _announcement_read_ids(principal.user_id)
        for ann in records.list("announcements"):
            if not _is_announcement_live(ann, now):
                continue
            ann_id = ann.get("id", "")
            if not ann_id:
                continue
            items.append(
                {
                    "id": f"ann:{ann_id}",
                    "kind": "announcement",
                    "payload": {
                        "announcement_id": ann_id,
                        "priority": ann.get("priority", "normal"),
                    },
                    "target_id": ann_id,
                    "target_route": "/announcements",
                    "title": ann.get("title") or "Course Announcement",
                    "message": (ann.get("message") or "")[:140],
                    "read": ann_id in read_ann_ids,
                    "created_at": _announcement_timestamp(ann),
                }
            )
        items.sort(key=lambda x: x.get("created_at", ""), reverse=True)
        return {"notifications": items}

    # --- Phase 3: AI Tutor ---
    @app.post("/api/tutor/ask")
    def tutor_ask(
        body: TutorAskRequest,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "tutor_ask", principal.user_id)
        if not get_store(request).feature_flags.get("ai_tutor", False):
            raise HTTPException(status_code=403, detail="Tutor disabled")
        practice = request.app.state.practice_store.learner(principal.user_id)
        if any(e.user_id == principal.user_id and e.submitted_at is None
               and datetime.now(timezone.utc) < e.expires_at for e in practice.exams.values()):
            raise HTTPException(status_code=403, detail="Tutor disabled during an exam")
        viewed = practice.hint_views.get((principal.user_id, body.question_id), set())
        if body.question_id:
            question = practice.questions.get(body.question_id)
            if question is None or question.status != "published":
                raise HTTPException(status_code=404, detail="Question not found")
        return request.app.state.tutor_store.ask(
            user_id=principal.user_id,
            topic=body.topic,
            prompt=body.prompt,
            doubt_store=request.app.state.doubt_store,
            practice_store=practice,
            question_id=body.question_id,
            hint_level=max(viewed, default=1),
        )

    @app.post("/api/tutor/messages/{message_id}/feedback")
    def tutor_feedback(
        message_id: str,
        body: TutorFeedbackRequest,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        try:
            msg = request.app.state.tutor_store.record_feedback(
                message_id, principal.user_id, body.rating, body.reason
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Tutor message not found")
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        return {"ok": True, "feedback": msg.feedback}

    @app.post("/api/admin/tutor/kill-switch")
    def admin_tutor_kill_switch(
        body: TutorKillSwitchRequest,
        request: Request,
        principal: Principal = Depends(require_owner_admin()),
        _: Principal = Depends(require_csrf),
    ):
        before = request.app.state.tutor_store.kill_switch_enabled
        request.app.state.tutor_store.kill_switch_enabled = body.enabled
        ip = request.client.host if request.client else None
        get_store(request).record_audit(
            actor_id=principal.user_id,
            action="tutor.kill_switch",
            target_type="feature_flag",
            target_id="ai_tutor_kill_switch",
            before_json={"enabled": before},
            after_json={"enabled": body.enabled},
            ip=ip,
        )
        return {"ok": True, "kill_switch_enabled": body.enabled}

    # --- Phase 3: Pre-Lab Passport ---
    @app.post("/api/lab/prelab/{experiment_id}")
    def submit_prelab(
        experiment_id: int,
        body: PrelabSubmitRequest,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "prelab_submit", principal.user_id)
        try:
            rec = request.app.state.lab_store.submit_prelab(
                user_id=principal.user_id,
                experiment_id=experiment_id,
                pin_answers=body.pin_answers,
                truth_table=body.truth_table,
                sketch_ref=body.sketch_ref,
            )
        except ValueError as err:
            raise HTTPException(status_code=400, detail=str(err))
        return {"id": rec.id, "experiment_id": rec.experiment_id, "ready": rec.ready}

    @app.get("/api/lab/prelab/{experiment_id}")
    def get_prelab(
        experiment_id: int,
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        rec = request.app.state.lab_store.get_student_prelab(principal.user_id, experiment_id)
        if not rec:
            raise HTTPException(status_code=404, detail="Pre-lab submission not found")
        return {
            "id": rec.id,
            "experiment_id": rec.experiment_id,
            "pin_answers": rec.pin_answers,
            "truth_table": rec.truth_table,
            "sketch_ref": rec.sketch_ref,
            "ready": rec.ready,
        }

    @app.post("/api/lab/prelab/{experiment_id}/sketch-upload-url")
    def prelab_sketch_upload_url(
        experiment_id: int,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        if not 1 <= experiment_id <= 12:
            raise HTTPException(status_code=400, detail="Experiment ID must be 1-12")
        if request.app.state.minio_client is None or minio_presigned_put is None:
            raise HTTPException(status_code=503, detail="Object storage is not configured")
        import uuid as _uuid

        object_name = f"prelab/{principal.user_id}/exp{experiment_id}/{_uuid.uuid4()}.png"
        url = minio_presigned_put(BUCKET_SKETCHES, object_name)
        if not url:
            raise HTTPException(status_code=503, detail="Could not create upload URL")
        return {
            "upload_url": url,
            "object_name": object_name,
            "bucket": BUCKET_SKETCHES,
            "expires_in": 900,
        }

    @app.get("/api/lab/prelab/{experiment_id}/sketch-url")
    def prelab_sketch_download_url(
        experiment_id: int,
        object_name: str,
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        if request.app.state.minio_client is None or minio_presigned_get is None:
            raise HTTPException(status_code=503, detail="Object storage is not configured")
        url = minio_presigned_get(BUCKET_SKETCHES, object_name)
        if not url:
            raise HTTPException(status_code=404, detail="Sketch not found")
        return {"download_url": url, "expires_in": 900}

    @app.get("/api/faculty/lab/prelab/{experiment_id}")
    def faculty_prelab_readiness(
        experiment_id: int,
        request: Request,
        _: Principal = Depends(require_roles("faculty", "admin")),
    ):
        return {"students": request.app.state.lab_store.list_experiment_readiness(experiment_id)}

    # --- Phase 4: Faculty Class Insights, CO Attainment, Roster, Flags, DPDP ---
    def scoped_section(
        request: Request, section: str | None = None,
        principal: Principal = Depends(require_roles("faculty", "admin")),
    ) -> str | None:
        if principal.role == "admin":
            return section
        assigned = get_store(request).faculty_sections.get(principal.email, set())
        if section is None and len(assigned) == 1:
            return next(iter(assigned))
        if not section or section not in assigned:
            raise HTTPException(status_code=403, detail="Choose an assigned section")
        return section

    @app.get("/api/faculty/insights")
    def faculty_class_insights(
        request: Request,
        section: str | None = Depends(scoped_section),
    ):
        return compute_class_insights(
            request.app.state.practice_store,
            request.app.state.doubt_store,
            get_store(request),
            section=section,
        )

    @app.get("/api/faculty/insights/students/{student_id}")
    def faculty_student_drilldown(
        student_id: str,
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
    ):
        store = get_store(request)
        if principal.role == "admin":
            sections = {u.section for u in store.users_by_id.values() if u.section}
        else:
            sections = store.faculty_sections.get(principal.email, set())
        try:
            return student_drilldown(
                student_id,
                sections,
                request.app.state.practice_store,
                request.app.state.doubt_store,
                store,
            )
        except KeyError:
            raise HTTPException(status_code=404, detail="Student not found")
        except PermissionError as err:
            raise HTTPException(status_code=403, detail=str(err))

    @app.get("/api/faculty/co-attainment")
    def faculty_co_attainment(
        request: Request,
        section: str | None = Depends(scoped_section),
    ):
        return {
            "report": compute_co_attainment(
                request.app.state.practice_store, get_store(request), section=section
            )
        }

    @app.get("/api/faculty/co-attainment.csv")
    def faculty_co_attainment_export(
        request: Request,
        section: str | None = Depends(scoped_section),
    ):
        report = compute_co_attainment(
            request.app.state.practice_store, get_store(request), section=section
        )
        return PlainTextResponse(
            content=co_attainment_csv(report),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=co-attainment.csv"},
        )

    @app.post("/api/admin/roster/import-csv")
    def admin_import_roster(
        body: CsvImportRequest,
        request: Request,
        principal: Principal = Depends(require_owner_admin()),
        _: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        try:
            count = get_store(request).import_roster_csv(body.csv_text, principal.user_id, ip=ip)
        except (ValueError, KeyError) as err:
            raise HTTPException(status_code=400, detail=f"Invalid roster CSV: {err}")
        return {"ok": True, "imported": count}

    @app.get("/api/admin/feature-flags")
    def admin_list_flags(
        request: Request,
        _: Principal = Depends(require_owner_admin()),
    ):
        return {"flags": get_store(request).feature_flags}

    @app.post("/api/admin/feature-flags")
    def admin_set_flag(
        body: FeatureFlagRequest,
        request: Request,
        principal: Principal = Depends(require_owner_admin()),
        _: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        flags = get_store(request).set_feature_flag(body.key, body.enabled, principal.user_id, ip=ip)
        return {"ok": True, "flags": flags}

    @app.get("/api/account/export")
    def account_export(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        store = get_store(request)
        user = store.users_by_id[principal.user_id]
        attempts = request.app.state.practice_store.get_user_attempts(principal.user_id)
        mastery = request.app.state.practice_store.get_mastery(principal.user_id)
        threads = [
            request.app.state.doubt_store.serialize_thread(t, store)
            for t in request.app.state.doubt_store.threads.values()
            if t.author_id == principal.user_id
        ]
        return {
            "profile": {
                "id": user.id,
                "email": user.email,
                "name": user.name,
                "role": user.role,
                "section": user.section,
                "consent_version": user.consent_version,
            },
            "mastery": mastery,
            "attempts": attempts,
            "threads": threads,
        }

    @app.delete("/api/account")
    def account_delete(
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        get_store(request).delete_account(principal.user_id, ip=ip)
        response.delete_cookie(SESSION_COOKIE_NAME, path="/")
        return {"ok": True}

    @app.get("/api/admin/allowlist")
    def list_allowlist(
        request: Request,
        _: Principal = Depends(require_owner_admin()),
    ):
        return {"entries": get_store(request).roles()}

    @app.post("/api/admin/allowlist")
    def add_allowlist(
        body: AllowlistEntryRequest,
        request: Request,
        principal: Principal = Depends(require_owner_admin()),
        _: Principal = Depends(require_csrf),
    ):
        email = body.email.strip().lower()
        if not email.endswith("@rvce.edu.in"):
            raise HTTPException(status_code=400, detail="Only @rvce.edu.in emails allowed")
        owner = get_settings(request).owner_admin_email.strip().lower()
        if owner and email == owner and body.role != "admin":
            raise HTTPException(status_code=409, detail="Primary owner admin role cannot be changed")
        ip = request.client.host if request.client else None
        store = get_store(request)
        sections = {s.strip() for s in body.sections or []}
        if "" in sections or (sections and body.role != "faculty"):
            raise HTTPException(status_code=400, detail="Invalid faculty sections")
        assigned = sorted(sections) if body.sections is not None else None
        store.change_role(email, body.role, assigned if body.role == "faculty" else [], principal.user_id, ip)
        return {"ok": True, "email": email, "role": body.role}

    @app.get("/api/admin/audit-log")
    def get_audit_log(
        request: Request,
        _: Principal = Depends(require_owner_admin()),
    ):
        entries = get_store(request).audit_entries()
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
        principal: Principal = Depends(require_owner_admin()),
        _: Principal = Depends(require_csrf),
    ):
        ip = request.client.host if request.client else None
        updated = get_store(request).deactivate_user(user_id, principal.user_id, ip)
        if not updated:
            raise HTTPException(status_code=404, detail="User not found")
        return {"ok": True, "user_id": user_id, "status": updated.status}

    # ==================================================================
    # Phase 4: YouTube RSS Sync & Video Review Queue
    # ==================================================================
    @app.get("/api/faculty/videos")
    def faculty_videos(principal: Principal = Depends(require_roles("faculty", "admin", "ta"))):
        items = records.list("videos")
        if not items:
            try:
                if videos.sync(records):
                    items = records.list("videos")
            except Exception:
                pass
        return {"items": items}

    @app.post("/api/faculty/videos")
    def faculty_video_create(
        body: videos.VideoCreate,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin", "ta")),
        _: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        try:
            item = videos.create_manual_video(body)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        existing = records.get("videos", item["id"])
        if existing:
            raise HTTPException(status_code=409, detail="This YouTube video is already in the queue")
        records.put("videos", item)
        get_store(request).record_audit(
            principal.user_id,
            "youtube.add",
            "video",
            item["id"],
            None,
            item,
        )
        return item

    @app.post("/api/faculty/videos/sync")
    def faculty_videos_sync(
        request: Request, response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin", "ta")),
        _: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        try:
            imported = videos.sync(records)
        except (videos.requests.RequestException, videos.ET.ParseError, ValueError) as exc:
            raise HTTPException(status_code=502, detail="Could not verify the YouTube feed") from exc
        get_store(request).record_audit(principal.user_id, "youtube.sync", "youtube_source",
                                        videos.SOURCE["id"], None, {"imported": imported})
        return {"imported": imported}

    @app.patch("/api/faculty/videos/{video_id}")
    def faculty_video_update(
        video_id: str, body: videos.VideoEdit, request: Request, response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin", "ta")),
        _: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        before = records.get("videos", video_id)
        if not before:
            raise HTTPException(status_code=404, detail="Video not found")
        try:
            item = videos.update_mapping(before, body)
        except ValueError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        records.put("videos", item)
        get_store(request).record_audit(principal.user_id, "youtube.review", "video",
                                        video_id, before, item)
        return item

    @app.get("/api/videos")
    def videos_by_topic(topic: str | None = None):
        return {"items": [v for v in records.list("videos") if v["status"] == "published"
                          and (topic is None or topic in v["assignedTopicIds"])]}

    # Phase 4: Doubt Hub attachments

    # ==================================================================
    @app.post("/api/doubts/attachments")
    async def doubts_attachment(
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        if request.app.state.minio_client is None:
            raise HTTPException(status_code=503, detail="Object storage is not configured")
        import uuid as _uuid
        import mimetypes

        body = await request.body()
        content_type = request.headers.get("content-type", "")
        if len(body) > 2 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="File too large (max 2 MB)")
        ext = mimetypes.guess_extension(content_type.split(";")[0].strip()) or ".bin"
        object_name = f"doubt_attachments/{principal.user_id}/{_uuid.uuid4()}{ext}"
        url = minio_presigned_put("assets", object_name)
        if not url:
            raise HTTPException(status_code=503, detail="Could not create upload URL")
        return {"url": url}

    # ==================================================================
    # Phase 4: Notification read acknowledgements
    # ==================================================================
    @app.post("/api/notifications/{notification_id}/read")
    def notification_mark_read(
        notification_id: str,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        if notification_id.startswith("ann:"):
            ann_id = notification_id[4:]
            item = records.get("announcements", ann_id)
            if not item or not _is_announcement_live(item, datetime.now(timezone.utc)):
                raise HTTPException(status_code=404, detail="Notification not found")
            records.put("announcement_reads", {"id": ann_id}, principal.user_id)
            return {"ok": True}
        if not request.app.state.doubt_store.mark_read(principal.user_id, notification_id):
            raise HTTPException(status_code=404, detail="Notification not found")
        return {"ok": True}

    @app.post("/api/notifications/read-all")
    def notifications_mark_all_read(
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        now = datetime.now(timezone.utc)
        request.app.state.doubt_store.mark_read(principal.user_id)
        for ann in records.list("announcements"):
            if _is_announcement_live(ann, now) and ann.get("id"):
                records.put("announcement_reads", {"id": ann["id"]}, principal.user_id)
        return {"ok": True}

    # ==================================================================
    # Phase 4: Lab Notebook
    # ==================================================================
    @app.get("/api/lab-notebook")
    def lab_notebook_list(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        entries = records.list("notebook", principal.user_id)
        entries.sort(key=lambda e: e["updatedAt"], reverse=True)
        return {"entries": entries}

    @app.post("/api/lab-notebook")
    def lab_notebook_save(
        body: dict,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        entry = {
            "id": body.get("id") or _new_uuid(),
            "experimentNumber": body.get("experimentNumber", ""),
            "experimentTitle": body.get("experimentTitle", ""),
            "date": body.get("date", ""),
            "aim": body.get("aim", ""),
            "icsUsed": body.get("icsUsed", ""),
            "status": body.get("status", "in-progress"),
            "components": body.get("components", ""),
            "circuitDetails": body.get("circuitDetails", ""),
            "truthTableNotes": body.get("truthTableNotes", ""),
            "observations": body.get("observations", ""),
            "results": body.get("results", ""),
            "facultyRemarks": None,
            "snapshot": body.get("snapshot"),
            "updatedAt": body.get("updatedAt", ""),
        }
        records.put("notebook", entry, principal.user_id)
        refresh_store = get_store(request)
        refresh_store.record_audit(
            actor_id=principal.user_id,
            action="lab_notebook.save",
            target_type="lab_notebook_entry",
            target_id=entry["id"],
            before_json=None,
            after_json={"experimentNumber": entry["experimentNumber"]},
            ip=request.client.host if request.client else None,
        )
        return entry

    @app.delete("/api/lab-notebook/{entry_id}")
    def lab_notebook_delete(
        entry_id: str,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        records.remove("notebook", entry_id, principal.user_id)
        return {"ok": True}

    # ==================================================================
    # Phase 4: Assignments
    # ==================================================================
    @app.get("/api/assignments")
    def assignments_list(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        items = []
        for a in records.list("assignments"):
            if principal.role == "student" and a["status"] != "published":
                continue
            items.append(a)
        items.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
        return {"items": items}

    @app.post("/api/assignments")
    def assignments_save(
        body: dict,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        item = {
            "id": body.get("id") or _new_uuid(),
            "title": body.get("title", ""),
            "description": body.get("description", ""),
            "unit": body.get("unit", 1),
            "topicId": body.get("topicId", ""),
            "co": body.get("co", "CO1"),
            "difficulty": body.get("difficulty", 1),
            "questionIds": body.get("questionIds", []),
            "resourceNotes": body.get("resourceNotes", ""),
            "maxMarks": body.get("maxMarks", 100),
            "startDate": body.get("startDate", ""),
            "deadline": body.get("deadline", ""),
            "status": body.get("status", "draft"),
            "createdAt": body.get("createdAt", ""),
            "updatedAt": body.get("updatedAt", ""),
        }
        records.put("assignments", item)
        get_store(request).record_audit(
            actor_id=principal.user_id,
            action="assignment.save",
            target_type="assignment",
            target_id=item["id"],
            before_json=None,
            after_json={"title": item["title"], "status": item["status"]},
            ip=request.client.host if request.client else None,
        )
        return item

    @app.delete("/api/assignments/{assignment_id}")
    def assignments_delete(
        assignment_id: str,
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        records.remove("assignments", assignment_id)
        return {"ok": True}

    @app.get("/api/assignments/submissions")
    def assignments_submissions(
        assignment_id: str | None = None,
        request: Request = None,
        principal: Principal = Depends(current_principal),
    ):
        items = []
        for s in records.list("assignment_submissions"):
            if assignment_id and s["assignmentId"] != assignment_id:
                continue
            if principal.role == "student" and s["studentId"] != principal.user_id:
                continue
            items.append(s)
        return {"submissions": items}

    @app.post("/api/assignments/{assignment_id}/submit")
    def assignments_submit(
        body: dict,
        assignment_id: str,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        assignment = records.get("assignments", assignment_id)
        if not assignment or assignment.get("status") != "published":
            raise HTTPException(status_code=404, detail="Assignment not found")
        sub = {
            "id": _new_uuid(),
            "assignmentId": assignment_id,
            "studentId": principal.user_id,
            "studentEmail": principal.email,
            "studentName": principal.name,
            "answerText": body.get("answerText", ""),
            "attachmentName": body.get("attachmentName", ""),
            "submittedAt": datetime.now(timezone.utc).isoformat(),
            "status": "submitted",
            "marks": None,
            "feedback": "",
        }
        records.put("assignment_submissions", sub)
        get_store(request).record_audit(
            actor_id=principal.user_id,
            action="assignment.submit",
            target_type="assignment_submission",
            target_id=sub["id"],
            before_json=None,
            after_json={"assignmentId": assignment_id},
            ip=request.client.host if request.client else None,
        )
        return sub

    # ==================================================================
    # Phase 4: Announcements
    # ==================================================================
    @app.get("/api/announcements")
    def announcements_list(
        request: Request,
        principal: Principal = Depends(current_principal),
    ):
        now = datetime.now(timezone.utc)
        read_ids = _announcement_read_ids(principal.user_id)
        items = []
        for a in records.list("announcements"):
            if principal.role == "student" and not _is_announcement_live(a, now):
                continue
            entry = dict(a)
            entry["publishAt"] = _announcement_timestamp(a)
            entry["readByMe"] = a["id"] in read_ids
            items.append(entry)
        items.sort(key=lambda x: x.get("publishAt", x.get("createdAt", "")), reverse=True)
        return {"items": items}

    @app.post("/api/announcements")
    def announcements_save(
        body: dict,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        now_iso = datetime.now(timezone.utc).isoformat()
        raw_publish_at = _parse_iso_utc(body.get("publishAt", ""))
        item = {
            "id": body.get("id") or _new_uuid(),
            "title": body.get("title", ""),
            "message": body.get("message", ""),
            "targetAudience": body.get("targetAudience", "all"),
            "priority": body.get("priority", "normal"),
            "publishAt": raw_publish_at.isoformat() if raw_publish_at else now_iso,
            "status": body.get("status", "published"),
            "createdBy": principal.user_id,
            "createdAt": (_parse_iso_utc(body.get("createdAt", "")) or datetime.now(timezone.utc)).isoformat(),
        }
        records.put("announcements", item)
        return item

    @app.post("/api/announcements/{announcement_id}/read")
    def announcements_mark_read(
        announcement_id: str,
        request: Request,
        principal: Principal = Depends(require_csrf),
    ):
        item = records.get("announcements", announcement_id)
        if not item or not _is_announcement_live(item, datetime.now(timezone.utc)):
            raise HTTPException(status_code=404, detail="Announcement not found")
        records.put("announcement_reads", {"id": announcement_id}, principal.user_id)
        return {"ok": True}

    # ==================================================================
    # Phase 4: EL Projects
    # ==================================================================
    @app.get("/api/faculty/projects")
    def faculty_projects(
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
    ):
        items = []
        for p in records.list("el_projects"):
            items.append(p)
        return {"batches": items}

    @app.post("/api/faculty/projects")
    def faculty_projects_save(
        body: dict,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        item = {
            "id": body.get("id") or _new_uuid(),
            "batchCode": body.get("batchCode", ""),
            "title": body.get("title", ""),
            "description": body.get("description", ""),
            "mentorEmail": body.get("mentorEmail", ""),
            "mentorName": body.get("mentorName", ""),
            "startDate": body.get("startDate", ""),
            "deadline": body.get("deadline", ""),
            "students": body.get("students", []),
            "phases": body.get("phases", []),
            "createdAt": body.get("createdAt", ""),
        }
        records.put("el_projects", item)
        return item

    @app.delete("/api/faculty/projects/{project_id}")
    def faculty_projects_delete(
        project_id: str,
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        records.remove("el_projects", project_id)
        return {"ok": True}

    # ==================================================================
    # Phase 4: Pilot metrics
    # ==================================================================
    @app.get("/api/faculty/pilot-metrics")
    def faculty_pilot_metrics(
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
    ):
        store = get_store(request)
        practice_store = request.app.state.practice_store
        doubt_store = request.app.state.doubt_store

        all_users = list(store.users_by_id.values())
        student_users = [u for u in all_users if u.role == "student"]
        onboarded = sum(1 for u in student_users if u.section is not None)
        active = sum(1 for u in student_users if u.status == "active")

        total_attempts = 0
        for u in student_users:
            total_attempts += len(practice_store.get_user_attempts(u.id))

        doubts = 0
        for t in doubt_store.threads.values():
            doubts += 1

        return {
            "source": "api",
            "targetRange": "30-50 juniors",
            "onboardedStudents": onboarded,
            "activeUsers": active,
            "questionsAttempted": total_attempts,
            "practiceCompletionPercent": None,
            "doubtsPosted": doubts,
            "doubtsResolved": sum(
                1 for t in doubt_store.threads.values() if t.state == "resolved"
            ),
            "aiTutorQueries": 0,
            "preLabCompleted": 0,
            "labNotebookEntries": len(
                records.list("notebook", principal.user_id)
            ),
        }

    # ==================================================================
    # Phase 4: AI Tutor audit queue
    # ==================================================================
    @app.get("/api/faculty/ai-review")
    def faculty_ai_review(
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
    ):
        tutor_store = request.app.state.tutor_store
        items = []
        reviews = {r["id"]: r for r in records.list("tutor_reviews")}
        for msg in tutor_store.messages.values():
            items.append(
                {
                    "responseId": msg.id,
                    "topicId": msg.topic,
                    "contextSummary": msg.prompt[:100],
                    "studentPrompt": msg.prompt,
                    "aiResponse": msg.reply,
                    "citations": msg.sources,
                    "reviewerEmail": None,
                    "accuracyRating": None,
                    "relevanceRating": None,
                    "citationCorrect": None,
                    "safetyRating": None,
                    "comments": msg.feedback_reason or "",
                    "failureCategory": "",
                    "status": "Pending",
                    **reviews.get(msg.id, {}),
                    "createdAt": msg.created_at.isoformat(),
                }
            )
        return {"items": items}

    @app.post("/api/faculty/ai-review/{response_id}")
    def faculty_ai_review_save(
        body: dict,
        response_id: str,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        tutor_store = request.app.state.tutor_store
        msg = tutor_store.messages.get(response_id)
        if not msg:
            raise HTTPException(404, "Unknown response")
        fields = ("accuracyRating", "relevanceRating", "citationCorrect", "safetyRating",
                  "comments", "failureCategory", "status")
        records.put("tutor_reviews", {"id": response_id, "reviewerEmail": principal.email,
                                     **{k: body[k] for k in fields if k in body}})
        return {"ok": True}

    # ==================================================================
    # Phase 4: Pilot feedback
    # ==================================================================
    @app.get("/api/faculty/pilot-feedback")
    def faculty_pilot_feedback(
        request: Request,
        principal: Principal = Depends(require_roles("faculty", "admin")),
    ):
        return {"notes": records.list("pilot")}

    @app.post("/api/faculty/pilot-feedback")
    def faculty_pilot_feedback_save(
        body: dict,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_roles("faculty", "admin")),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        note = {
            "id": body.get("id") or _new_uuid(),
            "participantRole": body.get("participantRole", "student"),
            "summary": body.get("summary", ""),
            "category": body.get("category", "onboarding"),
            "createdAt": body.get("createdAt", ""),
        }
        records.put("pilot", note)
        return note

    # ==================================================================
    # Phase 4: Admin allowlist removal
    # ==================================================================
    @app.delete("/api/admin/allowlist/{email}")
    def admin_allowlist_remove(
        email: str,
        request: Request,
        response: Response,
        principal: Principal = Depends(require_owner_admin()),
        __: Principal = Depends(require_csrf),
    ):
        _enforce_rate_limit(request, response, "auth_mutate", principal.user_id)
        store = get_store(request)
        normalized = email.strip().lower()
        before = store.roles().get(normalized)
        if before is None:
            raise HTTPException(status_code=404, detail="Allowlist entry not found")
        settings = get_settings(request)
        if normalized in settings.admin_emails or normalized == settings.owner_admin_email.strip().lower():
            raise HTTPException(status_code=409, detail="Manage bootstrap admins through configuration")
        store.change_role(normalized, None, [], principal.user_id, request.client.host if request.client else None)
        return {"ok": True, "email": normalized}

    register_materials(app, records, _enforce_rate_limit)
    return app


app = create_app()
