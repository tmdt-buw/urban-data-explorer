import type { AnnualPoint, AnnualSeries } from "./model";
export const annualValue = (series: AnnualSeries, year: string) =>
  series.points.find(p => p.year === year)?.value ?? null;

// Keep gaps in the source series; missing observations must not look interpolated.
export function annualChart(points: AnnualPoint[]) {
  const values = points.flatMap(p => p.value === null ? [] : [p.value]);
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const span = max - min || 1;
  const y = (value: number) => 174 - ((value - min) / span) * 150;
  const marks = points.map((p, i) => ({ ...p,
    x: 100 + (i / Math.max(1, points.length - 1)) * 470,
    y: p.value === null ? null : y(p.value),
  }));
  const lines: typeof marks[] = [];
  let current: typeof marks = [];
  for (const p of marks) {
    if (p.y === null) { if (current.length) lines.push(current); current = []; }
    else current.push(p);
  }
  if (current.length) lines.push(current);
  return { marks, lines, min, max, zeroY: y(0) };
}
