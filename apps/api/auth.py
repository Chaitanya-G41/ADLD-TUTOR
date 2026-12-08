"""Server-side authentication, Google ID token verification, CSRF, and RBAC."""
from dataclasses import dataclass
import hmac
from fastapi import Cookie, Depends, Header, HTTPException, Request
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from config import Settings, load_settings
from store import InMemoryAuthStore, SessionRecord, UserRecord

SESSION_COOKIE_NAME = "adld_session"
ALLOWED_DOMAIN = "rvce.edu.in"


@dataclass(frozen=True)
class Principal:
    user_id: str
    email: str
    name: str
    role: str
    section: str | None
    totp_verified: bool
    csrf_token: str


def validate_rvce_claims(claims: dict) -> tuple[str, str]:
    """Enforce exact @rvce.edu.in email, hosted domain claim, and verified email."""
    if claims.get("email_verified") is not True:
        raise HTTPException(status_code=401, detail="Verified college email required")

    email = str(claims.get("email", "")).strip().lower()
    if "@" not in email:
        raise HTTPException(status_code=401, detail="Invalid email claim")

    local_part, domain = email.rsplit("@", 1)
    if not local_part or domain != ALLOWED_DOMAIN:
        raise HTTPException(status_code=403, detail="Only @rvce.edu.in accounts are allowed")

    hosted_domain = str(claims.get("hd", "")).strip().lower()
    if hosted_domain != ALLOWED_DOMAIN:
        raise HTTPException(status_code=403, detail="Hosted domain must be rvce.edu.in")

    name = str(claims.get("name") or local_part).strip()
    return email, name


def verify_google_id_token(token: str, client_id: str) -> dict:
    """Verify Google Sign-In ID token signature, issuer, audience, and expiry."""
    if not client_id:
        raise HTTPException(status_code=503, detail="Google Sign-In is not configured")
    try:
        claims = google_id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            audience=client_id,
        )
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid Google ID token")

    if claims.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(status_code=401, detail="Invalid token issuer")
    return claims


def get_settings(request: Request) -> Settings:
    return getattr(request.app.state, "settings", None) or load_settings()


def get_store(request: Request) -> InMemoryAuthStore:
    return request.app.state.auth_store


def current_principal(
    request: Request,
    session_cookie: str | None = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> Principal:
    if not session_cookie:
        raise HTTPException(status_code=401, detail="Sign-in required")

    store = get_store(request)
    settings = get_settings(request)
    resolved = store.get_session(session_cookie, settings.idle_timeout_seconds)
    if not resolved:
        raise HTTPException(status_code=401, detail="Session expired or user deactivated")

    session, user = resolved
    return _to_principal(session, user)


def _to_principal(session: SessionRecord, user: UserRecord) -> Principal:
    return Principal(
        user_id=user.id,
        email=user.email,
        name=user.name,
        role=user.role,
        section=user.section,
        totp_verified=session.totp_verified,
        csrf_token=session.csrf_token,
    )


def require_csrf(
    principal: Principal = Depends(current_principal),
    x_csrf_token: str | None = Header(default=None, alias="X-CSRF-Token"),
) -> Principal:
    if not x_csrf_token or not hmac.compare_digest(principal.csrf_token, x_csrf_token):
        raise HTTPException(status_code=403, detail="Invalid CSRF token")
    return principal


def require_roles(*roles: str, require_admin_totp: bool = True):
    def dependency(principal: Principal = Depends(current_principal)) -> Principal:
        if principal.role not in roles:
            raise HTTPException(status_code=403, detail="Insufficient role")
        if require_admin_totp and principal.role == "admin" and not principal.totp_verified:
            raise HTTPException(status_code=403, detail="Admin TOTP verification required")
        return principal

    return dependency
