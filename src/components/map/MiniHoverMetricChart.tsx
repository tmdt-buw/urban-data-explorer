import {
  BarChart,
  ResponsiveContainer,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as ChartTooltip,
} from "recharts";
import { useI18n } from "../../i18n";

type MiniHoverMetricChartProps = {
  data: { time: string; value: number }[];
  color: string;
};

export default function MiniHoverMetricChart({
  data,
  color,
}: MiniHoverMetricChartProps) {
  const { t } = useI18n();
  if (!data || data.length === 0) {
    return <div className="map-chart-empty">{t("No measurements in this interval.")}</div>;
  }

  return (
    <div className="map-mini-chart">
      <ResponsiveContainer width="100%" height={160} minWidth={0}>
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="time" tick={{ fontSize: 12 }} tickMargin={4} />
          <YAxis tick={{ fontSize: 12 }} />
          <ChartTooltip />
          <Bar dataKey="value" fill={color} maxBarSize={18} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
