"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";

import type { MessageKey } from "../lib/i18n";
import { DASHBOARD_PATH } from "../lib/routes";
import { useI18n } from "./locale-provider";
import { LocaleSwitcher, ThemeToggle } from "./preferences-bar";
import { RequireAuth } from "./require-auth";
import { UserBar } from "./user-bar";

interface NavItem {
  href: string;
  label: MessageKey;
}

const NAV_ITEMS: readonly NavItem[] = [
  { href: DASHBOARD_PATH, label: "nav.dashboard" },
  { href: "/sources", label: "nav.sources" },
  { href: "/rules", label: "nav.rules" },
  { href: "/correlations", label: "nav.correlations" },
  { href: "/sandbox", label: "nav.sandbox" },
];

export const MAIN_ID = "main";

function isCurrent(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Language and theme switches, for pages without the navigation (login). */
export function PreferencesRow() {
  return (
    <div className="toolbar">
      <LocaleSwitcher />
      <ThemeToggle />
    </div>
  );
}

function Shell({ children }: Readonly<{ children: React.ReactNode }>) {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <div className="page">
      <a className="skip-link" href={`#${MAIN_ID}`}>
        {t("a11y.skip")}
      </a>
      <header className="shell-header">
        <div className="shell-bar">
          <Link href={DASHBOARD_PATH} className="brand" aria-label={t("nav.home")}>
            <Image
              src="/logo-full.png"
              alt="ChimeraFlow"
              width={628}
              height={382}
              className="brand-logo"
            />
          </Link>
          <div className="toolbar">
            <LocaleSwitcher />
            <ThemeToggle />
            <UserBar />
          </div>
        </div>
        <nav aria-label={t("nav.label")} className="nav">
          <ul className="nav-list">
            {NAV_ITEMS.map((item) => {
              const current = isCurrent(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link href={item.href} className="nav-link" aria-current={current ? "page" : undefined}>
                    {t(item.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>
      <main id={MAIN_ID} className="page-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="app-footer">
        <div className="app-footer-inner">
          <span className="app-footer-org">{t("landing.footer.org")}</span>
          <span className="app-footer-sep" aria-hidden="true">·</span>
          <a href="https://linguasolution.com" className="app-footer-link" target="_blank" rel="noopener noreferrer">{t("landing.footer.site")}</a>
          <span className="app-footer-sep" aria-hidden="true">·</span>
          <a href="https://github.com/lefredoo/ChimeraFlow" className="app-footer-link" target="_blank" rel="noopener noreferrer">{t("landing.footer.repo")}</a>
          <span className="app-footer-sep" aria-hidden="true">·</span>
          <span>{t("landing.footer.license")}</span>
          <span className="app-footer-sep" aria-hidden="true">·</span>
          <span className="app-footer-built">{t("landing.footer.built")}</span>
        </div>
      </footer>
    </div>
  );
}

/** Signed-in pages: authentication guard around the navigation shell. */
export function AppPage({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <RequireAuth>
      <Shell>{children}</Shell>
    </RequireAuth>
  );
}
