import type { ReactNode } from "react";
import { LanguageSelect, useI18n } from "../i18n";
import { isDataspaceManagerEmbed } from "../embedMode";
import { appVersion } from "../version";
import StandaloneFooter from "./StandaloneFooter";
import UrbanBrandIcon from "../UrbanBrandIcon";

export default function StandaloneFrame({ children }: { children: ReactNode }) {
  const { t, language } = useI18n();
  if (isDataspaceManagerEmbed()) return <>{children}</>;
  return <div className="environmental-standalone-frame" data-standalone-shell>
    <header data-standalone-header>
      <div data-standalone-brand><UrbanBrandIcon /><span>{t("Urban Data Explorer")}</span></div>
      <div data-standalone-actions><LanguageSelect compact /></div>
    </header>
    <main className="environmental-standalone-main" data-standalone-content>{children}</main>
    <StandaloneFooter title={t("Urban Data Explorer")} version={appVersion} language={language} assetsBase={"/urban-data-explorer"} />
  </div>;
}
