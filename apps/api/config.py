"""Application configuration loaded from environment variables."""
from dataclasses import dataclass
import os


@dataclass(frozen=True)
class Settings:
    google_client_id: str
    database_url: str
    redis_url: str
    public_origin: str
    admin_emails: frozenset[str]
    cookie_secure: bool
    session_ttl_seconds: int = 60 * 60 * 24 * 7  # 7 days absolute
    idle_timeout_seconds: int = 60 * 60 * 4      # 4 hours idle


def load_settings() -> Settings:
    raw_admins = os.getenv("ADMIN_EMAILS", "")
    admins = frozenset(
        email.strip().lower()
        for email in raw_admins.split(",")
        if email.strip()
    )
    origin = os.getenv("PUBLIC_ORIGIN", "http://localhost:5173")
    return Settings(
        google_client_id=os.getenv("GOOGLE_CLIENT_ID", ""),
        database_url=os.getenv("DATABASE_URL", ""),
        redis_url=os.getenv("REDIS_URL", ""),
        public_origin=origin,
        admin_emails=admins,
        cookie_secure=origin.startswith("https://"),
    )
