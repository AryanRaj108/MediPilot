"""Security helpers: JWT verification, Fernet OAuth encryption, upload validation, rate limiting."""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import time
import uuid
from collections import defaultdict, deque
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import jwt
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

bearer_scheme = HTTPBearer(auto_error=False)

ALLOWED_UPLOAD_MIME_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
}
MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

# Stable ephemeral dev secret for local demo mode only (never used when SUPABASE_JWT_SECRET is set)
_LOCAL_DEV_JWT_SECRET = os.getenv("LOCAL_DEV_JWT_SECRET") or Fernet.generate_key().decode()
_LOCAL_DEV_FERNET_KEY = Fernet.generate_key()


@dataclass
class AuthenticatedUser:
    user_id: str
    email: str
    full_name: str
    role: str = "patient"  # "patient" | "pharmacist" | "admin"
    is_demo: bool = False


def is_demo_mode() -> bool:
    """Return True if Supabase credentials are not configured and DEMO_MODE is enabled."""
    has_supabase = bool(os.getenv("SUPABASE_URL") and os.getenv("SUPABASE_SERVICE_KEY"))
    if has_supabase:
        return False
    return os.getenv("DEMO_MODE", "true").lower() in ("1", "true", "yes")


def _get_fernet() -> Fernet:
    key = os.getenv("TOKEN_ENCRYPTION_KEY", "").strip()
    if key:
        return Fernet(key.encode() if isinstance(key, str) else key)
    if is_demo_mode():
        return Fernet(_LOCAL_DEV_FERNET_KEY)
    raise RuntimeError("TOKEN_ENCRYPTION_KEY must be set in production mode.")


def encrypt_token(plaintext: str) -> str:
    """Encrypt an OAuth access/refresh token using Fernet symmetric encryption."""
    if not plaintext:
        return ""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_token(ciphertext: str) -> str:
    """Decrypt a Fernet-encrypted OAuth token."""
    if not ciphertext:
        return ""
    try:
        return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except InvalidToken as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to decrypt stored credential.",
        ) from exc


def create_demo_jwt(user_id: str, email: str, full_name: str, role: str = "patient") -> str:
    """Issue a signed JWT for local Demo Mode login (Patient or Pharmacist)."""
    now = int(time.time())
    payload = {
        "sub": user_id,
        "email": email,
        "user_metadata": {"full_name": full_name},
        "app_role": role,
        "iat": now,
        "exp": now + 60 * 60 * 24,
        "iss": "medipilot-demo",
    }
    return jwt.encode(payload, _LOCAL_DEV_JWT_SECRET, algorithm="HS256")


def decode_user_jwt(token: str) -> AuthenticatedUser:
    """Verify a Supabase JWT (or local demo JWT when in Demo Mode)."""
    supabase_secret = os.getenv("SUPABASE_JWT_SECRET", "").strip()
    if supabase_secret:
        try:
            payload = jwt.decode(
                token,
                supabase_secret,
                algorithms=["HS256"],
                options={"verify_aud": False},
            )
            sub = payload.get("sub")
            if not sub:
                raise HTTPException(status_code=401, detail="Invalid token subject.")
            meta = payload.get("user_metadata") or {}
            return AuthenticatedUser(
                user_id=sub,
                email=payload.get("email", ""),
                full_name=meta.get("full_name") or payload.get("email") or "Patient",
                role=payload.get("app_role", "patient"),
                is_demo=False,
            )
        except jwt.PyJWTError as exc:
            raise HTTPException(status_code=401, detail=f"Invalid or expired token: {exc}") from exc

    if is_demo_mode():
        try:
            payload = jwt.decode(token, _LOCAL_DEV_JWT_SECRET, algorithms=["HS256"])
            meta = payload.get("user_metadata") or {}
            return AuthenticatedUser(
                user_id=payload["sub"],
                email=payload.get("email", "demo@medipilot.local"),
                full_name=meta.get("full_name", "Demo User"),
                role=payload.get("app_role", "patient"),
                is_demo=True,
            )
        except jwt.PyJWTError as exc:
            raise HTTPException(status_code=401, detail=f"Invalid demo token: {exc}") from exc

    raise HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="SUPABASE_JWT_SECRET is not configured.",
    )


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
) -> AuthenticatedUser:
    """FastAPI dependency requiring an authenticated Bearer token."""
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authorization Bearer token is required.",
        )
    return decode_user_jwt(credentials.credentials)


def sanitize_filename(filename: Optional[str]) -> str:
    """Strip directory traversal and unsafe characters from uploaded filenames."""
    base = Path(filename or "prescription").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]", "_", base).strip("._")
    if not cleaned:
        cleaned = f"prescription_{uuid.uuid4().hex[:8]}"
    return cleaned[:100]


def validate_prescription_upload(content_type: Optional[str], data: bytes) -> str:
    """Validate prescription MIME type and byte size (max 5 MB)."""
    mime = (content_type or "").split(";")[0].strip().lower()
    if mime not in ALLOWED_UPLOAD_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported file type. Upload a JPG, PNG, WebP image, or PDF.",
        )
    if len(data) == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Prescription file exceeds the 5 MB size limit.",
        )
    return mime


def sign_local_file_token(storage_path: str, ttl_seconds: int = 300) -> str:
    """Create a short-lived HMAC signature for viewing a private local upload."""
    expires = int(time.time()) + ttl_seconds
    msg = f"{storage_path}:{expires}".encode("utf-8")
    sig = hmac.new(_LOCAL_DEV_JWT_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return f"{expires}.{sig}"


def verify_local_file_token(storage_path: str, token: str) -> bool:
    """Verify an HMAC signed URL token for private local storage."""
    try:
        expires_str, sig = token.split(".", 1)
        expires = int(expires_str)
    except ValueError:
        return False
    if time.time() > expires:
        return False
    msg = f"{storage_path}:{expires}".encode("utf-8")
    expected = hmac.new(_LOCAL_DEV_JWT_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)


class SlidingWindowRateLimiter:
    """Simple per-key sliding-window rate limiter for sensitive endpoints."""

    def __init__(self, max_requests: int, window_seconds: int) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        bucket = self._hits[key]
        cutoff = now - self.window_seconds
        while bucket and bucket[0] < cutoff:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Rate limit exceeded. Please wait a moment before retrying.",
            )
        bucket.append(now)

    def reset(self) -> None:
        self._hits.clear()


chat_rate_limiter = SlidingWindowRateLimiter(max_requests=25, window_seconds=60)
upload_rate_limiter = SlidingWindowRateLimiter(max_requests=10, window_seconds=60)


def rate_limit_key(request: Request, user: AuthenticatedUser) -> str:
    client_host = request.client.host if request.client else "unknown"
    return f"{user.user_id}:{client_host}"
