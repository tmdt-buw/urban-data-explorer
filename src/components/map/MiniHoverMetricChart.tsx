import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as ChartTooltip,
} from "recharts";

type MiniHoverMetricChartProps = {
  data: { time: string; value: number }[];
  color: string;
};

export default function MiniHoverMetricChart({
  data,
  color,
}: MiniHoverMetricChartProps) {
  if (!data || data.length === 0) {
    return <div style={{ fontSize: 11, opacity: 0.75 }}>No measurements.</div>;
  }

  const width = 260;
  const height = 120;

  return (
    <div style={{ width }}>
      <BarChart width={width} height={height} data={data}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} />
        <XAxis dataKey="time" tick={{ fontSize: 10 }} tickMargin={4} />
        <YAxis tick={{ fontSize: 10 }} />
        <ChartTooltip />
        <Bar dataKey="value" fill={color} barSize={6} radius={[4, 4, 0, 0]} />
      </BarChart>
    </div>
  );
}
