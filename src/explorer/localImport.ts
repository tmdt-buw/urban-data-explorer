import type { Dataset, LayerData, Program, Theme } from "./model";
export type ImportReport = { rows: number; mapped: number; skipped: number; missingValues: number; invalidValues: number; invalidTimes: number; missingTimes: number; examples: {row: number; geometry: unknown; name: string; value: number | null; measuredAt: string | null}[] };
export type Inspection = {
  format: string; delimiter: string; records: string[]; geojson: boolean; rows: number; decimal: string;
  recordChoices: {path: string[]; geojson: boolean; count: number}[];
  fields: { key: string; label: string; samples: string[] }[];
  suggestions: Record<string, string>; ambiguous: string[];
};
export type Generated = { data: LayerData & {report: ImportReport}; program: Program; metric: Dataset["metrics"][number]; name: string; theme: Theme; inputSha256: string };
export function importedDataset(value: Generated, filename: string, key: string): Dataset {
  const report = value.data.report;
  const data: LayerData = { ...value.data, datasetId: key, metric: value.metric, sourceFiles: [filename], program: value.program.sha256,
    generatedAt: new Date().toISOString(), provenance: {aggregation: "source"}, warnings: report.skipped || report.invalidValues || report.invalidTimes ? ["local-invalid-rows"] : [] };
  return {key, dataset: "", theme: "own", program: "local", label: value.name, title: value.name, description: "", recordUrl: "", pod: "", available: true,
    metrics: [value.metric], files: [filename], helperFiles: [], schemas: [], historyCount: 0, stations: [], accessRights: "local",
    local: {data, program: value.program, report, inputSha256: value.inputSha256}};
}
