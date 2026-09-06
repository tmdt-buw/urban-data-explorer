import { useI18n } from "../../i18n";
import { isDataspaceManagerEmbed } from "../../embedMode";
import { faTemperatureHigh } from "@fortawesome/free-solid-svg-icons";

const [iconWidth, iconHeight, , , iconPath] = faTemperatureHigh.icon;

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
        <svg viewBox={`0 0 ${iconWidth} ${iconHeight}`} focusable="false" data-icon={faTemperatureHigh.iconName}>
          {(Array.isArray(iconPath) ? iconPath : [iconPath]).map((d, index) => <path key={index} d={d} />)}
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
