"""Pure-stdlib RFC 6238 TOTP verification for admin sessions."""
import base64
import hashlib
import hmac
import secrets
import struct
import time


def generate_totp_secret(length: int = 20) -> str:
    """Return a base32-encoded TOTP secret."""
    return base64.b32encode(secrets.token_bytes(length)).decode("ascii").rstrip("=")


def _totp_at(secret: str, counter: int, digits: int = 6) -> str:
    padded = secret.upper() + "=" * ((8 - len(secret) % 8) % 8)
    key = base64.b32decode(padded, casefold=True)
    msg = struct.pack(">Q", counter)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    code = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(code % (10**digits)).zfill(digits)


def verify_totp(secret: str, code: str, window: int = 1, now: float | None = None) -> bool:
    """Verify a 6-digit TOTP code within +/- window 30-second steps."""
    if not secret or not code or not code.isdigit() or len(code) != 6:
        return False
    timestamp = int(now if now is not None else time.time())
    counter = timestamp // 30
    return any(
        hmac.compare_digest(_totp_at(secret, counter + offset), code)
        for offset in range(-window, window + 1)
    )
