import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Dataset } from "./model";
import type { Generated, Inspection } from "./localImport";
import { importedDataset } from "./localImport";
import { API } from "./useLayers";
import { importBody, importLayerName, readImportFile } from "./importFile";
import type { ImportSource } from "./importFile";
import Icon from "./Icon";
import "./import.css";
const messages: Record<string, [string, string]> = {
  "file-empty": ["Bitte eine nicht leere Datei auswählen.", "Choose a non-empty file."],
  "invalid-gzip": ["Die Gzip-Datei ist beschädigt oder unvollständig. Bitte die Datei prüfen.", "The Gzip file is damaged or incomplete. Please check the file."],
  "file-encoding": ["Die Datei muss UTF-8-kodierten Text enthalten.", "The file must contain UTF-8 encoded text."],
  "file-format": ["CSV, JSON, GeoJSON und .json.gz werden unterstützt.", "CSV, JSON, GeoJSON and .json.gz are supported."],
  "csv-columns": ["Die CSV-Spalten sind uneindeutig oder Zeilen haben unterschiedliche Feldanzahlen. Bitte Trennzeichen und Datei prüfen.", "CSV columns are ambiguous or rows have different field counts. Check the delimiter and file."],
  "rows": ["Keine passende Datensatzliste gefunden. Bitte die Datenstruktur prüfen.", "No suitable record array found. Please check the data structure."],
  "coordinate-system": ["Bitte WGS84-Koordinaten bestätigen. Andere Koordinatensysteme zuerst umrechnen.", "Confirm WGS84 coordinates. Convert other coordinate systems first."],
  "coordinates": ["Bitte unterschiedliche Felder für Breiten- und Längengrad auswählen.", "Choose separate latitude and longitude fields."],
  "manual-coordinates": ["Bitte gültige Koordinaten eingeben: Breitengrad −90 bis 90, Längengrad −180 bis 180.", "Enter valid coordinates: latitude −90 to 90, longitude −180 to 180."],
  "no-features": ["Keine gültigen Geometrien gefunden. Bitte Felder, Dezimalzeichen und Koordinatensystem prüfen.", "No valid geometries found. Check the fields, decimal separator and coordinate system."],
  "unit": ["Messgröße und Einheit angeben, etwa °C oder 1 für dimensionslose Werte.", "Specify the metric and unit, such as °C or 1 for dimensionless values."],
  "busy": ["Die Verarbeitung ist gerade belegt. Bitte erneut versuchen.", "Processing is currently busy. Please retry."],
  "processing-limit": ["Die Datei benötigt mehr Arbeitsspeicher oder Verarbeitungszeit als verfügbar. Bitte einen kleineren Ausschnitt verwenden.", "The file needs more memory or processing time than available. Please use a smaller subset."],
  "network": ["Der Verarbeitungsdienst ist nicht erreichbar. Bitte erneut versuchen.", "The processing service is unavailable. Please retry."],
};
type Options = { [key: string]: string | string[] | boolean };
const initialOptions = (): Options => ({delimiter:"auto",decimal:".",timeFormat:"iso",timezone:"offset",coordinateMode:"source",manualLatitude:"",manualLongitude:"",coordinatesConfirmed:false});
export default function ImportWizard({de, onPreview, onClearPreview, onAdd, onClose, onDetails}: {
  de: boolean; onPreview: (d: Dataset) => void; onClearPreview: () => void; onAdd: (d: Dataset) => void; onClose: () => void; onDetails: (key: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null), controller = useRef<AbortController | null>(null), generation = useRef(0);
  const id = useRef("local-" + crypto.randomUUID()), errorAlert = useRef<HTMLParagraphElement>(null);
  const [file, setFile] = useState<File | null>(null), [source, setSource] = useState<ImportSource | null>(null);
  const [info, setInfo] = useState<Inspection | null>(null), [result, setResult] = useState<Dataset | null>(null);
  const [options, setOptions] = useState<Options>(initialOptions);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [preview, setPreview] = useState(false);
  const [acceptedLoss, setAcceptedLoss] = useState(false);
  const value = (key: string) => typeof options[key] === "string" ? options[key] as string : "";
  const manual = value("coordinateMode") === "manual";
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null, current = dialog.current, requests = controller, version = generation;
    return () => { requests.current?.abort(); ++version.current; current?.close(); previous?.focus(); };
  }, []);
  useEffect(() => { if (preview) dialog.current?.close(); else dialog.current?.showModal(); }, [preview]);
  useEffect(() => { if (error) errorAlert.current?.scrollIntoView({block:"nearest"}); }, [error]);
  function change(key: string, next: string | string[] | boolean) {
    setOptions(old => ({...old, [key]: next})); setResult(null); setError("");
  }
  function chooseFile(next: File | null) {
    ++generation.current; controller.current?.abort(); setFile(next); setSource(null); setInfo(null); setResult(null); setError(""); setOptions(initialOptions());
  }
  async function request(action: string, source: ImportSource, current: Options) {
    controller.current?.abort(); controller.current = new AbortController();
    const response = await fetch(API + "synthesis/" + action, {method:"POST",credentials:"omit",cache:"no-store",
      headers:{"Content-Type":"application/octet-stream","X-Urban-Import":"1"},signal:AbortSignal.any([controller.current.signal,AbortSignal.timeout(20000)]),
      body:importBody(source,current)});
    const data = await response.json(); if (!response.ok) throw new Error(data.error || "invalid-file"); return data;
  }
  async function inspectFile(records?: string[]) {
    if (!file) return;
    const token = ++generation.current; setBusy(true); setError(""); setResult(null); setInfo(null); setSource(null);
    try {
      const source = await readImportFile(file);
      if (token !== generation.current) return;
      const inspected: Inspection = await request("inspect",source,{delimiter:value("delimiter") || "auto",...(records ? {records} : {})});
      if (token !== generation.current) return;
      setSource(source); setInfo(inspected);
      setOptions(old => ({...old,...inspected.suggestions,delimiter:inspected.delimiter,records:inspected.records,decimal:inspected.decimal,
        coordinateMode:old.coordinateMode === "manual" || (!inspected.geojson && (!inspected.suggestions.latitude || !inspected.suggestions.longitude)) ? "manual" : "source",
        name:typeof old.name === "string" && old.name ? old.name : importLayerName(file.name),coordinatesConfirmed:false}));
    } catch (e) { if (token === generation.current) setError(e instanceof Error ? e.name === "TimeoutError" ? "processing-limit" : e.message : "invalid-file"); }
    finally { if (token === generation.current) setBusy(false); }
  }
  async function generate() {
    if (!source || !file) return;
    const token = ++generation.current; setBusy(true); setError("");
    try {
      const generated: Generated = await request("generate",source,options);
      if (token !== generation.current) return;
      const dataset = importedDataset(generated,file.name,id.current);
      setResult(dataset); setAcceptedLoss(false); onPreview(dataset); setPreview(true);
    } catch (e) { if (token === generation.current) setError(e instanceof Error ? e.name === "TimeoutError" ? "processing-limit" : e.message : "network"); }
    finally { if (token === generation.current) setBusy(false); }
  }
  const report = result?.local?.report;
  const loss = Boolean(report && (report.skipped || report.invalidValues || report.invalidTimes));
  const selectField = (key: string, title: string, required = false) => <label>{title}<select aria-label={title} value={value(key)} onChange={e => change(key,e.target.value)} required={required}>
    <option value="">{required ? de ? "Bitte auswählen" : "Choose a field" : de ? "Nicht verwenden" : "Do not use"}</option>
    {info?.fields.map(f => <option key={f.key} value={f.key}>{f.label}</option>)}
  </select>{info?.ambiguous.includes(key) && <small>{de ? "Mehrere mögliche Felder. Bitte zuordnen." : "Multiple possible fields. Please choose."}</small>}</label>;
  const manualField = (key: string, label: string, range: string, placeholder: string) => <label>{label}
    <input aria-label={label} type="text" inputMode="decimal" autoComplete="off" required maxLength={32} value={value(key)} placeholder={placeholder}
      onChange={e => change(key,e.target.value)} /><small>{range}</small>
  </label>;
  return <>
    {createPortal(<dialog ref={dialog} className="explorer-dialog explorer-import-dialog" aria-labelledby="import-title" onCancel={e => {e.preventDefault();onClose();}}>
      <header><span className="explorer-dialog-emblem"><Icon name="own" /></span><div><h2 id="import-title">{de ? "Datenquelle hinzufügen" : "Add a data source"}</h2></div><button aria-label={de ? "Schließen" : "Close"} onClick={onClose}><Icon name="close" /></button></header>
      <form onSubmit={e => {e.preventDefault();if(info)void generate();else void inspectFile();}}>
        <div className={`explorer-import-body${info ? "" : " explorer-import-body--choose"}`}>
          <fieldset disabled={busy} className={`explorer-import-layout${info ? "" : " explorer-import-layout--choose"}`}>
            {!info && <aside className="explorer-import-aside">
              <label className="explorer-upload">
                <input aria-label={de ? "Datei auswählen" : "Choose file"} type="file" accept=".csv,.json,.geojson,.json.gz" required={!file} onChange={e => chooseFile(e.target.files?.[0] ?? null)} />
                <span className="explorer-upload-icon"><Icon name={file ? "file" : "add"} /></span>
                <strong>{file?.name || (de ? "Datei auswählen" : "Choose a file")}</strong>
                <span>{file ? `${(file.size/1024/1024).toLocaleString(de ? "de-DE" : "en-GB",{maximumFractionDigits:2})} MiB` : de ? "Deine Daten als Kartenebene" : "Your data as a map layer"}</span>
                <span className="explorer-upload-action">{file ? de ? "Andere Datei wählen" : "Choose another file" : de ? "Datei öffnen" : "Browse files"}</span>
              </label>
              <div className="explorer-import-formats">{["CSV","JSON","GeoJSON",".json.gz"].map(format => <span key={format}>{format}</span>)}</div>
            </aside>}
            {info && <div className="explorer-import-content">
                <section className="explorer-import-card">
                  <header><Icon name="file" /><h3>{de ? "Datenquelle" : "Data source"}</h3><span className="explorer-import-count">{info.rows.toLocaleString(de ? "de-DE" : "en-GB")} {de ? "Datensätze erkannt" : "records detected"}</span></header>
                  <label>{de ? "Name des Layers" : "Layer name"}<input required maxLength={120} value={value("name")} onChange={e => change("name",e.target.value)} /></label>
                  {info.recordChoices.length > 1 && <label>{de ? "Datensatzliste" : "Record array"}<select aria-label={de ? "Datensatzliste" : "Record array"} value={JSON.stringify(info.records)} onChange={e => void inspectFile(JSON.parse(e.target.value))}>{info.recordChoices.map(p => <option key={JSON.stringify(p.path)} value={JSON.stringify(p.path)}>{p.path.join(" / ") || "$"} ({p.count})</option>)}</select></label>}
                </section>
                <section className="explorer-import-card">
                  <header><Icon name="home" /><h3>{de ? "Standort" : "Location"}</h3></header>
                  <div className="explorer-coordinate-mode" role="radiogroup" aria-label={de ? "Koordinatenquelle" : "Coordinate source"}>
                    {[{key:"source",title:de ? "Aus Datei" : "From file",icon:"file" as const},{key:"manual",title:de ? "Manuell eingeben" : "Enter manually",icon:"home" as const}].map(mode => <label key={mode.key} className={value("coordinateMode") === mode.key ? "is-selected" : ""}><input type="radio" name="coordinateMode" value={mode.key} checked={value("coordinateMode") === mode.key} onChange={() => {change("coordinateMode",mode.key);change("coordinatesConfirmed",false);}} /><Icon name={mode.icon} />{mode.title}</label>)}
                  </div>
                  {manual ? <><p className="explorer-import-note">{de ? "Dieser Standort gilt für alle Datensätze der Datei. Jeder Datensatz wird als Punkt dargestellt." : "This location applies to every record in the file. Each record is displayed as a point."}</p><div className="explorer-import-grid">
                    {manualField("manualLatitude",de ? "Breitengrad (Latitude)" : "Latitude","−90 … 90",de ? "z. B. 51,256" : "e.g. 51.256")}
                    {manualField("manualLongitude",de ? "Längengrad (Longitude)" : "Longitude","−180 … 180",de ? "z. B. 7,150" : "e.g. 7.150")}
                  </div></> : info.geojson ? <p className="explorer-geometry-note"><Icon name="basemap" />{de ? "Die Geometrien aus der GeoJSON-Datei werden verwendet." : "The geometries from the GeoJSON file will be used."}</p> : <div className="explorer-import-grid">{selectField("latitude",de ? "Breitengrad" : "Latitude",true)}{selectField("longitude",de ? "Längengrad" : "Longitude",true)}</div>}
                  <label className="explorer-import-check"><input type="checkbox" required checked={options.coordinatesConfirmed === true} onChange={e => change("coordinatesConfirmed",e.target.checked)} />{de ? "Die Koordinaten sind WGS84 in Grad." : "Coordinates use WGS84 in degrees."}</label>
                </section>
                <section className="explorer-import-card">
                  <header><Icon name="chart" /><h3>{de ? "Werte und Beschriftung" : "Values and labels"}</h3></header>
                  <div className="explorer-import-grid">{selectField("label",de ? "Beschriftung" : "Label")}{selectField("value",de ? "Messwert" : "Value")}
                    {value("value") && <><label>{de ? "Messgröße" : "Metric"}<input required maxLength={80} placeholder={de ? "z. B. Temperatur" : "e.g. Temperature"} value={value("metricLabel")} onChange={e => change("metricLabel",e.target.value)} /></label><label>{de ? "Einheit" : "Unit"}<input required maxLength={30} placeholder="°C, mm, 1 …" value={value("unit")} onChange={e => change("unit",e.target.value)} /></label></>}
                    <label>{de ? "Dezimalzeichen" : "Decimal separator"}<select aria-label={de ? "Dezimalzeichen" : "Decimal separator"} value={value("decimal")} onChange={e => change("decimal",e.target.value)}><option value=".">{de ? "Punkt (12.7)" : "Dot (12.7)"}</option><option value=",">{de ? "Komma (12,7)" : "Comma (12,7)"}</option></select></label>
                    {selectField("time",de ? "Zeitpunkt" : "Timestamp")}
                    {value("time") && <><label>{de ? "Zeitformat" : "Time format"}<select aria-label={de ? "Zeitformat" : "Time format"} value={value("timeFormat")} onChange={e => change("timeFormat",e.target.value)}><option value="iso">ISO 8601</option><option value="german">DD.MM.YYYY HH:mm:ss</option><option value="seconds">Unix seconds</option><option value="milliseconds">Unix milliseconds</option></select></label><label>{de ? "Zeitzone ohne Zeitversatz" : "Timezone when no offset is given"}<select aria-label={de ? "Zeitzone ohne Zeitversatz" : "Timezone when no offset is given"} value={value("timezone")} onChange={e => change("timezone",e.target.value)}><option value="offset">{de ? "Zeitversatz erforderlich" : "Require explicit offset"}</option><option>UTC</option><option>Europe/Berlin</option></select></label></>}
                  </div>
                  <p className="explorer-import-note">{de ? "Jede Zeile wird ein Kartenobjekt. Werte werden nicht zeitlich zusammengefasst." : "Each row becomes a map feature. Values are not aggregated over time."}</p>
                </section>
                <details className="explorer-import-samples"><summary>{de ? "Beispielwerte ansehen" : "View sample values"}</summary><div><table><thead><tr><th>{de ? "Feld" : "Field"}</th><th>{de ? "Beispiele" : "Examples"}</th></tr></thead><tbody>{info.fields.map(f => <tr key={f.key}><td>{f.label}</td><td>{f.samples.join(" / ")}</td></tr>)}</tbody></table></div></details>
            </div>}
          </fieldset>
          {error && <p ref={errorAlert} role="alert" className="explorer-import-error">{(messages[error] || ["Die Datei konnte nicht verarbeitet werden. Bitte Inhalt und Zuordnung prüfen.","The file could not be processed. Check its contents and field mapping."])[de ? 0 : 1]}</p>}
        </div>
        <footer><p className="explorer-import-privacy"><Icon name="lock" /><span>{de ? "Die Datei wird auf diesem Server verarbeitet, nicht dauerhaft gespeichert oder veröffentlicht. Sie bleibt nur bis zum Neuladen auf deiner Karte." : "The file is processed on this server, not stored permanently or published. It stays on your map until you reload."}</span></p><button className="explorer-import-primary" type="submit" disabled={busy || !file}>{busy ? <Icon name="loading" /> : <Icon name={info ? "basemap" : "search"} />}{busy ? de ? "Wird geprüft …" : "Checking …" : info ? de ? "Programm erstellen & Vorschau" : "Generate program & preview" : de ? "Datei untersuchen" : "Inspect file"}</button></footer>
      </form>
    </dialog>,document.body)}
    {preview && result && report && <section className="explorer-import-preview" aria-label={de ? "Eigene Datei prüfen" : "Review own file"}>
      <header><span className="explorer-preview-emblem"><Icon name="own" /></span><div><strong>{result.label}</strong></div><button aria-label={de ? "Verwerfen" : "Discard"} onClick={onClose}><Icon name="close" /></button></header>
      <p className="explorer-preview-result" role="status"><Icon name="check" />{report.mapped} / {report.rows} {de ? "Objekte auf der Karte" : "features on the map"}</p>
      {loss && <p className="explorer-import-error">{de ? "Ausgelassen" : "Skipped"}: {report.skipped}; {de ? "ungültige Messwerte" : "invalid values"}: {report.invalidValues}; {de ? "ungültige Zeitangaben" : "invalid times"}: {report.invalidTimes}.</p>}
      {report.missingValues > 0 && <p>{report.missingValues} {de ? "Objekte ohne Messwert" : "features without a value"}</p>}
      {report.missingTimes > 0 && <p>{report.missingTimes} {de ? "Objekte ohne Zeitpunkt" : "features without a timestamp"}</p>}
      {loss && <label className="explorer-import-check"><input type="checkbox" checked={acceptedLoss} onChange={e => setAcceptedLoss(e.target.checked)} />{de ? "Ich übernehme diese unvollständige Darstellung." : "I accept this incomplete visualization."}</label>}
      <div className="explorer-preview-actions"><button onClick={() => onDetails(result.key)}><Icon name="code" />Python</button><button onClick={() => {onClearPreview();setPreview(false);}}>{de ? "Bearbeiten" : "Edit"}</button><button className="explorer-import-primary" disabled={loss && !acceptedLoss} onClick={() => onAdd(result)}><Icon name="add" />{de ? "Hinzufügen" : "Add layer"}</button></div>
    </section>}
  </>;
}
