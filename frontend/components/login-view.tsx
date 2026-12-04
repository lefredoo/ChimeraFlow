"use client";

import Image from "next/image";

import { PreferencesRow } from "./app-shell";
import { DemoLoginButton } from "./demo-login";
import { useI18n } from "./locale-provider";

/** Minimal login screen: the brand top-left, and the demo entry button. */
export function LoginView() {
  const { t } = useI18n();
  return (
    <main className="page">
      <div className="page-content login-content">
        <div className="shell-bar">
          <p className="brand">
            <Image
              src="/logo-full.png"
              alt="ChimeraFlow"
              width={628}
              height={382}
              priority
              className="brand-logo"
            />
          </p>
          <PreferencesRow />
        </div>
        <h1 className="login-title">{t("login.title")}</h1>
        <p className="login-subtitle text-secondary">{t("login.subtitle")}</p>
        <DemoLoginButton />
      </div>
    </main>
  );
}
