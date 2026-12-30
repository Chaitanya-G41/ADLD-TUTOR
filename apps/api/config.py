"""Application configuration loaded from environment variables."""
from dataclasses import dataclass
import os
import re

ALLOWED_DOMAIN = "rvce.edu.in"
PRIMARY_ADMIN_EMAIL = "asnemitha.cd25@rvce.edu.in"


def _clean_redis_url(raw: str) -> str:
    url = raw.strip().strip('"').strip("'")
    match = re.search(r"rediss?://\S+", url)
    if match:
        return match.group(0)
    if url.startswith("rediss:") and not url.startswith("rediss://"):
        return "rediss://" + url[len("rediss:"):].lstrip("/")
    if url.startswith("redis:") and not url.startswith("redis://"):
        return "redis://" + url[len("redis:"):].lstrip("/")
    return url


@dataclass(frozen=True)
class Settings:
    database_url: str
    redis_url: str
    public_origin: str
    admin_emails: frozenset[str]
    cookie_secure: bool
    admin_require_totp: bool = False
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_from: str = ""
    smtp_use_tls: bool = True
    email_webhook_url: str = ""
    email_webhook_secret: str = ""
    brevo_api_key: str = ""
    session_ttl_seconds: int = 60 * 60 * 24 * 7  # 7 days absolute
    idle_timeout_seconds: int = 60 * 60 * 4      # 4 hours idle
    owner_admin_email: str = PRIMARY_ADMIN_EMAIL


def load_settings() -> Settings:
    raw_admins = os.getenv("ADMIN_EMAILS", "")
    admins = frozenset(
        email.strip().lower()
        for email in raw_admins.split(",")
        if email.strip()
    )
    origin = os.getenv("PUBLIC_ORIGIN", "http://localhost:5173")
    return Settings(
        database_url=os.getenv("DATABASE_URL", "").strip(),
        redis_url=_clean_redis_url(os.getenv("REDIS_URL", "")),
        public_origin=origin,
        admin_emails=admins,
        cookie_secure=origin.startswith("https://"),
        admin_require_totp=os.getenv("ADMIN_REQUIRE_TOTP", "").strip().lower() == "true",
        smtp_host=os.getenv("SMTP_HOST", "").strip(),
        smtp_port=int(os.getenv("SMTP_PORT", "587")),
        smtp_user=os.getenv("SMTP_USER", "").strip(),
        smtp_password=os.getenv("SMTP_PASSWORD", ""),
        smtp_from=os.getenv("SMTP_FROM", "").strip(),
        smtp_use_tls=os.getenv("SMTP_USE_TLS", "true").strip().lower() != "false",
        email_webhook_url=os.getenv("EMAIL_WEBHOOK_URL", "").strip(),
        email_webhook_secret=os.getenv("EMAIL_WEBHOOK_SECRET", "").strip(),
        brevo_api_key=os.getenv("BREVO_API_KEY", "").strip(),
    )
