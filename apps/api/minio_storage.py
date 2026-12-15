"""MinIO object storage client for sketch / asset uploads.

Gracefully degrades when ``MINIO_ENDPOINT``/``MINIO_ACCESS_KEY``/
``MINIO_SECRET_KEY`` are not configured or the ``minio`` package is not
installed (local dev / CI). All helpers return ``None`` / no-op when the
client is unavailable so callers never crash.
"""
from __future__ import annotations

import os
from typing import Optional

BUCKET_SKETCHES = "sketches"
BUCKET_ASSETS = "assets"

_client = None


def _minio_class():
    try:
        from minio import Minio  # type: ignore

        return Minio
    except Exception:
        return None


def get_minio_client():
    """Return a cached MinIO client, or None when not configured/available."""
    global _client
    if _client is not None:
        return _client
    Minio = _minio_class()
    if Minio is None:
        return None
    endpoint = os.getenv("MINIO_ENDPOINT", "")
    access_key = os.getenv("MINIO_ACCESS_KEY", "")
    secret_key = os.getenv("MINIO_SECRET_KEY", "")
    if not (endpoint and access_key and secret_key):
        return None
    secure = os.getenv("MINIO_SECURE", "0").lower() in ("1", "true", "yes")
    try:
        _client = Minio(
            endpoint,
            access_key=access_key,
            secret_key=secret_key,
            secure=secure,
        )
    except Exception:
        _client = None
    return _client


def ensure_buckets() -> list[str]:
    """Create the ``sketches`` and ``assets`` buckets if MinIO is configured.

    Returns the list of buckets that were created (empty when MinIO is not
    available). Safe to call on FastAPI startup.
    """
    client = get_minio_client()
    if client is None:
        return []
    created: list[str] = []
    for bucket in (BUCKET_SKETCHES, BUCKET_ASSETS):
        try:
            if not client.bucket_exists(bucket):
                client.make_bucket(bucket)
                created.append(bucket)
        except Exception:
            # Bucket may already exist or MinIO may be unreachable; keep going.
            pass
    return created


def presigned_put(bucket: str, object_name: str, expires_seconds: int = 900) -> Optional[str]:
    """Return a presigned PUT URL for direct client-side upload, or None."""
    client = get_minio_client()
    if client is None:
        return None
    try:
        return client.presigned_put_object(bucket, object_name, expires=expires_seconds)  # type: ignore[attr-defined]
    except Exception:
        return None


def presigned_get(bucket: str, object_name: str, expires_seconds: int = 900) -> Optional[str]:
    """Return a presigned GET URL for direct client-side download, or None."""
    client = get_minio_client()
    if client is None:
        return None
    try:
        return client.presigned_get_object(bucket, object_name, expires=expires_seconds)  # type: ignore[attr-defined]
    except Exception:
        return None
