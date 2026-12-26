"""Password hashing (PBKDF2-HMAC-SHA256) and @rvce.edu.in Email OTP delivery."""
from email.message import EmailMessage
from email.utils import parseaddr
import hashlib
import hmac
import logging
import secrets
import smtplib
from fastapi import HTTPException
import requests

from config import ALLOWED_DOMAIN, Settings

PBKDF2_ITERATIONS = 310_000
OTP_TTL_SECONDS = 600
OTP_MAX_ATTEMPTS = 5


def normalize_rvce_email(raw_email: str) -> str:
    """Validate syntax and enforce exact @rvce.edu.in email domain."""
    email = str(raw_email or "").strip().lower()
    if not email or email.count("@") != 1 or any(ch.isspace() for ch in email):
        raise HTTPException(status_code=400, detail="Enter a valid @rvce.edu.in email address")
    local_part, domain = email.rsplit("@", 1)
    if not local_part or domain != ALLOWED_DOMAIN:
        raise HTTPException(status_code=403, detail="Only @rvce.edu.in accounts are allowed")
    return email


def validate_password(password: str) -> str:
    if len(password) < 8 or len(password.encode("utf-8")) > 128:
        raise HTTPException(
            status_code=422,
            detail="Password must be between 8 and 128 characters",
        )
    return password


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str | None) -> bool:
    if not stored_hash:
        return False
    parts = stored_hash.split("$")
    if len(parts) != 4 or parts[0] != "pbkdf2_sha256":
        return False
    try:
        iterations = int(parts[1])
        salt = bytes.fromhex(parts[2])
        expected = bytes.fromhex(parts[3])
    except ValueError:
        return False
    candidate = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, iterations)
    return hmac.compare_digest(candidate, expected)


def generate_otp_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_otp_code(email: str, purpose: str, code: str) -> str:
    payload = f"{email.strip().lower()}:{purpose}:{code.strip()}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def send_otp_email(email: str, code: str, purpose: str, settings: Settings) -> dict[str, str]:
    """Send 6-digit OTP via SMTP when configured, or print to terminal in local HTTP dev."""
    subject = (
        "ADLD Tutor — Verify your RVCE email"
        if purpose == "register"
        else "ADLD Tutor — Password reset code"
    )
    body = (
        f"Your CS234AI ADLD Tutor verification code is: {code}\n\n"
        "This code expires in 10 minutes. Do not share it with anyone."
    )

    if settings.email_webhook_url:
        try:
            resp = requests.post(
                settings.email_webhook_url,
                json={
                    "to": email,
                    "subject": subject,
                    "body": body,
                    "secret": settings.email_webhook_secret,
                },
                timeout=12,
                allow_redirects=True,
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"Webhook HTTP {resp.status_code}")
            try:
                payload = resp.json()
                if isinstance(payload, dict) and payload.get("ok") is False:
                    raise RuntimeError(payload.get("error") or "Webhook rejected email")
            except ValueError:
                pass
        except Exception as exc:
            logging.warning("Webhook OTP delivery failed: %s", exc)
            raise HTTPException(status_code=502, detail="Could not deliver OTP email") from exc
        return {"delivered": "webhook"}

    if settings.brevo_api_key:
        sender_name, sender_addr = parseaddr(settings.smtp_from or settings.smtp_user or f"no-reply@{ALLOWED_DOMAIN}")
        try:
            resp = requests.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": settings.brevo_api_key,
                    "Content-Type": "application/json",
                },
                json={
                    "sender": {"name": sender_name or "ADLD Tutor", "email": sender_addr},
                    "to": [{"email": email}],
                    "subject": subject,
                    "textContent": body,
                },
                timeout=12,
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"Brevo HTTP {resp.status_code}: {resp.text[:200]}")
        except Exception as exc:
            logging.warning("Brevo OTP delivery failed: %s", exc)
            raise HTTPException(status_code=502, detail="Could not deliver OTP email") from exc
        return {"delivered": "brevo"}

    if settings.smtp_host:
        msg = EmailMessage()
        msg["Subject"] = subject
        msg["From"] = settings.smtp_from or settings.smtp_user or f"no-reply@{ALLOWED_DOMAIN}"
        msg["To"] = email
        msg.set_content(body)
        try:
            if settings.smtp_port == 465 and not settings.smtp_use_tls:
                with smtplib.SMTP_SSL(settings.smtp_host, settings.smtp_port, timeout=10) as client:
                    if settings.smtp_user:
                        client.login(settings.smtp_user, settings.smtp_password)
                    client.send_message(msg)
            else:
                with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=10) as client:
                    if settings.smtp_use_tls:
                        client.starttls()
                    if settings.smtp_user:
                        client.login(settings.smtp_user, settings.smtp_password)
                    client.send_message(msg)
        except Exception as exc:
            logging.warning("SMTP OTP delivery failed: %s", exc)
            raise HTTPException(status_code=502, detail="Could not deliver OTP email") from exc
        return {"delivered": "smtp"}

    if settings.public_origin.startswith("https://"):
        raise HTTPException(
            status_code=503,
            detail="Email OTP delivery is not configured on this server",
        )

    print(f"[ADLD OTP] ({purpose}) {email} -> {code}", flush=True)
    return {"delivered": "console"}
