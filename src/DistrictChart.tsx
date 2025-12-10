// src/DistrictChart.tsx
import { useEffect } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip as ChartTooltip,
  ResponsiveContainer,
} from "recharts";
import type { SensorReading } from "./solidApi";

type DistrictChartProps = {
  selectedDistrict: string | null;
  chartData: SensorReading[];
};

type Metric = "temp" | "humidity" | "water" | "tension";

// Hilfsfunktion: erstes sinnvolles Element aus Tiefen-Array
function firstNonZero(values: number[]): number | null {
  const v = values.find((x) => typeof x === "number" && x !== 0);
  return typeof v === "number" ? v : null;
}

const METRIC_CONFIG: Record<
  Metric,
  { label: string; unit: string; dataKey: string; color: string }
> = {
  temp: {
    label: "Bodentemperatur",
    unit: "°C",
    dataKey: "temperature",
    color: "#f97316",
  },
  humidity: {
    label: "Bodenfeuchte",
    unit: "%",
    dataKey: "humidity",
    color: "#0ea5e9",
  },
  water: {
    label: "Boden-Wassersäule",
    unit: "dm",
    dataKey: "waterColumn",
    color: "#f59e0b",
  },
  tension: {
    label: "Saugspannung",
    unit: "pF",
    dataKey: "tension",
    color: "#22c55e",
  },
};

export default function DistrictChart({
  selectedDistrict,
  chartData,
}: DistrictChartProps) {
  useEffect(() => {}, [selectedDistrict, chartData]);

  if (!selectedDistrict) {
    return (
      <div className="sidebar-placeholder-text">
        Wählen Sie einen Bezirk auf der Karte aus, um die Zeitreihen der
        Bodensensoren zu sehen.
      </div>
    );
  }

  // Daten vorbereiten (gemeinsame Basis für alle 4 Charts)
  const preparedData = chartData
    .filter((d) => d.time && !isNaN(new Date(d.time).getTime()))
    .map((d) => {
      const waterColumn = firstNonZero(d.waterColumnByDepth);
      const tension = firstNonZero(d.tensionByDepth);

      return {
        ...d,
        // nur Datum (TT.MM.JJ)
        time: new Date(d.time).toLocaleDateString("de-DE", {
          day: "2-digit",
          month: "2-digit",
          year: "2-digit",
          timeZone: "Europe/Berlin",
        }),
        waterColumn,
        tension,
      };
    });

  if (preparedData.length === 0) {
    return (
      <div className="sidebar-placeholder-text">
        Für den ausgewählten Bezirk liegen noch keine Zeitreihen vor.
      </div>
    );
  }

  const metrics: Metric[] = ["temp", "humidity", "water", "tension"];

  return (
    <>
      <div className="sidebar-card-header sidebar-chart-header">
        <div className="sidebar-chart-titles">
          <span className="sidebar-card-title">
            {selectedDistrict} – Bodenparameter
          </span>
          <span className="sidebar-card-subtitle">
            Zeitreihe der Bodenmessungen
          </span>
        </div>
      </div>

      <div className="sidebar-metric-charts">
        {metrics.map((metric) => {
          const cfg = METRIC_CONFIG[metric];

          return (
            <div key={metric} className="metric-chart-block">
              <div className="metric-chart-header">
                <span className="metric-chart-title">{cfg.label}</span>
                <span className="metric-chart-unit">{cfg.unit}</span>
              </div>

              <div className="chart-wrapper metric-chart-wrapper">
                <ResponsiveContainer width="100%" height={120}>
                  <BarChart data={preparedData}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="time"
                      tick={{ fontSize: 10 }}
                      tickMargin={4}
                    />
                    <YAxis tick={{ fontSize: 10 }} />
                    <ChartTooltip />
                    <Bar
                      dataKey={cfg.dataKey}
                      fill={cfg.color}
                      barSize={6}
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
