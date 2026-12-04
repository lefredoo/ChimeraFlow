"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";

import { DASHBOARD_PATH } from "../lib/routes";
import { DEMO_LOGIN_EMAIL, DEMO_LOGIN_PASSWORD } from "../lib/demo-credentials";
import type { MessageKey } from "../lib/i18n";
import type { LoginResult } from "../lib/services/auth-service";
import { useAuth } from "./auth-provider";
import { useI18n } from "./locale-provider";

function errorMessage(
  result: Exclude<LoginResult, { state: "success" }>,
  t: ReturnType<typeof useI18n>["t"],
): string {
  const keys: Record<Exclude<LoginResult["state"], "success" | "rate_limited">, MessageKey> = {
    invalid_credentials: "login.error.invalid",
    unreachable: "login.error.unreachable",
    error: "login.error.generic",
  };
  if (result.state === "rate_limited") {
    return result.retryAfterSeconds === undefined
      ? t("login.error.rateLimitedNoDelay")
      : t("login.error.rateLimited", { seconds: result.retryAfterSeconds });
  }
  return t(keys[result.state]);
}

/**
 * The demo entry point: one button that signs the visitor in with the public
 * demo account. It is the only way in, so it lives on the landing page and on
 * the login page.
 *
 * In compact mode the error message is hidden visually but still announced to
 * screen readers via an aria-live region.
 */
export function DemoLoginButton({ compact = false }: Readonly<{ compact?: boolean }>) {
  const { state, signIn } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const ids = useId();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (state.status === "authenticated") {
      router.replace(DASHBOARD_PATH);
    }
  }, [state.status, router]);

  async function handleDemo() {
    // aria-disabled keeps the button focusable, so the guard lives here
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setError("");
    const result = await signIn(DEMO_LOGIN_EMAIL, DEMO_LOGIN_PASSWORD);
    setSubmitting(false);
    if (result.state !== "success") {
      setError(errorMessage(result, t));
    }
  }

  const errorId = `${ids}-error`;

  return (
    <div className="demo-login">
      <button
        type="button"
        className="button button-primary"
        onClick={() => void handleDemo()}
        aria-disabled={submitting}
      >
        {submitting ? t("login.submitting") : t("login.demo.button")}
      </button>
      {/* Always mounted: a live region must exist before its text changes to be announced */}
      {!compact && (
        <p id={errorId} className="form-error" role="alert">
          {error}
        </p>
      )}
      {compact && (
        <span id={errorId} className="sr-only" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
