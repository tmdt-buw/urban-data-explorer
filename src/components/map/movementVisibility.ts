import type { TourScenarioRoute } from "../../types/tourScenario";
import type { VisualizationDataset } from "./visualization";

/**
 * Solid Tours is part of the Movement view together with the existing bicycle
 * counters. Keeping this decision in one place prevents routes from leaking
 * into unrelated weather or soil views.
 */
export function getVisibleTourRoutes(
  dataset: VisualizationDataset,
  routes: TourScenarioRoute[] | null
): TourScenarioRoute[] | null {
  return dataset === "bicycleSensors" ? routes : null;
}
