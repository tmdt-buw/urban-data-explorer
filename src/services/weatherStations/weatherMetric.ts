import type { WeatherStationModel } from '../../types/weatherStationModel';
import type { VisualizationMetric } from '../../components/map/visualization';
export function weatherMetricValue(values: WeatherStationModel['observation']['values'], metric: VisualizationMetric): number | null {
  const keys = {airTemperature:'air_temperature', humidity:'relative_humidity', airPressure:'air_pressure', windSpeed:'wind_speed', precipitation:'precipitation', waterLevel:'water_level', discharge:'discharge', waterTemperature:'water_temperature'} as const;
  const key = keys[metric as keyof typeof keys];
  return key ? values[key] ?? null : null;
}
