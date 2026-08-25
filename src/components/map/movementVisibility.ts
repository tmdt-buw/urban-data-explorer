import type { TourScenarioActivity } from "../../types/tourScenario";
import type { VisualizationDataset } from "./visualization";

/**
 * Solid Tours is part of the Movement view together with the existing bicycle
 * counters. Keeping this decision in one place prevents routes from leaking
 * into unrelated weather or soil views.
 */
export function getVisibleTourActivities(
  dataset: VisualizationDataset,
  activities: TourScenarioActivity[] | null
): TourScenarioActivity[] | null {
  return dataset === "bicycleSensors" ? activities : null;
}
