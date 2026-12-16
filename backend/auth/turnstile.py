"""
Cloudflare Turnstile server-side verification (`siteverify`).

The check is behind the TURNSTILE_ENFORCE flag (off unless set to `true`), so
shipping this code changes no behavior. When the flag is on it fails closed in
production: a missing secret, a missing token, a rejected token or a
verification outage all refuse the request. Outside production a missing secret
falls back to Cloudflare's public always-pass test secret.

Tokens are single-use: Cloudflare invalidates a token after its first
`siteverify` call. The token and the secret are never logged.

Only interactive browser endpoints use this check (the login). The hosted MCP
service and every client that is not a browser receive no challenge.
"""
import logging
from dataclasses import dataclass
from enum import Enum
from typing import Optional, Tuple

import httpx

logger = logging.getLogger(__name__)

TURNSTILE_VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

# Public Cloudflare test secret ("always passes"), documented by Cloudflare. Never a real key.
TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA"

# Cloudflare caps a token at 2048 characters
MAX_TOKEN_LENGTH = 2048
DEFAULT_TIMEOUT_SECONDS = 3.0


class TurnstileFailure(str, Enum):
    """Why a request was refused."""

    SECRET_MISSING = "secret_missing"
    TOKEN_MISSING = "token_missing"
    REJECTED = "rejected"
    UNAVAILABLE = "unavailable"


@dataclass(frozen=True)
class TurnstileResult:
    """Outcome of a verification."""

    ok: bool
    reason: Optional[TurnstileFailure] = None
    codes: Tuple[str, ...] = ()


_OK = TurnstileResult(ok=True)


def _refuse(reason: TurnstileFailure, *codes: str) -> TurnstileResult:
    return TurnstileResult(ok=False, reason=reason, codes=tuple(codes))


async def verify_turnstile(
    token: Optional[str],
    remote_ip: Optional[str],
    *,
    secret: Optional[str],
    production: bool,
    expected_action: Optional[str] = None,
    client: Optional[httpx.AsyncClient] = None,
    timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS,
) -> TurnstileResult:
    """Verify a Turnstile token with Cloudflare.

    Args:
        token: Token produced by the widget in the browser.
        remote_ip: Visitor address (from `CF-Connecting-IP`), sent as `remoteip`.
        secret: TURNSTILE_SECRET_KEY, or None when unset.
        production: True in production (no test-secret fallback).
        expected_action: Action the widget was rendered with. Checked only when
            Cloudflare returns one.
        client: HTTP client (tests inject a mock transport).
        timeout_seconds: Maximum wait for Cloudflare.

    Returns:
        `TurnstileResult`; any doubt is a refusal.
    """
    effective_secret = (secret or "").strip() or (None if production else TURNSTILE_TEST_SECRET)
    if effective_secret is None:
        return _refuse(TurnstileFailure.SECRET_MISSING)

    cleaned = (token or "").strip()
    if not cleaned:
        return _refuse(TurnstileFailure.TOKEN_MISSING)
    if len(cleaned) > MAX_TOKEN_LENGTH:
        return _refuse(TurnstileFailure.REJECTED, "token-too-long")

    form = {"secret": effective_secret, "response": cleaned}
    if remote_ip:
        form["remoteip"] = remote_ip

    owns_client = client is None
    http = client or httpx.AsyncClient()
    try:
        response = await http.post(TURNSTILE_VERIFY_URL, data=form, timeout=timeout_seconds)
        if response.status_code != 200:
            return _refuse(TurnstileFailure.UNAVAILABLE, f"http-{response.status_code}")
        payload = response.json()
    except (httpx.HTTPError, ValueError):
        return _refuse(TurnstileFailure.UNAVAILABLE, "network")
    finally:
        if owns_client:
            await http.aclose()

    if not isinstance(payload, dict):
        return _refuse(TurnstileFailure.UNAVAILABLE, "invalid-response")
    raw_codes = payload.get("error-codes")
    codes = tuple(c for c in raw_codes if isinstance(c, str))[:5] if isinstance(raw_codes, list) else ()
    if payload.get("success") is not True:
        # `internal-error` is a Cloudflare-side fault, not a verdict on the visitor
        if "internal-error" in codes:
            return _refuse(TurnstileFailure.UNAVAILABLE, *codes)
        return _refuse(TurnstileFailure.REJECTED, *codes)
    action = payload.get("action")
    if expected_action and isinstance(action, str) and action and action != expected_action:
        return _refuse(TurnstileFailure.REJECTED, "action-mismatch")
    return _OK
