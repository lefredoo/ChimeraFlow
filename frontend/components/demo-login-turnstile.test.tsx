// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { clearSession } from "../lib/auth/token-storage";
import { AuthProvider } from "./auth-provider";
import { DemoLoginButton } from "./demo-login";
import { LocaleProvider } from "./locale-provider";

const DEMO_EMAIL = "demo@example.test";
const DEMO_PASSWORD = "demo-password-for-tests";

const { replace, widget } = vi.hoisted(() => ({
  replace: vi.fn(),
  widget: { emit: undefined as undefined | ((token: string | null) => void), reset: vi.fn() },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("../lib/config", () => ({ API_URL: "http://api.test" }));
vi.mock("../lib/demo-credentials", () => ({
  DEMO_LOGIN_EMAIL: "demo@example.test",
  DEMO_LOGIN_PASSWORD: "demo-password-for-tests",
}));
// Flag on: the site key is configured
vi.mock("../lib/turnstile", () => ({ TURNSTILE_SITE_KEY: "site-key", TURNSTILE_LOGIN_ACTION: "login" }));
vi.mock("../lib/services/auth-service", () => ({ login: vi.fn(), fetchCurrentUser: vi.fn() }));
// The real widget loads Cloudflare's script: replace it with a stub that exposes `emit`
vi.mock("./turnstile-widget", async () => {
  const React = await import("react");
  return {
    TurnstileWidget: React.forwardRef(function Stub(
      props: { onToken: (token: string | null) => void },
      ref: React.Ref<{ reset: () => void }>,
    ) {
      widget.emit = props.onToken;
      React.useImperativeHandle(ref, () => ({ reset: widget.reset }));
      return <div data-testid="turnstile-stub" />;
    }),
  };
});

import { login } from "../lib/services/auth-service";

const SESSION = { token: "token", email: DEMO_EMAIL, expiresAt: Date.now() + 3_600_000 };

function renderButton() {
  return render(
    <LocaleProvider>
      <AuthProvider>
        <DemoLoginButton />
      </AuthProvider>
    </LocaleProvider>,
  );
}

beforeEach(() => {
  clearSession();
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("DemoLoginButton with Turnstile configured", () => {
  it("should render the widget", () => {
    renderButton();

    expect(screen.getByTestId("turnstile-stub")).toBeTruthy();
  });

  it("should send the token with the credentials and reset the widget after the attempt", async () => {
    vi.mocked(login).mockResolvedValue({ state: "success", session: SESSION });
    renderButton();
    widget.emit?.("cf-token");

    await userEvent.click(screen.getByRole("button", { name: "Entrer dans la démo" }));

    expect(vi.mocked(login)).toHaveBeenCalledWith(DEMO_EMAIL, DEMO_PASSWORD, undefined, "cf-token");
    await waitFor(() => expect(widget.reset).toHaveBeenCalled());
  });

  it("should not call the API and should announce an error while there is no token", async () => {
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Entrer dans la démo" }));

    expect(vi.mocked(login)).not.toHaveBeenCalled();
    expect((await screen.findByRole("alert")).textContent).toMatch(/vérification/i);
  });

  it("should announce the verification error when the API refuses the token", async () => {
    vi.mocked(login).mockResolvedValue({ state: "verification_failed" });
    renderButton();
    widget.emit?.("cf-token");

    await userEvent.click(screen.getByRole("button", { name: "Entrer dans la démo" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(/vérification/i);
  });
});
