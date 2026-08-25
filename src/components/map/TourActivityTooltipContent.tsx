import type { TourScenarioActivity } from "../../types/tourScenario";
import { useI18n } from "../../i18n";
import { formatCompletedTourDate } from "./tourActivityPresentation";

type TourActivityTooltipContentProps = {
  activity: TourScenarioActivity;
};

export default function TourActivityTooltipContent({
  activity,
}: TourActivityTooltipContentProps) {
  const { language, t } = useI18n();
  const { activitySummary: summary } = activity;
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
          <dt>{t("Activity")}</dt>
          <dd>{t(summary.activityType === "walking" ? "Walking" : "Cycling")}</dd>
        </div>
        <div className="district-hover-value">
          <dt>{t("Completed")}</dt>
          <dd>{formatCompletedTourDate(summary.completedDate, language)}</dd>
        </div>
        <div className="district-hover-value">
          <dt>{t("Distance")}</dt>
          <dd>{formatDecimal(summary.distanceKm)} km</dd>
        </div>
        <div className="district-hover-value">
          <dt>{t("Active time")}</dt>
          <dd>{summary.activeMinutes} min</dd>
        </div>
        <div className="district-hover-value">
          <dt>{t(summary.pace.unit === "min/km" ? "Average pace" : "Average speed")}</dt>
          <dd>{formatDecimal(summary.pace.value)} {summary.pace.unit}</dd>
        </div>
        {summary.estimatedSteps != null && (
          <div className="district-hover-value">
            <dt>{t("Estimated steps")}</dt>
            <dd>~{Math.round(summary.estimatedSteps).toLocaleString(locale)}</dd>
          </div>
        )}
      </dl>
      <p className="tour-track-hover__notice">
        {t("Calculated from the planned route - not measured data.")}
      </p>
    </div>
  );
}
