import { lazy, Suspense, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useI18n } from "../i18n";
import { readMapReturn, restoredLayers, saveMapReturn, clearMapReturn } from "../standalone/mapReturn";
import { isDataspaceManagerEmbed } from "../embedMode";
import StandaloneFrame from "../standalone/StandaloneFrame";
import {
  COLORS,
  color,
  colorScale,
  parseLayerColors,
  parseLayerTransparency,
  defaultTransparency,
  initialState,
  reducer,
  selectionKey,
  themeColors,
  matchesDataset,
} from "./model";
import type { Dataset, LayerData, Selection, Theme, MapView } from "./model";
import { API, useLayers } from "./useLayers";
import Icon from "./Icon";
import { BASEMAPS, parseBasemap } from "./basemaps";
import type { Basemap } from "./basemaps";
import MapLayers from "./MapLayers";
import Details from "./Details";
import ImportWizard from "./ImportWizard";
import AccessBadge from "./AccessBadge";
import LayerColorPicker from "./LayerColorPicker";
import "leaflet/dist/leaflet.css";
import "./explorer.css";
import "./dialogs.css";
import {importedDataset} from "./localImport";
import type {ChatLayer,LayerChange,WebLayerImport} from "../chat/types";
const MapChat = lazy(() => import("../chat/MapChat"));
function layerWarning(warnings: string[], de: boolean) {
  if (warnings.includes("zoom-required"))
    return de ? "Für diese Ebene bitte näher heranzoomen." : "Zoom in to see this layer.";
  if (warnings.includes("feature-limit"))
    return de ? "Viele Objekte im Ausschnitt. Für alle Details näher heranzoomen." : "Many features in this view. Zoom in for all details.";
  if (warnings.includes("source-metadata-unavailable"))
    return de ? "Stationsstandorte und Dateilisten konnten nicht aktualisiert werden." : "Station locations and file lists could not be refreshed.";
  if (warnings.includes("invalid-data"))
    return de ? "Die Daten sind unvollständig. Ungültige Einträge wurden übersprungen." : "Data is incomplete. Invalid records were skipped.";
  return de ? "Unvollständige Daten" : "Incomplete data";
}

const themes: Theme[] = [
  "map",
  "population",
  "weather",
  "air",
  "soil",
  "water",
  "movement",
  "nature",
  "own",
];
const labels = {
  map: ["Map", "Map"],
  population: ["Bevölkerung & Soziales", "Population & Social"],
  weather: ["Wetter", "Weather"],
  air: ["Luft", "Air"],
  soil: ["Boden", "Soil"],
  water: ["Wasser", "Water"],
  movement: ["Bewegung", "Movement"],
  nature: ["Natur", "Nature"],
  own: ["Eigene Datenquellen", "Own Data Sources"],
};
const colorStorageKey = "environmental-monitoring.layer-colors.v1.stadt-wuppertal";
const transparencyStorageKey = "environmental-monitoring.layer-transparency.v1.stadt-wuppertal";
export default function Explorer() {
  const { language } = useI18n(),
    de = language === "de";
  const [bookmark] = useState(() => isDataspaceManagerEmbed() ? null : readMapReturn());
  const [basemap, setBasemap] = useState<Basemap>(() => {
    try { return parseBasemap(localStorage.getItem("environmental-monitoring.basemap.v1")); }
    catch { return "streets"; }
  });
  const [basemapOpen, setBasemapOpen] = useState(false);
  const basemapButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    try { localStorage.setItem("environmental-monitoring.basemap.v1", basemap); }
    catch { /* Keep the current view when storage is unavailable. */ }
  }, [basemap]);
  const [catalogDatasets, setDatasets] = useState<Dataset[]>([]),
    [revision, setRevision] = useState(""),
    [catalogError, setCatalogError] = useState(false),
    [catalogPartial, setCatalogPartial] = useState(false),
    [catalogLoading, setCatalogLoading] = useState(true),
    [catalogRetry, setCatalogRetry] = useState(0);
  const [ownDatasets, setOwnDatasets] = useState<Dataset[]>([]);
  const [pending, setPending] = useState<Dataset | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [focusData, setFocusData] = useState<LayerData | null>(null);
  const datasets = useMemo(() => [...catalogDatasets, ...ownDatasets, ...(pending ? [pending] : [])], [catalogDatasets, ownDatasets, pending]);
  const [state, dispatch] = useReducer(reducer, initialState),
    [openTheme, setOpenTheme] = useState<Theme | null>(null),
    [panel, setPanel] = useState<"layers" | null>(null),
    [legendOpen, setLegendOpen] = useState(true),
    [detail, setDetail] = useState<string | null>(null),
    [home, setHome] = useState(0),
    [retry, setRetry] = useState(0),
    [settings, setSettings] = useState<string | null>(null);
  const [layerColors, setLayerColors] = useState<Record<string, string>>(() => {
    try { return parseLayerColors(localStorage.getItem(colorStorageKey)); }
    catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(colorStorageKey, JSON.stringify(layerColors)); }
    catch { /* Color selection still works when browser storage is unavailable. */ }
  }, [layerColors]);
  const changeColor = (id: string, value?: string) => setLayerColors(old => {
    const next = { ...old };
    if (value) next[id] = value; else delete next[id];
    return next;
  });
  const [layerTransparency, setLayerTransparency] = useState<Record<string, number>>(() => {
    try { return parseLayerTransparency(localStorage.getItem(transparencyStorageKey)); }
    catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(transparencyStorageKey, JSON.stringify(layerTransparency)); }
    catch { /* Transparency remains adjustable without browser storage. */ }
  }, [layerTransparency]);
  const changeTransparency = (id: string, value?: number) => setLayerTransparency(old => {
    const next = { ...old };
    if (value === undefined) delete next[id]; else next[id] = value;
    return next;
  });
  const [queries, setQueries] = useState<Partial<Record<Theme, string>>>({});
  const [view, setView] = useState<MapView>({ bounds: [7.04, 51.19, 7.31, 51.32], zoom: 11 });
  const visibleDatasets = openTheme ? datasets.filter(d =>
    d.theme === openTheme && matchesDataset(d, queries[openTheme] ?? "")) : [];
  const search = (value: string) => {
    if (!openTheme) return;
    if (hover.current) clearTimeout(hover.current);
    dispatch({ type: "close" });
    setQueries(old => ({ ...old, [openTheme]: value }));
  };
  const hover = useRef<ReturnType<typeof setTimeout> | null>(null),
    pointer = useRef("mouse");
  const [touch, setTouch] = useState(
    () => window.matchMedia("(hover: none), (pointer: coarse)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(hover: none), (pointer: coarse)");
    const update = () => setTouch(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const restored = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    setCatalogLoading(true);
    setCatalogError(false);
    fetch(API + "catalog", { credentials: "omit", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((data) => {
        if (
          data.registry !==
            "https://solid-community-server.tmdt.info/semanticdatacatalog/public/stadt-wuppertal/" ||
          !Array.isArray(data.datasets)
        )
          throw Error();
        if (controller.signal.aborted) return;
        setCatalogPartial(data.partial === true && data.datasets.some((d: Dataset) => d.sourceMetadataPartial));
        setDatasets(data.datasets);
        if (bookmark && !restored.current) {
          restored.current = true;
          for (const selection of restoredLayers(bookmark, data.datasets)) dispatch({type: "pin", selection});
          clearMapReturn();
        }
        setRevision(data.revision);
        setCatalogLoading(false);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCatalogError(true);
          setCatalogLoading(false);
        }
      });
    return () => controller.abort();
  }, [catalogRetry, bookmark]);
  useEffect(
    () => () => {
      if (hover.current) clearTimeout(hover.current);
    },
    [],
  );
  useEffect(() => {
    if (!state.active.length) return;
    const timer = setInterval(() => setRetry((n) => n + 1), 300000);
    return () => clearInterval(timer);
  }, [state.active.length]);
  const close = () => {
    if (hover.current) clearTimeout(hover.current);
    setOpenTheme(null);
    setBasemapOpen(false);
    setPanel(null);
    if (!pending) dispatch({ type: "close" });
  };
  const selections = useMemo(
    () => [...(state.preview ? [state.preview] : []), ...state.active],
    [state],
  );
  const layers = useLayers(selections, revision, retry, view, datasets);
  const selected = (d: Dataset): Selection =>
    state.active.find((s) => s.id === d.key) ?? {
      id: d.key,
      metric: d.metrics[0].key,
      date: "",
    };
  const chatLayers: ChatLayer[] = [...catalogDatasets, ...ownDatasets.filter(d => d.webSource)].filter(d => d.available && d.accessRights === "public" && d.metrics.length).map(d => {
    const active = state.active.find(s => s.id === d.key);
    return {id:d.key, label:d.label, theme:d.theme, metrics:d.metrics.map(m => ({key:m.key,label:de?m.de:m.en})),
      show:!!active, metric:active?.metric, color:layerColors[d.key] ?? d.color ?? themeColors[d.theme],
      visibility:100 - (layerTransparency[d.key] ?? defaultTransparency(active ? layers[selectionKey(active)]?.data : undefined))};
  });
  function applyChatChanges(actions: LayerChange[], imports: WebLayerImport[] = []) {
    const newLayers: Dataset[] = [];
    for (const {id, source, generated} of imports) {
      if (!/^web-[a-f0-9]{24}$/.test(id) || !source.url.startsWith("https://") || !generated.data.features.length) continue;
      const dataset = importedDataset(generated, source.url, id);
      dataset.webSource = source;
      dataset.recordUrl = source.metadata;
      dataset.accessRights = "public";
      newLayers.push(dataset);
    }
    if (newLayers.length) {
      const replaced = new Set(newLayers.map(d => d.key));
      setOwnDatasets(old => [...old.filter(d => !replaced.has(d.key)), ...newLayers]);
      setFocusData(newLayers[newLayers.length - 1].local!.data);
    }
    for (const a of actions) {
      const d=newLayers.find(item=>item.key===a.id) ?? chatLayers.find(item => item.id === a.id);
      if (!d || typeof a.show !== "boolean" || (a.metric && !d.metrics.some(m=>m.key===a.metric))) continue;
      if (a.show) dispatch({type:"show", id:a.id, metric:a.metric, defaultMetric:d.metrics[0].key});
      else dispatch({type:"remove", id:a.id});
      if (a.color && /^#[a-f0-9]{6}$/i.test(a.color)) changeColor(a.id,a.color);
      if (a.visibility !== undefined && Number.isInteger(a.visibility) && a.visibility>=0 && a.visibility<=100) changeTransparency(a.id,100-a.visibility);
    }
  }
  const candidate = (d: Dataset) => {
    if (hover.current) clearTimeout(hover.current);
    hover.current = setTimeout(
      () => dispatch({ type: "preview", selection: selected(d) }),
      240,
    );
  };
  const activate = (d: Dataset, mode: "tap" | "pin") => {
    if (hover.current) clearTimeout(hover.current);
    dispatch({ type: mode, selection: selected(d) });
  };
  const dataFor = (s: Selection) => layers[selectionKey(s)];
  const mapLayers = selections
    .flatMap((s) => {
      const d = datasets.find((d) => d.key === s.id),
        data = dataFor(s)?.data;
      return d && data
        ? [
            {
              selection: s,
              dataset: layerColors[d.key] ? { ...d, color: layerColors[d.key] } : d,
              data,
              transparency: layerTransparency[d.key],
              preview: state.preview?.id === s.id,
            },
          ]
        : [];
    })
    .sort(
      (a, b) =>
        (a.dataset.program === "geography" ? 0 : 1) -
        (b.dataset.program === "geography" ? 0 : 1),
    );
  const detailDataset = datasets.find((d) => d.key === detail),
    detailSelection = selections.find((s) => s.id === detail);
  const openDetails = (id: string) => {
    if (hover.current) clearTimeout(hover.current);
    setDetail(id);
  };
  const periodControl = (s: Selection, d: Dataset) =>
    !d.local && !["geography", "hiking"].includes(d.program) && (
      <label>
        {de ? "Zeitraum" : "Period"}
        <input
          aria-label={`${de ? "Zeitraum" : "Period"} ${d.label}`}
          type={
            d.period === "year"
              ? "number"
              : d.period === "month"
                ? "month"
                : "date"
          }
          min={d.period === "year" ? "1900" : undefined}
          max={d.period === "year" ? "2100" : undefined}
          value={s.date}
          onChange={(e) =>
            dispatch({
              type: "configure",
              selection: { ...s, date: e.target.value },
            })
          }
        />
        <button
          className="explorer-latest"
          onClick={() =>
            dispatch({ type: "configure", selection: { ...s, date: "" } })
          }
        >
          {de ? "Letzter verfügbarer Stand" : "Latest available"}
        </button>
      </label>
    );
  return (
    <StandaloneFrame beforeLogin={() => saveMapReturn(state.active, catalogDatasets, view)}>
      <div
        className="app-root explorer"
        onKeyDown={(e) => {
          if (e.key === "Escape" && !detail) {
            close();
          }
        }}
      >
        <MapLayers
          layers={mapLayers}
          initialView={bookmark?.view}
          basemap={basemap}
          home={home}
          de={de}
          onInfo={openDetails}
          onClear={close}
          onViewChange={setView}
          focusData={focusData}
        />
        <button className="explorer-map-control explorer-add-file" aria-label={de ? "Eigene Datei hinzufügen" : "Add your own file"}
          title={de ? "Eigene Datei hinzufügen" : "Add your own file"} disabled={importOpen || ownDatasets.filter(d => !d.webSource).length >= 8}
          onClick={() => {close(); setImportOpen(true);}}><Icon name="add" /></button>
        {importOpen && <ImportWizard de={de}
          onPreview={dataset => {setPending(dataset); setFocusData(dataset.local!.data); dispatch({type:"preview", selection:{id:dataset.key,metric:dataset.metrics[0].key,date:""}});}}
          onClearPreview={() => {dispatch({type:"close"});setPending(null);}}
          onAdd={dataset => {setOwnDatasets(old => [...old,dataset]);setPending(null);dispatch({type:"pin", selection:{id:dataset.key,metric:dataset.metrics[0].key,date:""}});setImportOpen(false);}}
          onClose={() => {setPending(null);dispatch({type:"close"});setImportOpen(false);setDetail(null);}}
          onDetails={openDetails} />}
        <div
          inert={importOpen || undefined}
          className="explorer-top"
          onMouseLeave={() => {
            if (!touch && openTheme) {
              if (hover.current) clearTimeout(hover.current);
              dispatch({ type: "close" });
              setOpenTheme(null);
            }
          }}
        >
          <nav
            className="explorer-themes"
            aria-label={
              de ? "Datenquellen nach Thema" : "Data sources by theme"
            }
          >
            {themes.map((theme) => (
              <button
                key={theme}
                className={openTheme === theme ? "is-open" : ""}
                style={
                  { "--theme-color": themeColors[theme] } as React.CSSProperties
                }
                aria-label={labels[theme][de ? 0 : 1]}
                title={labels[theme][de ? 0 : 1]}
                aria-expanded={openTheme === theme}
                aria-controls="explorer-source-picker"
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") {
                    setBasemapOpen(false);
                    setOpenTheme(theme);
                    setPanel(null);
                    dispatch({ type: "close" });
                  }
                }}
                onFocus={() => {
                  if (pointer.current === "keyboard") {
                    setBasemapOpen(false);
                    setOpenTheme(theme);
                    setPanel(null);
                  }
                }}
                onKeyDown={() => {
                  pointer.current = "keyboard";
                }}
                onPointerDown={(e) => {
                  pointer.current = e.pointerType;
                }}
                onClick={() => {
                  setBasemapOpen(false);
                  setOpenTheme(
                    openTheme === theme && pointer.current !== "mouse"
                      ? null
                      : theme,
                  );
                  setPanel(null);
                  dispatch({ type: "close" });
                }}
              >
                <Icon name={theme} />
                {state.active.filter(
                  (s) => datasets.find((d) => d.key === s.id)?.theme === theme,
                ).length > 0 && (
                  <span className="explorer-theme-count">
                    {
                      state.active.filter(
                        (s) =>
                          datasets.find((d) => d.key === s.id)?.theme === theme,
                      ).length
                    }
                  </span>
                )}
              </button>
            ))}
          </nav>
          {openTheme && (
            <section
              id="explorer-source-picker"
              className="explorer-picker"
              aria-label={labels[openTheme][de ? 0 : 1]}
            >
              <header>
                <Icon name={openTheme} />
                <strong>{labels[openTheme][de ? 0 : 1]}</strong>
                <button
                  aria-label={de ? "Auswahl schließen" : "Close selection"}
                  onClick={close}
                >
                  <Icon name="close" />
                </button>
              </header>
              <div className="explorer-search">
                <Icon name="search" />
                <input
                  type="search"
                  aria-label={`${de ? "Suchen in" : "Search in"} ${labels[openTheme][de ? 0 : 1]}`}
                  placeholder={de ? "Datenquellen suchen …" : "Search data sources …"}
                  value={queries[openTheme] ?? ""}
                  onFocus={() => {
                    if (hover.current) clearTimeout(hover.current);
                    dispatch({ type: "close" });
                  }}
                  onChange={(e) => search(e.target.value)}
                />
                {queries[openTheme] && <button
                  aria-label={de ? "Suche leeren" : "Clear search"}
                  onClick={() => search("")}
                ><Icon name="close" /></button>}
              </div>
              <div className="explorer-picker-list">
                {catalogPartial && !catalogLoading && !catalogError && openTheme !== "own" && (
                  <p className="explorer-warning" role="status">
                    {de ? "Stationsstandorte und Dateilisten sind teilweise nicht verfügbar." : "Some station locations and file lists are unavailable."}{" "}
                    <button onClick={() => setCatalogRetry(n => n + 1)}>{de ? "Erneut versuchen" : "Retry"}</button>
                  </p>
                )}
                {catalogLoading && openTheme !== "own" ? (
                  <p role="status">
                    {de ? "Katalog wird geladen" : "Loading catalog"}
                  </p>
                ) : catalogError && openTheme !== "own" ? (
                  <p role="alert">
                    {de ? "Katalog nicht erreichbar" : "Catalog unavailable"}{" "}
                    <button onClick={() => setCatalogRetry((n) => n + 1)}>
                      {de ? "Erneut versuchen" : "Retry"}
                    </button>
                  </p>
                ) : (
                  visibleDatasets.map((d) => {
                      const active = state.active.some((s) => s.id === d.key),
                        preview = state.preview?.id === d.key,
                        loading =
                          (active || preview) &&
                          dataFor(selected(d))?.status === "loading";
                      return (
                        <div key={d.key} className="explorer-source-row">
                          <button
                            data-dataset={d.key}
                            className={
                              "explorer-source " +
                              (active
                                ? "is-active "
                                : preview
                                  ? "is-preview "
                                  : "")
                            }
                            aria-pressed={active}
                            disabled={!d.available}
                            aria-label={d.label}
                            title={d.title}
                            onPointerEnter={(e) => {
                              if (e.pointerType === "mouse") candidate(d);
                            }}
                            onPointerLeave={() => {
                              if (hover.current) clearTimeout(hover.current);
                            }}
                            onPointerDown={(e) => {
                              pointer.current = e.pointerType;
                            }}
                            onKeyDown={() => {
                              pointer.current = "keyboard";
                            }}
                            onFocus={() => {
                              if (pointer.current === "keyboard") candidate(d);
                            }}
                            onClick={(e) =>
                              activate(
                                d,
                                pointer.current === "touch" ||
                                  pointer.current === "pen" ||
                                  (touch && e.detail !== 0)
                                  ? "tap"
                                  : "pin",
                              )
                            }
                          >
                            <Icon
                              name={
                                loading
                                  ? "loading"
                                  : active
                                    ? "check"
                                    : preview
                                      ? "add"
                                      : d.icon ?? d.theme
                              }
                            />
                            <span>{d.label}</span>
                            {!d.available && <Icon name="warning" />}
                          </button>
                          <AccessBadge dataset={d} de={de} />
                          <button
                            className="explorer-info"
                            aria-label={`${de ? "Informationen zu" : "Information about"} ${d.label}`}
                            onClick={() => openDetails(d.key)}
                          >
                            <Icon name="info" />
                          </button>
                        </div>
                      );
                    })
                )}
                {(openTheme === "own" || (!catalogLoading && !catalogError)) && !visibleDatasets.length && (
                  <p className="explorer-search-empty" role="status">
                    {openTheme === "own" && !queries.own ? de ? "Hier erscheinen deine importierten Dateien." : "Your imported files appear here." : de ? "Keine passenden Datenquellen" : "No matching data sources"}
                  </p>
                )}
              </div>
            </section>
          )}
        </div>
        <div className="explorer-tools">
          <button className="explorer-map-control"
            ref={basemapButton}
            aria-label={de ? "Basiskarte" : "Basemap"}
            title={de ? "Basiskarte" : "Basemap"}
            aria-expanded={basemapOpen}
            aria-controls="explorer-basemaps"
            onClick={() => { setBasemapOpen(open => !open); setPanel(null); setOpenTheme(null); dispatch({type: "close"}); }}
          ><Icon name={BASEMAPS[basemap].icon} /></button>
          <button className="explorer-map-control"
            aria-label={de ? "Wuppertal anzeigen" : "Show Wuppertal"}
            title={de ? "Wuppertal anzeigen" : "Show Wuppertal"}
            onClick={() => setHome((n) => n + 1)}
          >
            <Icon name="home" />
          </button>
          <button className="explorer-map-control"
            aria-label={`${de ? "Aktive Layer" : "Active layers"} (${state.active.length})`}
            title={de ? "Aktive Layer" : "Active layers"}
            aria-expanded={panel === "layers"}
            onClick={() => {
              setBasemapOpen(false);
              setPanel(panel === "layers" ? null : "layers");
              setOpenTheme(null);
              dispatch({ type: "close" });
            }}
          >
            <Icon name="map" />
            <span>{state.active.length}</span>
          </button>
          <button className="explorer-map-control"
            aria-label={de ? "Legende" : "Legend"}
            title={de ? "Legende" : "Legend"}
            aria-expanded={legendOpen}
            onClick={() => setLegendOpen((open) => !open)}
          >
            <Icon name="legend" />
          </button>
        </div>
        <div className="explorer-side-panels">
        {basemapOpen && <section id="explorer-basemaps" className="explorer-basemaps" aria-label={de ? "Basiskarte auswählen" : "Choose basemap"}>
          <header><strong>{de ? "Basiskarte" : "Basemap"}</strong><button aria-label={de ? "Schließen" : "Close"} onClick={() => { setBasemapOpen(false); basemapButton.current?.focus(); }}><Icon name="close" /></button></header>
          <div role="radiogroup" aria-label={de ? "Kartenhintergrund" : "Map background"}>
            {(Object.keys(BASEMAPS) as Basemap[]).map(key => <button
              key={key} role="radio" aria-checked={basemap === key} tabIndex={basemap === key ? 0 : -1}
              onClick={() => { setBasemap(key); setBasemapOpen(false); basemapButton.current?.focus(); }}
              onKeyDown={event => {
                const keys = Object.keys(BASEMAPS) as Basemap[];
                const step = ["ArrowRight", "ArrowDown"].includes(event.key) ? 1 : ["ArrowLeft", "ArrowUp"].includes(event.key) ? -1 : 0;
                if (!step) return;
                event.preventDefault();
                const next = keys[(keys.indexOf(key) + step + keys.length) % keys.length];
                setBasemap(next);
                (event.currentTarget.parentElement?.children[keys.indexOf(next)] as HTMLElement)?.focus();
              }}
            ><span className={`explorer-basemap-swatch explorer-basemap-swatch--${key}`}><Icon name={BASEMAPS[key].icon} /></span><span>{de ? BASEMAPS[key].de : BASEMAPS[key].en}</span>{basemap === key && <Icon name="check" />}</button>)}
          </div>
        </section>}
        {([
          ...(panel ? ["layers" as const] : []),
          ...(legendOpen ? ["legend" as const] : []),
        ]).map((panel) => (
          <section
            key={panel}
            className={`explorer-panel explorer-panel--${panel}`}
            aria-label={
              panel === "legend"
                ? de
                  ? "Legende"
                  : "Legend"
                : de
                  ? "Aktive Layer"
                  : "Active layers"
            }
          >
            <header>
              <strong>
                {panel === "legend"
                  ? de
                    ? "Legende"
                    : "Legend"
                  : de
                    ? "Aktive Layer"
                    : "Active layers"}
              </strong>
              <button
                aria-label={de ? "Schließen" : "Close"}
                onClick={() =>
                  panel === "legend" ? setLegendOpen(false) : setPanel(null)
                }
              >
                <Icon name="close" />
              </button>
            </header>
            <div className="explorer-panel-body">
              {(panel === "legend" ? selections : state.active).map((s) => {
                const d = datasets.find((d) => d.key === s.id);
                if (!d) return null;
                const result = dataFor(s),
                  data = result?.data,
                  metric =
                    d.metrics.find((m) => m.key === s.metric) ?? d.metrics[0];
                return (
                  <article key={s.id} className="explorer-active-item" data-layer={s.id}>
                    <div className="explorer-active-heading">
                      <Icon name={d.icon ?? d.theme} />
                      <strong>{d.label}</strong>
                      {state.preview?.id === s.id && (
                        <small>{de ? "Vorschau" : "Preview"}</small>
                      )}
                      {panel === "legend" && <LayerColorPicker
                        label={d.label} de={de}
                        color={layerColors[d.key] ?? d.color ?? (metric.key === "geometry" || metric.limits === null ? themeColors[d.theme] : COLORS[2])}
                        visibility={state.preview?.id === s.id ? 40 : 100 - (layerTransparency[d.key] ?? defaultTransparency(data))}
                        visibilityDisabled={!data || state.preview?.id === s.id}
                        customized={Boolean(layerColors[d.key]) || (state.preview?.id !== s.id && layerTransparency[d.key] !== undefined)}
                        onColorChange={value => changeColor(d.key, value)}
                        onVisibilityChange={value => changeTransparency(d.key, 100 - value)}
                        onReset={() => {
                          changeColor(d.key);
                          if (state.preview?.id !== s.id) changeTransparency(d.key);
                        }}
                      />}
                      <button
                        aria-label={`${de ? "Details" : "Details"} ${d.label}`}
                        onClick={() => openDetails(d.key)}
                      >
                        <Icon name="info" />
                      </button>
                      {panel === "layers" && (
                        <>
                          <button
                            aria-label={`${de ? "Darstellung" : "Display"} ${d.label}`}
                            aria-expanded={settings === s.id}
                            onClick={() =>
                              setSettings(settings === s.id ? null : s.id)
                            }
                          >
                            <Icon name="settings" />
                          </button>
                          <button
                            aria-label={`${de ? "Entfernen" : "Remove"} ${d.label}`}
                            onClick={() =>
                              dispatch({ type: "remove", id: s.id })
                            }
                          >
                            <Icon name="close" />
                          </button>
                        </>
                      )}
                    </div>
                    {result?.status === "loading" ? (
                      <p role="status" className="explorer-loading">
                        <Icon name="loading" />
                        <span>{de ? "Wird geladen" : "Loading"}</span>
                      </p>
                    ) : result?.status === "error" ? (
                      <p role="alert">
                        {de ? "Quelle nicht erreichbar" : "Source unavailable"}{" "}
                        <button onClick={() => setRetry((n) => n + 1)}>
                          {de ? "Erneut versuchen" : "Retry"}
                        </button>
                      </p>
                    ) : (
                      data && (
                        <>
                          <small>
                            {de ? metric.de : metric.en}{" "}
                            {metric.unit && `(${metric.unit})`}
                          </small>
                          {data.period && (
                            <small className="explorer-period">
                              {data.period}{" "}
                              {d.period
                                ? ""
                                : data.provenance.aggregation === "sum"
                                  ? de
                                    ? " / Summe"
                                    : " / sum"
                                  : data.provenance.aggregation === "latest"
                                    ? de
                                      ? " / letzter Stand"
                                      : " / latest snapshot"
                                    : data.provenance.aggregation === "daily-total"
                                      ? de ? " / Tagessumme" : " / daily total"
                                      : data.provenance.aggregation === "circular-mean"
                                        ? de ? " / mittlere Richtung" : " / mean direction"
                                        : de ? " / Tagesmittel" : " / daily mean"}
                            </small>
                          )}
                          {panel === "legend" && (
                            <Legend data={data} dataset={layerColors[d.key] ? { ...d, color: layerColors[d.key] } : d} de={de} />
                          )}
                          {d.coverageNote && <p className="explorer-warning">{de ? d.coverageNote.de : d.coverageNote.en}</p>}
                          {data.warnings.length > 0 && (
                            <p className="explorer-warning">
                              <Icon name="warning" />
                              {layerWarning(data.warnings, de)}
                              {!d.local && !data.warnings.includes("zoom-required") && !data.warnings.includes("feature-limit") &&
                                <button onClick={() => setRetry((n) => n + 1)}>{de ? "Erneut versuchen" : "Retry"}</button>}

                            </p>
                          )}
                        </>
                      )
                    )}
                    {panel === "layers" && settings === s.id && (
                      <div className="explorer-settings">
                        <label>
                          {de ? "Messgröße" : "Metric"}
                          <select
                            aria-label={`${de ? "Messgröße" : "Metric"} ${d.label}`}
                            value={s.metric}
                            onChange={(e) =>
                              dispatch({
                                type: "configure",
                                selection: { ...s, metric: e.target.value },
                              })
                            }
                          >
                            {d.metrics.map((m) => (
                              <option key={m.key} value={m.key}>
                                {de ? m.de : m.en}
                              </option>
                            ))}
                          </select>
                        </label>
                        {periodControl(s, d)}
                      </div>
                    )}
                  </article>
                );
              })}
              {!state.active.length && !state.preview && (
                <p className="explorer-empty">
                  {de
                    ? "Noch keine Datenlayer ausgewählt."
                    : "No data layers selected."}
                </p>
              )}
            </div>
            {panel === "layers" && state.active.length > 0 && (
              <footer>
                <button onClick={() => dispatch({ type: "clear" })}>
                  {de ? "Alle entfernen" : "Remove all"}
                </button>
              </footer>
            )}
          </section>
        ))}
        </div>
        <Suspense fallback={null}><MapChat de={de} layers={chatLayers} onChange={applyChatChanges}/></Suspense>
        {catalogError && !openTheme && (
          <div className="explorer-notice" role="alert">
            {de ? "Katalog nicht erreichbar" : "Catalog unavailable"}{" "}
            <button onClick={() => setCatalogRetry((n) => n + 1)}>
              {de ? "Erneut versuchen" : "Retry"}
            </button>
          </div>
        )}
        {detailDataset && (
          <Details
            key={detailDataset.key}
            dataset={detailDataset}
            selection={detailSelection}
            data={detailSelection ? dataFor(detailSelection)?.data : undefined}
            de={de}
            onClose={() => setDetail(null)}
          />
        )}
      </div>
    </StandaloneFrame>
  );
}
function Legend({
  data,
  dataset,
  de,
}: {
  data: LayerData;
  dataset: Dataset;
  de: boolean;
}) {
  const m = data.metric;
  if (data.statistics) {
    const value = data.features[0]?.properties.value;
    return <div className="explorer-legend explorer-stat-summary">
      <strong>{value == null ? (de ? "Keine Daten" : "No data") : value.toLocaleString(de ? "de-DE" : "en-GB")}</strong>
      <span>{de ? "Gesamtstadt Wuppertal" : "City of Wuppertal"}</span>
    </div>;
  }
  return (
    <div className="explorer-legend">
      {m.key === "geometry" ? (
        <span className="explorer-geometry-key">
          <i style={{ background: dataset.color ?? themeColors[dataset.theme] }} />
          {de ? m.de : m.en}
        </span>
      ) : (
        <>
          {m.limits !== null ? <>
          <div className="explorer-ramp">
            {colorScale(dataset.color).map((c) => (
              <i key={c} style={{ background: c }} />
            ))}
          </div>
          <div className="explorer-scale">
            {m.limits?.map((n, index) => (
              <span key={n}>{index === 0 ? `<${m.limits![1] ?? n}` : index === m.limits!.length - 1 ? `≥${n.toLocaleString(de ? "de-DE" : "en-GB")}` : `${n.toLocaleString(de ? "de-DE" : "en-GB")}–<${m.limits![index + 1].toLocaleString(de ? "de-DE" : "en-GB")}`}</span>
            ))}
          </div>
          </> : <span className="explorer-geometry-key">
            <i style={{ background: color(0, m, dataset.theme, dataset.color) }} />
            {de ? m.de : m.en}
          </span>}
          <span className="explorer-geometry-key">
            <i style={{ background: color(null, m, dataset.theme) }} />
            {de ? "Keine Messdaten" : "No measurements"}
          </span>
        </>
      )}
    </div>
  );
}
