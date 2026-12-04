import type { Metadata } from "next";

import { AppPage } from "../../components/app-shell";
import { Dashboard } from "../../components/dashboard";
import { t } from "../../lib/i18n";

export const metadata: Metadata = {
  title: t("dashboard.meta.title"),
};

export default function DashboardPage() {
  return (
    <AppPage>
      <Dashboard />
    </AppPage>
  );
}
