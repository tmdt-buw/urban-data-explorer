import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { LanguageSelect, useI18n } from "../i18n";
import { isDataspaceManagerEmbed } from "../embedMode";
import { appVersion } from "../version";
import StandaloneFooter from "./StandaloneFooter";
import UrbanBrandIcon from "../UrbanBrandIcon";
import AccountEntry from "./AccountEntry";
import { identity, signIn, signOut, signOutEvent } from "./solidSession";
import { clearMapReturn } from "./mapReturn";

const LoginParticleCloud = lazy(() => import("./LoginParticleCloud"));

function AccountActions({ beforeLogin }: { beforeLogin: () => void }) {
  const { language } = useI18n();
  const [user, setUser] = useState<string | null>(null);
  const [logoutError, setLogoutError] = useState(false);
  useEffect(() => {
    let mounted = true;
    void identity().then(id => { if (mounted) setUser(id); }).catch(() => {});
    const reset = () => setUser(null);
    window.addEventListener(signOutEvent, reset);
    return () => { mounted = false; window.removeEventListener(signOutEvent, reset); };
  }, []);
  async function login(issuer: string) {
    beforeLogin();
    try { await signIn(issuer); } catch (error) { clearMapReturn(); throw error; }
  }
  if (!user) return <>
    <AccountEntry language={language} onLogin={login} />
    <AccountEntry language={language} onLogin={login} mode="login" loginVisual={
      <div className="urban-login-visual" data-standalone-login><Suspense fallback={null}><LoginParticleCloud label="Urban Data Explorer" /></Suspense></div>
    } />
  </>;
  return <>
    {logoutError && <span role="alert">{language === "de" ? "Abmeldung fehlgeschlagen." : "Sign-out failed."}</span>}
    <button type="button" className="ds-account-button" onClick={() => { setLogoutError(false); void signOut().catch(() => setLogoutError(true)); }}>
      {language === "de" ? "Abmelden" : "Sign out"}
    </button>
  </>;
}

export default function StandaloneFrame({ children, beforeLogin }: { children: ReactNode; beforeLogin: () => void }) {
  const { t, language } = useI18n();
  if (isDataspaceManagerEmbed()) return <>{children}</>;
  return <div className="environmental-standalone-frame" data-standalone-shell>
    <header data-standalone-header>
      <div data-standalone-brand><UrbanBrandIcon /><span>{t("Urban Data Explorer")}</span></div>
      <div data-standalone-actions><LanguageSelect compact /><AccountActions beforeLogin={beforeLogin} /></div>
    </header>
    <main className="environmental-standalone-main" data-standalone-content>{children}</main>
    <StandaloneFooter title={t("Urban Data Explorer")} version={appVersion} language={language} assetsBase={"/urban-data-explorer"} />
  </div>;
}
