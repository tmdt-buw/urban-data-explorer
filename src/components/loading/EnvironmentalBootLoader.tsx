import { useI18n } from "../../i18n";
import { isDataspaceManagerEmbed } from "../../embedMode";
import UrbanBrandIcon from "../../UrbanBrandIcon";

/**
 * Full-canvas loading state used while the urban data view is prepared.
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
  const loadingLabel = t("Loading urban data …");

  return (
    <main
      className={`environmental-loader environmental-loader--${
        embedded ? "embedded" : "standalone"
      }`}
      aria-busy="true"
    >
      <span className="environmental-loader__mark" aria-hidden="true">
        <UrbanBrandIcon />
      </span>
      <h1>{t("Urban Data Explorer")}</h1>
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
