"""
Cloudflare Turnstile on the login: the verification module and the flag.

TURNSTILE_ENFORCE is off by default, so the first group checks that the login is
unchanged (non-regression). The others run with the flag on and Cloudflare replaced
by an httpx mock transport: no test reaches the network.
"""
import logging
from typing import Callable, List

import httpx
import pytest

import config
from auth.turnstile import (
    TURNSTILE_TEST_SECRET,
    TURNSTILE_VERIFY_URL,
    TurnstileFailure,
    verify_turnstile,
)
from tests.demo_account import TEST_DEMO_EMAIL, TEST_DEMO_PASSWORD

LOGIN_URL = "/api/v1/auth/login"
RULES_URL = "/api/v1/rules"
SECRET_TOKEN = "SECRET-TOKEN-VALUE"
REAL_ASYNC_CLIENT = httpx.AsyncClient


def _credentials(**extra: object) -> dict:
    return {"email": TEST_DEMO_EMAIL, "password": TEST_DEMO_PASSWORD, **extra}


def _mock_client(handler: Callable[[httpx.Request], httpx.Response]) -> httpx.AsyncClient:
    return REAL_ASYNC_CLIENT(transport=httpx.MockTransport(handler))


def _cloudflare(monkeypatch: pytest.MonkeyPatch, handler: Callable[[httpx.Request], httpx.Response]) -> List[httpx.Request]:
    """Route every Turnstile call of the application to `handler`; returns the requests seen."""
    seen: List[httpx.Request] = []

    def recording(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return handler(request)

    monkeypatch.setattr("auth.turnstile.httpx.AsyncClient", lambda: _mock_client(recording))
    return seen


def _ok(_request: httpx.Request) -> httpx.Response:
    return httpx.Response(200, json={"success": True})


def _enforce(monkeypatch: pytest.MonkeyPatch, *, secret: str | None = "prod-secret", env: str = "production") -> None:
    monkeypatch.setattr(config, "TURNSTILE_ENFORCE", True)
    monkeypatch.setattr(config, "TURNSTILE_SECRET_KEY", secret)
    monkeypatch.setattr(config, "NODE_ENV", env)


def _form(request: httpx.Request) -> dict:
    return dict(pair.split("=", 1) for pair in request.content.decode().split("&"))


class TestFlagOff:
    """Default state: shipping the code changes nothing."""

    def test_should_not_enforce_by_default(self):
        assert config.TURNSTILE_ENFORCE is False

    def test_should_log_in_without_token_and_never_call_cloudflare(self, anonymous_client, monkeypatch):
        seen = _cloudflare(monkeypatch, _ok)

        response = anonymous_client.post(LOGIN_URL, json=_credentials())

        assert (response.status_code, seen) == (200, [])

    def test_should_ignore_a_token_when_present(self, anonymous_client, monkeypatch):
        seen = _cloudflare(monkeypatch, _ok)

        response = anonymous_client.post(LOGIN_URL, json=_credentials(turnstile_token="whatever"))

        assert (response.status_code, seen) == (200, [])

    def test_should_still_answer_401_for_wrong_credentials(self, anonymous_client):
        response = anonymous_client.post(LOGIN_URL, json={"email": TEST_DEMO_EMAIL, "password": "wrong"})

        assert response.status_code == 401

    def test_should_still_reject_unknown_fields(self, anonymous_client):
        response = anonymous_client.post(LOGIN_URL, json=_credentials(unexpected="x"))

        assert response.status_code == 422

    def test_should_not_challenge_other_endpoints(self, api_client, monkeypatch):
        _enforce(monkeypatch)
        seen = _cloudflare(monkeypatch, _ok)

        response = api_client.get(RULES_URL)

        assert (response.status_code, seen) == (200, [])


class TestFlagParsing:
    @pytest.mark.parametrize("raw, expected", [(None, False), ("", False), ("false", False), ("FALSE", False), ("true", True), (" True ", True)])
    def test_should_parse_the_flag(self, monkeypatch, raw, expected):
        if raw is None:
            monkeypatch.delenv("TURNSTILE_ENFORCE", raising=False)
        else:
            monkeypatch.setenv("TURNSTILE_ENFORCE", raw)

        assert config._optional_flag("TURNSTILE_ENFORCE") is expected

    @pytest.mark.parametrize("raw", ["1", "yes", "on", "enabled"])
    def test_should_refuse_an_ambiguous_value(self, monkeypatch, raw):
        monkeypatch.setenv("TURNSTILE_ENFORCE", raw)

        with pytest.raises(ValueError, match="TURNSTILE_ENFORCE"):
            config._optional_flag("TURNSTILE_ENFORCE")


class TestLoginWithFlagOn:
    def test_should_log_in_when_cloudflare_accepts_the_token(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch)
        seen = _cloudflare(monkeypatch, _ok)

        response = anonymous_client.post(LOGIN_URL, json=_credentials(turnstile_token=SECRET_TOKEN))

        assert (response.status_code, len(seen)) == (200, 1)
        assert str(seen[0].url) == TURNSTILE_VERIFY_URL
        form = _form(seen[0])
        assert (form["secret"], form["response"]) == ("prod-secret", SECRET_TOKEN)

    def test_should_send_the_cloudflare_visitor_address_as_remoteip(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch)
        seen = _cloudflare(monkeypatch, _ok)

        anonymous_client.post(
            LOGIN_URL, json=_credentials(turnstile_token="t"), headers={"CF-Connecting-IP": "198.51.100.7"}
        )

        assert _form(seen[0])["remoteip"] == "198.51.100.7"

    def test_should_refuse_403_when_the_token_is_missing(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch)
        seen = _cloudflare(monkeypatch, _ok)

        response = anonymous_client.post(LOGIN_URL, json=_credentials())

        assert (response.status_code, response.json()["detail"]["code"], seen) == (403, "turnstile_required", [])

    def test_should_refuse_403_when_cloudflare_rejects_the_token(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch)
        _cloudflare(
            monkeypatch,
            lambda _r: httpx.Response(200, json={"success": False, "error-codes": ["invalid-input-response"]}),
        )

        response = anonymous_client.post(LOGIN_URL, json=_credentials(turnstile_token=SECRET_TOKEN))

        assert (response.status_code, response.json()["detail"]["code"]) == (403, "turnstile_failed")
        assert SECRET_TOKEN not in response.text

    def test_should_refuse_503_when_cloudflare_is_unreachable(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch)

        def down(request: httpx.Request) -> httpx.Response:
            raise httpx.ConnectError("down", request=request)

        _cloudflare(monkeypatch, down)

        response = anonymous_client.post(LOGIN_URL, json=_credentials(turnstile_token="t"))

        assert (response.status_code, response.json()["detail"]["code"]) == (503, "turnstile_unavailable")
        assert "access_token" not in response.text

    def test_should_refuse_503_when_the_secret_is_missing_in_production(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch, secret=None)
        seen = _cloudflare(monkeypatch, _ok)

        response = anonymous_client.post(LOGIN_URL, json=_credentials(turnstile_token="t"))

        assert (response.status_code, response.json()["detail"]["code"], seen) == (503, "turnstile_unavailable", [])

    def test_should_use_the_public_test_secret_outside_production(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch, secret=None, env="test")
        seen = _cloudflare(monkeypatch, _ok)

        response = anonymous_client.post(LOGIN_URL, json=_credentials(turnstile_token="XXXX.DUMMY.TOKEN.XXXX"))

        assert (response.status_code, _form(seen[0])["secret"]) == (200, TURNSTILE_TEST_SECRET)

    def test_should_still_answer_401_for_wrong_credentials_with_a_valid_token(self, anonymous_client, monkeypatch):
        _enforce(monkeypatch)
        _cloudflare(monkeypatch, _ok)

        response = anonymous_client.post(
            LOGIN_URL, json={"email": TEST_DEMO_EMAIL, "password": "wrong", "turnstile_token": "t"}
        )

        assert response.status_code == 401

    def test_should_not_log_the_token(self, anonymous_client, monkeypatch, caplog):
        _enforce(monkeypatch)
        _cloudflare(monkeypatch, lambda _r: httpx.Response(200, json={"success": False, "error-codes": ["bad"]}))
        caplog.set_level(logging.DEBUG)

        anonymous_client.post(LOGIN_URL, json=_credentials(turnstile_token=SECRET_TOKEN))

        assert SECRET_TOKEN not in caplog.text


class TestVerifyTurnstile:
    async def _verify(self, handler, token="tok", *, secret="s", production=True, **kwargs):
        async with _mock_client(handler) as client:
            return await verify_turnstile(token, "203.0.113.9", secret=secret, production=production, client=client, **kwargs)

    async def test_should_accept_a_token_cloudflare_accepts(self):
        result = await self._verify(_ok)

        assert result.ok is True

    @pytest.mark.parametrize("token", [None, "", "   "])
    async def test_should_refuse_a_missing_token_without_calling_cloudflare(self, token):
        def must_not_be_called(_request):
            raise AssertionError("Cloudflare must not be called")

        result = await self._verify(must_not_be_called, token=token)

        assert (result.ok, result.reason) == (False, TurnstileFailure.TOKEN_MISSING)

    async def test_should_refuse_a_token_cloudflare_rejects(self):
        result = await self._verify(
            lambda _r: httpx.Response(200, json={"success": False, "error-codes": ["timeout-or-duplicate"]})
        )

        assert (result.ok, result.reason, result.codes) == (False, TurnstileFailure.REJECTED, ("timeout-or-duplicate",))

    async def test_should_refuse_on_a_network_error(self):
        def down(request):
            raise httpx.ConnectError("down", request=request)

        result = await self._verify(down)

        assert (result.ok, result.reason) == (False, TurnstileFailure.UNAVAILABLE)

    async def test_should_refuse_on_a_timeout(self):
        def slow(request):
            raise httpx.ReadTimeout("slow", request=request)

        result = await self._verify(slow)

        assert (result.ok, result.reason) == (False, TurnstileFailure.UNAVAILABLE)

    async def test_should_refuse_on_an_http_error_or_invalid_json(self):
        server_error = await self._verify(lambda _r: httpx.Response(500))
        bad_json = await self._verify(lambda _r: httpx.Response(200, content=b"<html>"))
        not_an_object = await self._verify(lambda _r: httpx.Response(200, json=["x"]))

        assert [r.reason for r in (server_error, bad_json, not_an_object)] == [TurnstileFailure.UNAVAILABLE] * 3

    async def test_should_treat_an_internal_error_as_an_outage(self):
        result = await self._verify(
            lambda _r: httpx.Response(200, json={"success": False, "error-codes": ["internal-error"]})
        )

        assert result.reason == TurnstileFailure.UNAVAILABLE

    @pytest.mark.parametrize("secret", [None, "", "  "])
    async def test_should_refuse_a_missing_secret_in_production(self, secret):
        result = await self._verify(_ok, secret=secret, production=True)

        assert (result.ok, result.reason) == (False, TurnstileFailure.SECRET_MISSING)

    async def test_should_fall_back_to_the_test_secret_outside_production(self):
        seen: List[httpx.Request] = []

        def handler(request):
            seen.append(request)
            return httpx.Response(200, json={"success": True})

        result = await self._verify(handler, secret=None, production=False)

        assert (result.ok, _form(seen[0])["secret"]) == (True, TURNSTILE_TEST_SECRET)

    async def test_should_refuse_an_action_mismatch_and_accept_a_match_or_no_action(self):
        mismatch = await self._verify(lambda _r: httpx.Response(200, json={"success": True, "action": "other"}), expected_action="login")
        match = await self._verify(lambda _r: httpx.Response(200, json={"success": True, "action": "login"}), expected_action="login")
        none = await self._verify(_ok, expected_action="login")

        assert (mismatch.reason, match.ok, none.ok) == (TurnstileFailure.REJECTED, True, True)

    async def test_should_refuse_an_oversized_token_locally(self):
        def must_not_be_called(_request):
            raise AssertionError("Cloudflare must not be called")

        result = await self._verify(must_not_be_called, token="x" * 2049)

        assert result.reason == TurnstileFailure.REJECTED
