import { useEffect, useState } from "react";
import type { Dataset, LayerData } from "./model";
import { API } from "./useLayers";
import { annualChart, annualValue } from "./statistics";

export default function Statistics({ dataset, initialData, de }: {
  dataset: Dataset; initialData?: LayerData; de: boolean;
}) {
  const [loaded, setLoaded] = useState<LayerData | null>(null);
  const [error, setError] = useState(false), [retry, setRetry] = useState(0);
  const [yearChoice, setYear] = useState("");
  const [metricKey, setMetric] = useState(initialData?.metric.key ?? dataset.metrics[0].key);
  const data = initialData?.statistics ? initialData : loaded;
  const hasInitial = Boolean(initialData?.statistics);
  useEffect(() => {
    if (hasInitial) return;
    const controller = new AbortController();
    fetch(API + "layers/" + encodeURIComponent(dataset.key), { credentials: "omit", signal: controller.signal })
      .then(async r => { if (!r.ok) throw Error(); return r.json() as Promise<LayerData>; })
      .then(result => {
        if (result.datasetId !== dataset.key || result.statistics?.scope !== "city") throw Error();
        setLoaded(result);
      }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [dataset.key, hasInitial, retry]);
  if (!data?.statistics) return error ? <p role="alert">
    {de ? "Statistik konnte nicht geladen werden." : "Statistics could not be loaded."}{" "}
    <button onClick={() => { setError(false); setRetry(n => n + 1); }}>{de ? "Erneut versuchen" : "Retry"}</button>
  </p> : <p role="status">{de ? "Statistik wird geladen" : "Loading statistics"}</p>;
  const stats = data.statistics, year = yearChoice || stats.selectedYear;
  const series = stats.series.find(s => s.key === metricKey) ?? stats.series[0];
  const value = annualValue(series, year), chart = annualChart(series.points);
  const years = [...new Set([...stats.availableYears, year])].sort().reverse();
  const breakdown = stats.series.filter(s => stats.breakdownKeys.includes(s.key));
  const maximum = Math.max(1, ...breakdown.map(s => Math.abs(annualValue(s, year) ?? 0)));
  const format = (n: number | null) => n === null ? (de ? "Keine Daten" : "No data") : n.toLocaleString(de ? "de-DE" : "en-GB");
  return <section className="explorer-statistics" aria-label={de ? "Stadtweite Statistik" : "Citywide statistics"}>
    <p className="explorer-stat-scope">{de ? "Gesamtstadt Wuppertal. Keine Aufteilung nach Stadtteilen." : "City of Wuppertal. No district breakdown."}</p>
    <div className="explorer-stat-controls">
      <label>{de ? "Kennzahl" : "Measure"}<select aria-label={de ? "Kennzahl" : "Measure"} value={series.key} onChange={e => setMetric(e.target.value)}>
        {dataset.metrics.map(m => <option key={m.key} value={m.key}>{de ? m.de : m.en}</option>)}
      </select></label>
      <label>{de ? "Jahr" : "Year"}<select aria-label={de ? "Jahr" : "Year"} value={year} onChange={e => setYear(e.target.value)}>
        {years.map(y => <option key={y} value={y}>{y}</option>)}
      </select></label>
    </div>
    <div className="explorer-stat-value"><span>{de ? series.de : series.en} / {year}</span><strong>{format(value)}</strong>
      <small>{de ? "Letztes verfügbares Jahr:" : "Latest available year:"} {stats.latestYear}</small>
    </div>
    <figure className="explorer-stat-chart">
      <figcaption>{de ? "Jahresverlauf" : "Annual trend"}</figcaption>
      <svg viewBox="0 0 600 210" role="img" aria-label={`${de ? series.de : series.en}: ${series.points[0]?.year}–${stats.latestYear}`}>
        <line x1="100" x2="570" y1={chart.zeroY} y2={chart.zeroY} className="stat-axis" />
        <text x="94" y="28" textAnchor="end">{format(chart.max)}</text>
        <text x="94" y="178" textAnchor="end">{format(chart.min)}</text>
        {chart.lines.map((line, i) => <polyline key={i} points={line.map(p => `${p.x},${p.y}`).join(" ")} fill="none" className="stat-line" />)}
        {chart.marks.filter(p => p.y !== null).map(p => <circle key={p.year} cx={p.x} cy={p.y!} r={p.year === year ? 5 : 3} className={p.year === year ? "stat-selected" : "stat-point"}>
          <title>{p.year}: {format(p.value)}</title>
        </circle>)}
        {chart.marks.filter((_, i) => i % Math.max(1, Math.ceil((chart.marks.length - 1) / 4)) === 0 || i === chart.marks.length - 1).map(p => <text key={p.year} x={p.x} y="201" textAnchor="middle">{p.year}</text>)}
      </svg>
    </figure>
    {breakdown.length > 0 && <section className="explorer-stat-breakdown">
      <h3>{de ? "Beschäftigte nach Altersgruppen" : "Employed people by age group"} / {year}</h3>
      {breakdown.map(s => { const n = annualValue(s, year); return <div className="explorer-stat-bar" key={s.key}>
        <span>{de ? s.de : s.en}</span><div aria-hidden="true"><i style={{ width: `${Math.abs(n ?? 0) / maximum * 100}%` }} /></div><strong>{format(n)}</strong>
      </div>; })}
    </section>}
    <details className="explorer-stat-values"><summary>{de ? "Jahreswerte anzeigen" : "Show annual values"}</summary>
      <table><thead><tr><th>{de ? "Jahr" : "Year"}</th><th>{de ? series.de : series.en}</th></tr></thead>
        <tbody>{[...series.points].reverse().map(p => <tr key={p.year}><td>{p.year}</td><td>{format(p.value)}</td></tr>)}</tbody>
      </table>
    </details>
  </section>;
}
