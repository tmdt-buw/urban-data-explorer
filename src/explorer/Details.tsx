import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Dataset, LayerData, Selection, Program } from "./model";
import Icon from "./Icon";
import Statistics from "./Statistics";
import PythonCode from "./PythonCode";
import { API } from "./useLayers";
import "./details.css";

type Tab = "dataset" | "program" | "statistics";
const safe = (u: string) => /^https?:\/\//.test(u);
function fileLabel(url: string) {
  try {
    const parsed = new URL(url);
    const name = parsed.pathname.split("/").filter(Boolean).pop() || parsed.hostname;
    let decoded = name;
    try { decoded = decodeURIComponent(name); } catch { /* Keep malformed escapes readable. */ }
    return { name: decoded, location: parsed.hostname + parsed.pathname.slice(0, parsed.pathname.lastIndexOf("/") + 1) };
  } catch { return { name: url, location: "" }; }
}
function Files({ title, urls, de, kind = "file", showCount = true }: { title: string; urls: string[]; de: boolean; showCount?: boolean; kind?: "file" | "code" | "map" }) {
  return <section className="explorer-detail-card explorer-file-group">
    <header><h3>{title}</h3>{showCount && <span className="explorer-detail-count">{urls.length}</span>}</header>
    {urls.length ? <ul>{urls.map(url => {
      const file = fileLabel(url);
      const content = <><span className="explorer-file-icon"><Icon name={kind} /></span><span className="explorer-file-label"><strong>{file.name}</strong><small>{file.location}</small></span>{safe(url) && <Icon name="external" />}</>;
      return <li key={url}>{safe(url) ? <a href={url} target="_blank" rel="noreferrer" title={url}>{content}</a> : <span className="explorer-file-unlinked">{content}</span>}</li>;
    })}</ul> : <p className="explorer-detail-muted">{de ? "Keine Dateien angegeben." : "No files specified."}</p>}
  </section>;
}

export default function Details({ dataset, data, selection, de, onClose }: {
  dataset: Dataset; data?: LayerData; selection?: Selection; de: boolean; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<Tab>(dataset.program === "annual_statistics" ? "statistics" : "dataset");
  const [program, setProgram] = useState<Program | null>(null);
  const [sourceName, setSourceName] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const [error, setError] = useState(false), [retry, setRetry] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const copyGeneration = useRef(0);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, current = dialog.current;
    current?.showModal();
    return () => { current?.close(); previous?.focus(); };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    setProgram(null);
    if (dataset.local) {setProgram(dataset.local.program);return () => controller.abort();}
    fetch(API + "programs/" + encodeURIComponent(dataset.key), { credentials: "omit", signal: controller.signal })
      .then(r => { if (!r.ok) throw Error(); return r.json(); })
      .then(value => { if (!controller.signal.aborted) setProgram(value); })
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [dataset.key, dataset.local, retry]);
  useEffect(() => {
    if (copyState === "idle") return;
    const timer = setTimeout(() => setCopyState("idle"), 2500);
    return () => clearTimeout(timer);
  }, [copyState]);
  const source = program?.sources.find(s => s.name === sourceName) ?? program?.sources[0];
  const metric = dataset.metrics.find(m => m.key === selection?.metric) ?? dataset.metrics[0];
  const tabs: { key: Tab; label: string; icon: "info" | "chart" | "code" }[] = [
    ...(dataset.program === "annual_statistics" ? [{ key: "statistics" as const, label: de ? "Statistik" : "Statistics", icon: "chart" as const }] : []),
    { key: "dataset", label: de ? "Datensatz" : "Dataset", icon: "info" },
    { key: "program", label: "Python", icon: "code" },
  ];
  const selectTab = (value: Tab) => { setTab(value); if (body.current) body.current.scrollTop = 0; };
  const copyCode = async () => {
    if (!source) return;
    const generation = ++copyGeneration.current;
    try { await navigator.clipboard.writeText(source.code); if (generation === copyGeneration.current) setCopyState("copied"); }
    catch { if (generation === copyGeneration.current) setCopyState("error"); }
  };
  return createPortal(<dialog className="explorer-dialog explorer-detail-dialog" ref={dialog} aria-labelledby="explorer-detail-title"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header>
      <span className="explorer-detail-emblem"><Icon name={dataset.icon ?? dataset.theme} /></span>
      <div><small>{dataset.webSource ? de ? "Öffentliche Webquelle" : "Public web source" : dataset.local ? de ? "Eigene Datenquellen" : "Own Data Sources" : de ? "Katalog-Datensatz" : "Catalog dataset"}</small><h2 id="explorer-detail-title">{dataset.label}</h2></div>
      <button aria-label={de ? "Schließen" : "Close"} onClick={onClose}><Icon name="close" /></button>
    </header>
    <nav role="tablist" aria-label={de ? "Datensatzansicht" : "Dataset view"}>
      {tabs.map((item, index) => <button key={item.key} id={`detail-tab-${item.key}`} role="tab"
        aria-selected={tab === item.key} aria-controls="detail-panel" tabIndex={tab === item.key ? 0 : -1}
        onClick={() => selectTab(item.key)} onKeyDown={event => {
          let next = index;
          if (event.key === "ArrowRight") next = (index + 1) % tabs.length;
          else if (event.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = tabs.length - 1;
          else return;
          event.preventDefault(); selectTab(tabs[next].key);
          (event.currentTarget.parentElement?.children[next] as HTMLElement)?.focus();
        }}><Icon name={item.icon} />{item.label}</button>)}
    </nav>
    <div ref={body} id="detail-panel" role="tabpanel" aria-labelledby={`detail-tab-${tab}`} tabIndex={0} className="explorer-dialog-body">
      {tab === "statistics" ? <Statistics dataset={dataset} initialData={data} de={de} /> : tab === "dataset" ? <div className="explorer-detail-stack">
        <section className="explorer-detail-card explorer-detail-intro">
          <h3>{dataset.title}</h3>
          <p>{dataset.description || (dataset.local ? de ? "Nur in dieser Karten-Sitzung verfügbar. Nicht veröffentlicht." : "Available only in this map session. Not published." : de ? "Keine Beschreibung im Katalog hinterlegt." : "No description provided in the catalog.")}</p>
          <div className="explorer-detail-chips">{dataset.metrics.map(m => <span key={m.key}>{de ? m.de : m.en}{m.unit ? ` (${m.unit})` : ""}</span>)}</div>
          {dataset.coverageNote && <p className="explorer-detail-note"><Icon name="info" />{de ? dataset.coverageNote.de : dataset.coverageNote.en}</p>}
        </section>
        <section className="explorer-detail-card">
          <header><h3>{dataset.local ? de ? "Herkunft und Prüfung" : "Origin and validation" : de ? "Herkunft und Katalog" : "Origin and catalog"}</h3>{safe(dataset.recordUrl) && <a className="explorer-metadata-link" href={dataset.recordUrl} target="_blank" rel="noreferrer">{de ? "Metadaten" : "Metadata"}<Icon name="external" /></a>}</header>
          <dl className="explorer-detail-facts">
            {dataset.webSource?.publisher && <div><dt>{de ? "Herausgeber" : "Publisher"}</dt><dd>{dataset.webSource.publisher}</dd></div>}
            {dataset.webSource?.license && <div><dt>{de ? "Lizenz" : "License"}</dt><dd>{safe(dataset.webSource.license) ? <a href={dataset.webSource.license} target="_blank" rel="noreferrer">{dataset.webSource.license}</a> : dataset.webSource.license}</dd></div>}
            <div><dt>{dataset.local ? de ? "Speicherung" : "Storage" : "Pod"}</dt><dd><Icon name="folder" />{dataset.local ? de ? "Aktuelle Sitzung" : "Current session" : dataset.pod}</dd></div>
            {dataset.local && <div><dt>{de ? "Standort" : "Location"}</dt><dd>{dataset.local.program.parameters.coordinateMode === "manual" ? `${dataset.local.program.parameters.manualLatitude}, ${dataset.local.program.parameters.manualLongitude} (${de ? "manuell" : "manual"})` : de ? "Aus der Quelldatei" : "From the source file"}</dd></div>}
            <div><dt>{de ? "Quelldateien" : "Source files"}</dt><dd>{dataset.files.length.toLocaleString(de ? "de-DE" : "en-GB")}</dd></div>
            {!dataset.local && <div><dt>{de ? "Historien-Dateien" : "History files"}</dt><dd>{dataset.historyCount.toLocaleString(de ? "de-DE" : "en-GB")}</dd></div>}
            {data && <div><dt>{de ? "Dargestellter Zeitraum" : "Displayed period"}</dt><dd>{data.period || (de ? "Letzter verfügbarer Stand" : "Latest available")}</dd></div>}
          </dl>
        </section>
        {dataset.local && <section className="explorer-detail-card"><header><h3>{de ? "Verarbeitungsergebnis" : "Processing result"}</h3></header>
          <dl className="explorer-detail-facts">
            <div><dt>{de ? "Kartenobjekte / Eingaben" : "Map features / input rows"}</dt><dd>{dataset.local.report.mapped} / {dataset.local.report.rows}</dd></div>
            <div><dt>{de ? "Ausgelassene Zeilen" : "Skipped rows"}</dt><dd>{dataset.local.report.skipped}</dd></div>
            <div><dt>{de ? "Ungültige Messwerte" : "Invalid values"}</dt><dd>{dataset.local.report.invalidValues}</dd></div>
            <div><dt>{de ? "Ungültige Zeitangaben" : "Invalid timestamps"}</dt><dd>{dataset.local.report.invalidTimes}</dd></div>
          </dl>
          <details className="explorer-detail-disclosure"><summary>{de ? "Ausgabebeispiele und Eingabe-Prüfsumme" : "Output examples and input checksum"}</summary><pre>{JSON.stringify({examples:dataset.local.report.examples,sha256:dataset.local.inputSha256},null,2)}</pre></details>
        </section>}
        <Files title={de ? "Quelldateien" : "Source files"} urls={dataset.files} de={de} showCount={false} />
        {dataset.helperFiles.length > 0 && <Files title={de ? "Verknüpfte Geodaten" : "Linked geographic data"} urls={dataset.helperFiles} de={de} kind="map" />}
        {data && <details className="explorer-detail-disclosure"><summary>{de ? "Für diese Darstellung gelesene Dateien" : "Files read for this visualization"}<span>{data.sourceFiles.length}</span></summary><Files title={de ? "Verwendete Dateien" : "Files used"} urls={data.sourceFiles} de={de} /></details>}
        {!dataset.local && <Files title={de ? "Schema / semantisches Modell" : "Schema / semantic model"} urls={dataset.schemas} de={de} kind="code" showCount={false} />}
      </div> : <div className="explorer-detail-stack explorer-program">
        {error ? <div className="explorer-detail-card explorer-program-error" role="alert"><Icon name="warning" /><span>{de ? "Programm konnte nicht geladen werden." : "Program could not be loaded."}</span><button onClick={() => setRetry(n => n + 1)}>{de ? "Erneut versuchen" : "Retry"}</button></div> : program ? <>
          {source && <section className="explorer-code-card" aria-label={de ? "Python-Quellcode" : "Python source code"}>
            <header><span><Icon name="code" /><strong>{source.name}</strong></span><button onClick={copyCode}><Icon name={copyState === "copied" ? "check" : "copy"} />{copyState === "copied" ? de ? "Kopiert" : "Copied" : de ? "Kopieren" : "Copy"}</button></header>
            <div className="explorer-code-files" role="group" aria-label={de ? "Programmdatei" : "Program file"}>{program.sources.map(s => <button key={s.name} aria-pressed={source.name === s.name} onClick={() => { ++copyGeneration.current; setSourceName(s.name); setCopyState("idle"); }}>{s.name}</button>)}</div>
            <PythonCode key={source.name} code={source.code} label={source.name} />
            <footer><code>{program.entrypoint}</code><span>{source.code.split("\n").length} {de ? "Zeilen" : "lines"}</span></footer>
            <span className="explorer-copy-status" role="status">{copyState === "error" ? (de ? "Kopieren nicht möglich. Bitte den Code direkt markieren und kopieren." : "Copy unavailable. Select and copy the code directly.") : copyState === "copied" ? (de ? "Code kopiert." : "Code copied.") : ""}</span>
          </section>}
          <section className="explorer-detail-card explorer-program-parameters">
            <header><h3>{de ? "Darstellung und Parameter" : "Visualization and parameters"}</h3></header>
            <dl className="explorer-detail-facts"><div><dt>{de ? "Messgröße / Darstellung" : "Metric / display"}</dt><dd>{de ? metric.de : metric.en}{metric.unit ? ` (${metric.unit})` : ""}</dd></div><div><dt>{de ? "Zeitraum" : "Period"}</dt><dd>{data?.period || selection?.date || (de ? "Letzter verfügbarer Stand" : "Latest available")}</dd></div></dl>
            <details className="explorer-detail-disclosure"><summary>{de ? "Parameter anzeigen" : "Show parameters"}</summary><pre tabIndex={0}>{JSON.stringify({ ...program.parameters, metric: selection?.metric ?? dataset.metrics[0].key, date: selection?.date || "latest available", effectivePeriod: data?.period }, null, 2)}</pre></details>
          </section>
          <details className="explorer-detail-disclosure explorer-program-contract"><summary>{de ? "Programmversion und Datenvertrag" : "Program version and contract"}</summary><div><p className="explorer-hash"><strong>SHA-256</strong><code>{program.sha256}</code></p><dl className="explorer-detail-facts">{Object.entries(program.contract).map(([name, value]) => <div key={name}><dt>{name === "inputs" ? de ? "Eingabe" : "Input" : name === "output" ? de ? "Ausgabe" : "Output" : name}</dt><dd>{value}</dd></div>)}</dl></div></details>
        </> : <p className="explorer-loading" role="status"><Icon name="loading" />{de ? "Programm wird geladen" : "Loading program"}</p>}
      </div>}
    </div>
  </dialog>, document.body);
}
