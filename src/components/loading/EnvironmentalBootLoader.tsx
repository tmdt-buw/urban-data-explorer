import { useI18n } from "../../i18n";
import { isDataspaceManagerEmbed } from "../../embedMode";

/**
 * Full-canvas loading state used while the personal environmental view is prepared.
 * The visible copy carries the status, so the decorative mark and rail stay
 * out of the accessibility tree.
 */
type EnvironmentalBootLoaderProps = {
  embedded?: boolean;
};

export default function EnvironmentalBootLoader({
  embedded = isDataspaceManagerEmbed(),
}: EnvironmentalBootLoaderProps) {
  const { t } = useI18n();
  const loadingLabel = t("Loading your personal environmental view …");

  return (
    <main
      className={`environmental-loader environmental-loader--${
        embedded ? "embedded" : "standalone"
      }`}
      aria-busy="true"
    >
      <span className="environmental-loader__mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" focusable="false">
          <path d="M12 21s6-5.3 6-11a6 6 0 1 0-12 0c0 5.7 6 11 6 11Z" />
          <path d="M9.1 12.8c3.8.2 5.8-1.8 5.8-5.6-3.8-.2-5.8 1.8-5.8 5.6Z" />
          <path d="m9.2 14.6 4.1-4.1" />
        </svg>
      </span>
      <h1>{t("Environmental Monitoring")}</h1>
      <p role="status" aria-live="polite">{loadingLabel}</p>
      <span
        className="environmental-loader__rail"
        role="progressbar"
        aria-label={loadingLabel}
      >
        <span />
      </span>
    </main>
  );
}
