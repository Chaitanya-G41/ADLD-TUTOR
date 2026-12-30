"""Server-side authentication, session verification, CSRF, and RBAC."""
from dataclasses import dataclass
import hmac
from fastapi import Cookie, Depends, Header, HTTPException, Request

from config import ALLOWED_DOMAIN, Settings, load_settings
from store import InMemoryAuthStore, SessionRecord, UserRecord

SESSION_COOKIE_NAME = "adld_session"


@dataclass(frozen=True)
class Principal:
    user_id: str
    email: str
    name: str
    role: str
    section: str | None
    totp_verified: bool
    csrf_token: str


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
    def dependency(
        request: Request,
        principal: Principal = Depends(current_principal),
    ) -> Principal:
        if principal.role not in roles:
            raise HTTPException(status_code=403, detail="Insufficient role")
        if (
            require_admin_totp
            and get_settings(request).admin_require_totp
            and principal.role == "admin"
            and not principal.totp_verified
        ):
            raise HTTPException(status_code=403, detail="Admin TOTP verification required")
        return principal

    return dependency


def require_owner_admin(require_admin_totp: bool = True):
    role_check = require_roles("admin", require_admin_totp=require_admin_totp)

    def dependency(
        request: Request,
        principal: Principal = Depends(role_check),
    ) -> Principal:
        owner = get_settings(request).owner_admin_email.strip().lower()
        if owner and principal.email.strip().lower() != owner:
            raise HTTPException(
                status_code=403,
                detail="Only the primary course administrator can access this resource",
            )
        return principal

    return dependency
