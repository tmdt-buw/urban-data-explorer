import type { ReactNode } from "react";
import { LanguageSelect, useI18n } from "../i18n";
import { isDataspaceManagerEmbed } from "../embedMode";
import { appVersion } from "../version";
import StandaloneFooter from "./StandaloneFooter";

export default function StandaloneFrame({ children }: { children: ReactNode }) {
  const { t, language } = useI18n();
  if (isDataspaceManagerEmbed()) return <>{children}</>;
  return <div className="environmental-standalone-frame" data-standalone-shell>
    <header data-standalone-header>
      <div data-standalone-brand><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M10 14.5V5a3 3 0 0 1 6 0v9.5a5 5 0 1 1-6 0Z"/><path d="M13 7v10m-2 2h4"/></svg><span>{t("Environmental Monitoring")}</span></div>
      <div data-standalone-actions><LanguageSelect compact /></div>
    </header>
    <main className="environmental-standalone-main" data-standalone-content>{children}</main>
    <StandaloneFooter title={t("Environmental Monitoring")} version={appVersion} language={language} assetsBase={"/environmental-monitoring"} />
  </div>;
}
