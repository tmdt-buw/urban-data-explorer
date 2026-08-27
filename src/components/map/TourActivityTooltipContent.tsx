import type { TourScenarioRoute } from "../../types/tourScenario";
import { useI18n } from "../../i18n";

type TourActivityTooltipContentProps = {
  route: TourScenarioRoute;
};

export default function TourActivityTooltipContent({
  route,
}: TourActivityTooltipContentProps) {
  const { language, t } = useI18n();
  const { aggregate } = route;
  const locale = language === "de" ? "de-DE" : "en-US";
  const formatDecimal = (value: number) =>
    new Intl.NumberFormat(locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    }).format(value);

  return (
    <div className="district-hover tour-track-hover">
      <dl className="district-hover-values tour-track-hover__values">
        <div className="district-hover-value">
          <dt>{t("Contributors")}</dt>
          <dd>{aggregate.contributorCount.toLocaleString(locale)}</dd>
        </div>
        <div className="district-hover-value">
          <dt>{t("Completed tours")}</dt>
          <dd>{aggregate.activityCount.toLocaleString(locale)}</dd>
        </div>
        <div className="district-hover-value">
          <dt>{t("Distance")}</dt>
          <dd>{formatDecimal(aggregate.distanceKm)} km</dd>
        </div>
      </dl>

      {aggregate.walking && (
        <section aria-label={t("Walking")}>
          <div className="district-hover-section-title">{t("Walking")}</div>
          <dl className="district-hover-values tour-track-hover__values">
            <div className="district-hover-value">
              <dt>{t("Completed tours")}</dt>
              <dd>{aggregate.walking.activityCount.toLocaleString(locale)}</dd>
            </div>
            <div className="district-hover-value">
              <dt>{t("Average active time")}</dt>
              <dd>{formatDecimal(aggregate.walking.averageActiveMinutes)} min</dd>
            </div>
            <div className="district-hover-value">
              <dt>{t("Average pace")}</dt>
              <dd>{formatDecimal(aggregate.walking.averagePace.value)} min/km</dd>
            </div>
            <div className="district-hover-value">
              <dt>{t("Average estimated steps")}</dt>
              <dd>
                ~{Math.round(aggregate.walking.averageEstimatedSteps).toLocaleString(locale)}
              </dd>
            </div>
          </dl>
        </section>
      )}

      {aggregate.cycling && (
        <section aria-label={t("Cycling")}>
          <div className="district-hover-section-title">{t("Cycling")}</div>
          <dl className="district-hover-values tour-track-hover__values">
            <div className="district-hover-value">
              <dt>{t("Completed tours")}</dt>
              <dd>{aggregate.cycling.activityCount.toLocaleString(locale)}</dd>
            </div>
            <div className="district-hover-value">
              <dt>{t("Average active time")}</dt>
              <dd>{formatDecimal(aggregate.cycling.averageActiveMinutes)} min</dd>
            </div>
            <div className="district-hover-value">
              <dt>{t("Average speed")}</dt>
              <dd>{formatDecimal(aggregate.cycling.averageSpeed.value)} km/h</dd>
            </div>
          </dl>
        </section>
      )}

      {aggregate.notice === "derived-not-measured" && (
        <p className="tour-track-hover__notice">
          {t("Calculated from the planned routes - not measured data.")}
        </p>
      )}
    </div>
  );
}
