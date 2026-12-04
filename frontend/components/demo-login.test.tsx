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

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }));

// Mock only the boundaries: router, public demo configuration and the network
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("../lib/config", () => ({ API_URL: "http://api.test" }));
vi.mock("../lib/demo-credentials", () => ({
  DEMO_LOGIN_EMAIL: "demo@example.test",
  DEMO_LOGIN_PASSWORD: "demo-password-for-tests",
}));
vi.mock("../lib/services/auth-service", () => ({ login: vi.fn(), fetchCurrentUser: vi.fn() }));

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

describe("DemoLoginButton", () => {
  it("should sign in with the demo account and go to the dashboard when pressed", async () => {
    vi.mocked(login).mockResolvedValue({ state: "success", session: SESSION });
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Entrer dans la démo" }));

    expect(vi.mocked(login)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(login)).toHaveBeenCalledWith(DEMO_EMAIL, DEMO_PASSWORD);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/dashboard"));
  });

  it("should keep the credentials out of the rendered page", () => {
    renderButton();

    expect(screen.queryByText(DEMO_EMAIL)).toBeNull();
    expect(screen.queryByText(DEMO_PASSWORD)).toBeNull();
  });

  it("should announce the error in the alert region when the sign-in is refused", async () => {
    vi.mocked(login).mockResolvedValue({ state: "invalid_credentials" });
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Entrer dans la démo" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toBe("Email ou mot de passe incorrect.");
    expect(replace).not.toHaveBeenCalled();
  });

  it("should announce the delay when the login is rate limited", async () => {
    vi.mocked(login).mockResolvedValue({ state: "rate_limited", retryAfterSeconds: 30 });
    renderButton();

    await userEvent.click(screen.getByRole("button", { name: "Entrer dans la démo" }));

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Trop de tentatives. Réessayez dans 30 s.",
    );
  });
});
