"use client";

import Image from "next/image";

import { PreferencesRow } from "./app-shell";
import { DemoLoginButton } from "./demo-login";
import { useI18n } from "./locale-provider";

interface FaqItem {
  question: string;
  answer: string;
}

/**
 * Public landing page: the brand sits in the top-left corner, the page
 * explains what the tool does, and one button enters the demo.
 */
export function LandingView() {
  const { t } = useI18n();

  const sources = [
    { name: t("source.excel"), description: t("sources.excel.description") },
    { name: t("source.access"), description: t("sources.access.description") },
    { name: t("source.whatsapp"), description: t("sources.whatsapp.description") },
    { name: t("source.momo"), description: t("sources.momo.description") },
  ];

  const faq: readonly FaqItem[] = [
    { question: t("landing.faq.q1"), answer: t("landing.faq.a1") },
    { question: t("landing.faq.q2"), answer: t("landing.faq.a2") },
    { question: t("landing.faq.q3"), answer: t("landing.faq.a3") },
    { question: t("landing.faq.q4"), answer: t("landing.faq.a4") },
    { question: t("landing.faq.q5"), answer: t("landing.faq.a5") },
  ];

  return (
    <main className="page">
      <div className="page-content landing-content">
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
          <div className="toolbar">
            <DemoLoginButton compact />
            <PreferencesRow />
          </div>
        </div>

        <header className="landing-hero">
          <h1 className="landing-title font-display">{t("landing.title")}</h1>
          <p className="landing-tagline">{t("landing.tagline")}</p>
        </header>

        <section className="landing-section" aria-labelledby="landing-sources-heading">
          <h2 id="landing-sources-heading" className="section-title">
            {t("landing.sources.title")}
          </h2>
          <ul className="landing-sources">
            {sources.map((source) => (
              <li key={source.name} className="landing-source glass-panel">
                <p className="landing-source-name">{source.name}</p>
                <p className="landing-source-description text-secondary">{source.description}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="landing-section" aria-labelledby="landing-faq-heading">
          <h2 id="landing-faq-heading" className="section-title">
            {t("landing.faq.title")}
          </h2>
          {/* Native details/summary: keyboard accessible without JavaScript */}
          <div className="faq-list">
            {faq.map((item) => (
              <details key={item.question} className="faq-item glass-panel">
                <summary className="faq-question">{item.question}</summary>
                <p className="faq-answer text-secondary">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        <footer className="landing-footer">
          <div className="landing-footer-inner">
            <span className="landing-footer-org">{t("landing.footer.org")}</span>
            <span className="landing-footer-sep" aria-hidden="true">·</span>
            <a href="https://linguasolution.com" className="landing-footer-link" target="_blank" rel="noopener noreferrer">{t("landing.footer.site")}</a>
            <span className="landing-footer-sep" aria-hidden="true">·</span>
            <a href="https://github.com/lefredoo/ChimeraFlow" className="landing-footer-link" target="_blank" rel="noopener noreferrer">{t("landing.footer.repo")}</a>
            <span className="landing-footer-sep" aria-hidden="true">·</span>
            <span>{t("landing.footer.license")}</span>
            <span className="landing-footer-sep" aria-hidden="true">·</span>
            <span className="landing-footer-built">{t("landing.footer.built")}</span>
          </div>
        </footer>
      </div>
    </main>
  );
}
