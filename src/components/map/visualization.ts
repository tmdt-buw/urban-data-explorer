export type VisualizationMetric =
  | "airTemperature"
  | "humidity"
  | "airPressure"
  | "soilTemperature"
  | "soilMoisture"
  | "soilWaterColumn"
  | "soilSuction"
  | "bicycleCount"
  | "bicycleAverageSpeed";

export type VisualizationDataset = "weatherStations" | "soilSensors" | "bicycleSensors";

export type VisualizationConfig = {
  key: VisualizationMetric;
  label: string;
  dataset: VisualizationDataset;
  unit: string;
  color: string;
  grades: number[];
  colors: string[];
};

export const VISUALIZATION_CONFIGS: VisualizationConfig[] = [
  {
    key: "airTemperature",
    label: "Air temperature",
    dataset: "weatherStations",
    unit: "&deg;C",
    color: "#f97316",
    grades: [0, 5, 10, 15, 20, 25, 30],
    colors: ["#FED976", "#FEB24C", "#FD8D3C", "#FC4E2A", "#E31A1C", "#BD0026", "#800026"],
  },
  {
    key: "humidity",
    label: "Humidity",
    dataset: "weatherStations",
    unit: "%",
    color: "#0ea5e9",
    grades: [0, 20, 40, 60, 80],
    colors: ["#dbeafe", "#93c5fd", "#38bdf8", "#0284c7", "#075985"],
  },
  {
    key: "airPressure",
    label: "Air pressure",
    dataset: "weatherStations",
    unit: "hPa",
    color: "#6366f1",
    grades: [980, 995, 1010, 1025, 1040],
    colors: ["#e0e7ff", "#a5b4fc", "#818cf8", "#4f46e5", "#312e81"],
  },
  {
    key: "soilTemperature",
    label: "Soil temperature",
    dataset: "soilSensors",
    unit: "&deg;C",
    color: "#f97316",
    grades: [0, 5, 10, 15, 20, 25, 30],
    colors: ["#FED976", "#FEB24C", "#FD8D3C", "#FC4E2A", "#E31A1C", "#BD0026", "#800026"],
  },
  {
    key: "soilMoisture",
    label: "Soil moisture",
    dataset: "soilSensors",
    unit: "%",
    color: "#0ea5e9",
    grades: [0, 10, 20, 30, 40],
    colors: ["#bfdbfe", "#60a5fa", "#3b82f6", "#2563eb", "#1d4ed8"],
  },
  {
    key: "soilWaterColumn",
    label: "Soil water column",
    dataset: "soilSensors",
    unit: "dm",
    color: "#f59e0b",
    grades: [0, 10, 20, 30, 40],
    colors: ["#facc15", "#f59e0b", "#d97706", "#b45309", "#92400e"],
  },
  {
    key: "soilSuction",
    label: "Soil suction",
    dataset: "soilSensors",
    unit: "pF",
    color: "#22c55e",
    grades: [0, 10, 20, 40, 60],
    colors: ["#a7f3d0", "#4ade80", "#22c55e", "#15803d", "#166534"],
  },
  {
    key: "bicycleCount",
    label: "Bicycle count",
    dataset: "bicycleSensors",
    unit: "bikes",
    color: "#ef4444",
    grades: [0, 10, 25, 50, 100],
    colors: ["#fee2e2", "#fecaca", "#f87171", "#dc2626", "#7f1d1d"],
  },
  {
    key: "bicycleAverageSpeed",
    label: "Average speed",
    dataset: "bicycleSensors",
    unit: "km/h",
    color: "#14b8a6",
    grades: [0, 5, 10, 15, 20],
    colors: ["#ccfbf1", "#99f6e4", "#2dd4bf", "#0f766e", "#134e4a"],
  },
];

export const VISUALIZATION_DATASETS: Array<{
  key: VisualizationDataset;
  label: string;
}> = [
  { key: "weatherStations", label: "Weather stations" },
  { key: "soilSensors", label: "Soil sensors" },
  { key: "bicycleSensors", label: "Bicycle" },
];

export function getVisualizationConfig(key: VisualizationMetric) {
  return VISUALIZATION_CONFIGS.find((config) => config.key === key) ?? VISUALIZATION_CONFIGS[0];
}

export function getVisualizationDataset(key: VisualizationMetric) {
  return getVisualizationConfig(key).dataset;
}

export function getMetricsForDataset(dataset: VisualizationDataset) {
  return VISUALIZATION_CONFIGS.filter((config) => config.dataset === dataset);
}

export function getMetricColor(key: VisualizationMetric, value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) {
    return "#bdbabaff";
  }

  const config = getVisualizationConfig(key);
  let index = 0;

  for (let i = 1; i < config.grades.length; i += 1) {
    if (value > config.grades[i]) {
      index = i;
    }
  }

  if (value > config.grades[config.grades.length - 1]) {
    index = config.colors.length - 1;
  }

  return config.colors[Math.min(index, config.colors.length - 1)];
}

export function legendRows(key: VisualizationMetric) {
  const config = getVisualizationConfig(key);
  return config.grades.map((from, index) => {
    const to = config.grades[index + 1];
    return {
      label: `${from}${to != null ? `-${to}` : "+"}`,
      color: config.colors[Math.min(index, config.colors.length - 1)],
    };
  });
}
