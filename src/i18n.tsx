/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";

export type SupportedLanguage = "en" | "de";

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = ["en", "de"];
export const DEFAULT_LANGUAGE: SupportedLanguage = "en";
export const LANGUAGE_STORAGE_KEY = "solid-dataspace.language";
export const LANGUAGE_EVENT = "solid-dataspace-language-change";
export const LANGUAGE_MESSAGE_TYPE = "solid-dataspace-language-change";

type HostBridge = {
  getLanguage?: () => string;
  setLanguage?: (language: SupportedLanguage) => void | Promise<void>;
  subscribeLanguage?: (callback: (language: SupportedLanguage) => void) => () => void;
};

type ParentWindow = Window & {
  __SOLID_DATASPACE_AUTH__?: HostBridge;
};

const enToDe: Record<string, string> = {
  "Loading measurements": "Messwerte werden geladen",
  "Measurements available": "Messwerte vorhanden",
  "No recent measurements": "Keine aktuellen Messwerte",
  "Source unreachable": "Quelle nicht erreichbar",
  "Data cannot be interpreted": "Daten nicht auswertbar",
  "Last known measurement": "Letzte bekannte Messung",
  "Location from catalog": "Standort aus dem Katalog",
  "Approximate location": "ungefähre Position",
  "Catalog stations": "Stationen im Katalog",

  "Click a station or district for details.": "Klicke auf eine Station oder einen Stadtteil, um Details zu öffnen.",
  "Catalog datasets": "Katalog-Datensätze",
  "No catalog datasets for this map view.": "Keine Katalog-Datensätze für diese Kartenansicht.",
  "Files": "Dateien",
  "Description": "Beschreibung",
  "Source file": "Quelldatei",
  "Supporting functions": "Verwendete Hilfsfunktionen",
  "Program details": "Programmdetails",
  "No catalog parameters.": "Keine Katalogparameter hinterlegt.",
  "Find dataset": "Datensatz suchen",
  "Datasets included from the catalog": "Aus dem Katalog eingebundene Datensätze",
  "No matching datasets.": "Keine passenden Datensätze.",
  "Partially available": "Teilweise verfügbar",
  "Files and history": "Dateien und Historie",
  "Files of this dataset": "Dateien dieses Datensatzes",
  "Select a file to view its details and transformation.": "Wähle eine Datei, um ihre Details und ihr Transformationsprogramm anzuzeigen.",
  "Show more files": "Weitere Dateien anzeigen",
  "Current file": "Aktuelle Datei",
  "Selected file": "Ausgewählte Datei",
  "File status": "Dateistatus",
  "Dataset status": "Datensatzstatus",
  "Find file": "Datei suchen",
  "Loaded": "Geladen",
  "Loading": "Wird geladen",
  "Archive file": "Archivdatei",
  "Unavailable": "Nicht verfügbar",
  "Cannot transform": "Transformation nicht möglich",
  "No matching files.": "Keine passenden Dateien.",
  "No supported sources in this registry catalog.": "Keine unterstützten Quellen im Katalog dieser Registry.",
  "Registry catalog is currently unavailable.": "Der Katalog dieser Registry ist derzeit nicht verfügbar.",
  "Catalog dataset": "Datensatz aus dem Katalog",
  "Dataset information": "Datensatzinformationen",
  "Dataset": "Datensatz",
  "Transformation": "Transformation",
  "File": "Datei",
  "Status": "Status",
  "Pod": "Pod",
  "Publisher": "Herausgeber",
  "Format": "Format",
  "Observations": "Messwerte",
  "Catalog record": "Katalogeintrag",
  "Schema / model": "Schema / Modell",
  "The source could not be read. Existing Pod data and permissions were not changed.": "Die Quelle konnte nicht gelesen werden. Vorhandene Pod-Daten und Freigaben wurden nicht verändert.",
  "The file could not be mapped to the target representation. Check its format and catalog parameters.": "Die Datei konnte nicht in die Zielrepräsentation überführt werden. Bitte Format und Katalogparameter prüfen.",
  "This is the transformation executed by this app. Parameters come from the catalog.": "Dies ist die von dieser App ausgeführte Transformation. Die Parameter stammen aus dem Katalog.",
  "Program": "Programm",
  "Target representation": "Zielrepräsentation",
  "Catalog parameters": "Katalogparameter",
  "Transformation program": "Transformationsprogramm",
  "Close": "Schließen",
  "No description provided.": "Keine Beschreibung vorhanden.",

  "Environmental catalog": "Umweltkatalog",
  "Weather & water": "Wetter & Gewässer",
  "Wind speed": "Windgeschwindigkeit",
  "Wind direction": "Windrichtung",
  "Precipitation (available intervals)": "Niederschlag (verfügbare Intervalle)",
  "Water level (gauge reference)": "Wasserstand (Pegelbezug)",
  "Discharge": "Abfluss",
  "Water temperature": "Wassertemperatur",
  "Roof station, about 30 m above ground; delayed half-hour observations.": "Dachstation, etwa 30 m über Grund; verzögert veröffentlichte Halbstundenwerte.",
  "Weather station": "Wetterstation",
  "Soil / plant sensors": "Boden-/Pflanzensensoren",
  "Street:": "Straße:",
  "District:": "Stadtbezirk:",
  "Device:": "Gerät:",
  "Coordinates:": "Koordinaten:",
  "Location:": "Standort:",
  "Time:": "Zeit:",
  "Source:": "Quelle:",
  "Model:": "Modell:",
  "Quality:": "Qualitätskennzeichen:",
  "Air temperature:": "Lufttemperatur:",
  "Humidity:": "Luftfeuchtigkeit:",
  "Air pressure:": "Luftdruck:",
  "Temp:": "Temperatur:",
  "Moisture:": "Bodenfeuchte:",
  "Water column:": "Wassersäule:",
  "Soil suction:": "Bodensaugspannung:",
  "Temp total:": "Temperatur gesamt:",
  "Moisture total:": "Bodenfeuchte gesamt:",
  "Water column total:": "Wassersäule gesamt:",
  "Soil suction total:": "Bodensaugspannung gesamt:",
  "Latest interval:": "Letztes Messintervall:",
  "Left / right:": "Links / rechts:",
  "Avg speed:": "Durchschnittsgeschwindigkeit:",
  "Average speed:": "Durchschnittsgeschwindigkeit:",
  "Total count:": "Gesamtzahl:",
  "Left count:": "Anzahl links:",
  "Right count:": "Anzahl rechts:",
  "Packets in interval:": "Datenpakete im Messintervall:",
  "bikes": "Fahrräder",
  Language: "Sprache",
  English: "Englisch",
  German: "Deutsch",
  "Loading GeoJSON...": "GeoJSON wird geladen...",
  "Loading your personal environmental view …":
    "Deine persönliche Umweltansicht wird geladen …",
  "Environmental Monitoring": "Umweltmonitoring",
  "Error while generating local weather values.":
    "Fehler beim Generieren lokaler Wetterwerte.",
  "Error while updating catalog weather stations.":
    "Fehler beim Aktualisieren der Katalog-Wetterstationen.",
  "Current weather": "Aktuelles Wetter",
  Source: "Quelle",
  Updated: "Aktualisiert",
  "No current weather data available.": "Keine aktuellen Wetterdaten verfügbar.",
  "Private weather station": "Private Wetterstation",
  "Air temperature": "Lufttemperatur",
  "Air pressure": "Luftdruck",
  "Weather": "Wetter",
  "Loading weather history…": "Wetterverlauf wird geladen…",
  "Sensor.Community history is currently unavailable. Other data sources remain available.": "Der Sensor.Community-Verlauf ist derzeit nicht verfügbar. Andere Datenquellen bleiben verfügbar.",
  "Sensor.Community history is incomplete. Available measurements are shown; averages may be incomplete.": "Der Sensor.Community-Verlauf ist unvollständig. Verfügbare Messwerte werden angezeigt; Mittelwerte können unvollständig sein.",
  "Loaded history files:": "Geladene Historiendateien:",
  "Retry missing files": "Fehlende Dateien erneut laden",
  "History incomplete: averages use the available measurements.": "Historie unvollständig: Mittelwerte basieren auf den verfügbaren Messungen.",
  "Retry": "Erneut versuchen",
  "Weather settings": "Wettereinstellungen",
  "Map settings": "Karteneinstellungen",
  "Map view": "Kartenansicht",
  "Data status": "Datenstand",
  "Open sidebar": "Seitenleiste öffnen",
  "Close sidebar": "Seitenleiste schließen",
  "Weather history": "Wetterverlauf",
  "Time interval": "Zeitintervall",
  "Hourly": "Stündlich",
  "Daily": "Täglich",
  "Date": "Datum",
  "Play": "Abspielen",
  "Pause": "Pause",
  "Play history": "Verlauf abspielen",
  "Pause history": "Verlauf pausieren",
  "Weather time": "Zeitpunkt der Wetterdaten",
  "Latest data": "Neueste Daten",
  "stations": "Stationen",
  "stations with data in this interval": "Stationen mit Daten in diesem Zeitraum",
  "No measurements in this interval.": "Keine Messungen in diesem Zeitraum.",
  "No weather observations available.": "Keine Wettermessungen verfügbar.",
  "DWD daily means are available in Daily mode.": "DWD-Tagesmittel sind in der Tagesansicht verfügbar.",
  "Daily means per station; gaps remain empty.": "Tagesmittel je Station; Datenlücken bleiben leer.",
  "Historical data; not a live weather view.": "Historische Daten; keine Live-Wetteransicht.",
  "Sea-level pressure": "Luftdruck auf Meereshöhe",
  "Sea-level pressure (hPa)": "Luftdruck auf Meereshöhe (hPa)",
  "Weather measurements": "Wettermessungen",
  "Approximate published location; district assignment may be uncertain.": "Ungefähre veröffentlichte Position; Stadtteilzuordnung möglicherweise ungenau.",
  "Includes approximate sensor locations.": "Enthält ungefähre Sensorpositionen.",
  "Reported pressure (not included in district mean)": "Gemeldeter Luftdruck (nicht im Stadtteilmittel enthalten)",
  "Last measurement in interval": "Letzte Messung im Zeitraum",
  "Location from station configuration.": "Position aus der Stationskonfiguration.",
  "Incomplete source file; complete observations only.": "Unvollständige Quelldatei; nur vollständige Messungen berücksichtigt.",
  "Catalog entry": "Katalogeintrag",
  "Latest weather measurement": "Letzte Wettermessung",
  "Measured": "Gemessen",
  "Unavailable weather sources:": "Nicht verfügbare Wetterquellen:",
  "Weather stations": "Wetterstationen",
  "Latest soil sensor measurement": "Neueste Bodensensor-Messung",
  "Latest weather station update": "Neueste Wetterstations-Aktualisierung",
  "Latest bicycle sensor update": "Neueste Fahrrad-Sensor-Aktualisierung",
  "No measurement data loaded yet.": "Noch keine Messdaten geladen.",
  "No weather station data loaded yet.": "Noch keine Wetterstationsdaten geladen.",
  "No bicycle sensor data loaded yet.": "Noch keine Fahrrad-Sensordaten geladen.",
  "Weather report": "Wetterbericht",
  Temperature: "Temperatur",
  Humidity: "Luftfeuchtigkeit",
  Pressure: "Luftdruck",
  "Soil temperature by depth": "Bodentemperatur nach Tiefe",
  "Soil moisture by depth": "Bodenfeuchte nach Tiefe",
  "Soil water column by depth": "Bodenwassersäule nach Tiefe",
  "Soil suction by depth": "Bodensaugspannung nach Tiefe",
  Activity: "Aktivit\u00e4t",
  Walking: "Gehen",
  Cycling: "Radfahren",
  Completed: "Abgeschlossen",
  Distance: "Distanz",
  "Active time": "Aktive Zeit",
  "Average pace": "Durchschnittstempo",
  "Average speed": "Durchschnittsgeschwindigkeit",
  "Estimated steps": "Gesch\u00e4tzte Schritte",
  "Calculated from the planned route - not measured data.":
    "Aus der geplanten Route berechnet \u2013 keine Messwerte.",
  Contributors: "Spenderzahl",
  contributor: "Spenderin oder Spender",
  contributors: "Spenderinnen und Spender",
  "Completed tours": "Abgeschlossene Touren",
  "completed tour": "abgeschlossene Tour",
  "completed tours": "abgeschlossene Touren",
  "Average active time": "Durchschnittliche aktive Zeit",
  "Average estimated steps": "Durchschnittlich gesch\u00e4tzte Schritte",
  "Aggregated route": "Aggregierte Route",
  "Calculated from the planned routes - not measured data.":
    "Aus den geplanten Routen berechnet \u2013 keine Messwerte.",
};

Object.assign(enToDe, {
  "No numeric values.": "Keine numerischen Werte.",
  "No sensor data preloaded for this district.":
    "Für diesen Bezirk sind keine Sensordaten vorgeladen.",
  "No time series data.": "Keine Zeitreihendaten.",
  "Time series": "Zeitreihe",
  "Time series chart": "Zeitreihendiagramm",
  "No measurements.": "Keine Messungen.",
  Legend: "Legende",
  "Expand legend": "Legende aufklappen",
  "Collapse legend": "Legende einklappen",
  "Color scale": "Farbskala",
  "Weather station": "Wetterstation",
  "Soil sensor": "Bodensensor",
  "District": "Stadtteil",
  "No data": "Keine Daten",
  "bikes": "Fahrräder",
  Sensors: "Sensoren",
  "Toggle legend": "Legende umschalten",
  "Bicycle counter": "Fahrradzähler",
  "Bicycle count": "Fahrradanzahl",
  "Count & speed": "Anzahl & Geschwindigkeit",
  "Movement count (bikes)": "Gezählte Fahrräder",
  "Movement sensor": "Bewegungssensor",
  "Bicycle measurements": "Fahrradmessungen",
  "Movement measurements": "Bewegungsmessungen",
  "Weather station measurements": "Wetterstationsmessungen",
  "Weather / temperature sensor": "Wetter-/Temperatursensor",
  "Plant / soil sensor": "Pflanzen-/Bodensensor",
  "Soil measurements": "Bodenmessungen",
  "Air pressure (hPa)": "Luftdruck (hPa)",
  "Air temperature (°C)": "Lufttemperatur (°C)",
  "Air temperature (&deg;C)": "Lufttemperatur (&deg;C)",
  "Average speed (km/h)": "Durchschnittsgeschwindigkeit (km/h)",
  "Humidity (%)": "Luftfeuchtigkeit (%)",
  "Soil moisture (%)": "Bodenfeuchte (%)",
  "Soil suction (pF)": "Bodensaugspannung (pF)",
  "Soil temperature (°C)": "Bodentemperatur (°C)",
  "Soil temperature (&deg;C)": "Bodentemperatur (&deg;C)",
  "Soil water column (dm)": "Bodenwassersäule (dm)",
  Sensor: "Sensor",
  "Soil / plant sensor": "Boden-/Pflanzensensor",
  Type: "Typ",
  Value: "Wert",
  Bicycle: "Fahrrad",
  Movement: "Bewegung",
  "Soil sensors": "Bodensensoren",
  "Error:": "Fehler:",
});

const deToEn: Record<string, string> = Object.entries(enToDe).reduce(
  (acc, [en, de]) => {
    acc[de] = en;
    return acc;
  },
  {} as Record<string, string>
);

function withOriginalWhitespace(original: string, translated: string): string {
  const leading = original.match(/^\s*/)?.[0] || "";
  const trailing = original.match(/\s*$/)?.[0] || "";
  return `${leading}${translated}${trailing}`;
}

export function normalizeLanguage(value: unknown): SupportedLanguage {
  const normalized = String(value || "").trim().toLowerCase();
  if (normalized.startsWith("de")) return "de";
  if (normalized.startsWith("en")) return "en";
  return DEFAULT_LANGUAGE;
}

function getLanguageFromUrl(): SupportedLanguage | "" {
  try {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("lang") || params.get("language");
    return value ? normalizeLanguage(value) : "";
  } catch {
    return "";
  }
}

function getParentBridge(): HostBridge | undefined {
  if (window.parent === window) return undefined;
  try {
    if (window.parent.location.origin !== window.location.origin) return undefined;
    return (window.parent as ParentWindow).__SOLID_DATASPACE_AUTH__;
  } catch {
    return undefined;
  }
}

function readStoredLanguage(): SupportedLanguage | "" {
  try {
    const value = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return value ? normalizeLanguage(value) : "";
  } catch {
    return "";
  }
}

function writeStoredLanguage(language: SupportedLanguage): void {
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Ignore storage failures.
  }
}

function resolveInitialLanguage(): SupportedLanguage {
  const bridgeLanguage = getParentBridge()?.getLanguage?.();
  return (
    getLanguageFromUrl() ||
    (bridgeLanguage ? normalizeLanguage(bridgeLanguage) : "") ||
    readStoredLanguage() ||
    DEFAULT_LANGUAGE
  );
}

export function translateText(value: string | null | undefined, language: SupportedLanguage): string {
  if (typeof value !== "string" || !value.trim()) return value || "";
  const body = value.trim();
  if (language === "de") {
    return Object.prototype.hasOwnProperty.call(enToDe, body) ? withOriginalWhitespace(value, enToDe[body]) : value;
  }
  return Object.prototype.hasOwnProperty.call(deToEn, body) ? withOriginalWhitespace(value, deToEn[body]) : value;
}

function translateElementAttributes(element: Element, language: SupportedLanguage): void {
  ["title", "placeholder", "aria-label", "alt"].forEach((name) => {
    if (!element.hasAttribute(name)) return;
    const current = element.getAttribute(name) || "";
    const next = translateText(current, language);
    if (next !== current) element.setAttribute(name, next);
  });
}

function translateNode(node: Node, language: SupportedLanguage): void {
  // User data and code are not UI copy. Respect the HTML translation boundary
  // across embedded apps as well as in the standalone document.
  // https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/translate
  const element = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
  if (element?.closest('[translate="no"], .notranslate, [data-i18n-skip], [contenteditable]:not([contenteditable="false"])')) return;
  if (node.nodeType === Node.TEXT_NODE) {
    const next = translateText(node.nodeValue || "", language);
    if (next !== node.nodeValue) node.nodeValue = next;
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const tagName = element!.tagName;
  if (["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA"].includes(tagName)) {
    return;
  }

  translateElementAttributes(element!, language);
  node.childNodes.forEach((child) => translateNode(child, language));
}

export function applyDocumentTranslations(language: SupportedLanguage, root: Node = document.body): void {
  if (!root) return;
  document.documentElement.lang = language;
  translateNode(root, language);
}

function installDomTranslator(getLanguage: () => SupportedLanguage): () => void {
  let scheduled = false;
  const run = () => {
    scheduled = false;
    applyDocumentTranslations(getLanguage());
  };
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    window.requestAnimationFrame(run);
  };

  const observer = new MutationObserver(schedule);
  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["title", "placeholder", "aria-label", "alt"],
    });
    schedule();
  }
  return () => observer.disconnect();
}

function publishLanguage(language: SupportedLanguage): void {
  writeStoredLanguage(language);
  window.dispatchEvent(new CustomEvent(LANGUAGE_EVENT, { detail: { language } }));
  try {
    window.parent?.postMessage({ type: LANGUAGE_MESSAGE_TYPE, language }, "*");
  } catch {
    // Ignore cross-window failures.
  }
  void getParentBridge()?.setLanguage?.(language);
}

function subscribeLanguage(callback: (language: SupportedLanguage) => void): () => void {
  const handleEvent = (event: Event) => {
    const customEvent = event as CustomEvent<{ language?: string }>;
    callback(normalizeLanguage(customEvent.detail?.language));
  };
  const handleStorage = (event: StorageEvent) => {
    if (event.key === LANGUAGE_STORAGE_KEY && event.newValue) {
      callback(normalizeLanguage(event.newValue));
    }
  };
  const handleMessage = (event: MessageEvent) => {
    const data = event.data as { type?: string; language?: string };
    if (data?.type === LANGUAGE_MESSAGE_TYPE && data.language) {
      callback(normalizeLanguage(data.language));
    }
  };
  const unsubscribeBridge = getParentBridge()?.subscribeLanguage?.(callback);

  window.addEventListener(LANGUAGE_EVENT, handleEvent);
  window.addEventListener("storage", handleStorage);
  window.addEventListener("message", handleMessage);

  return () => {
    window.removeEventListener(LANGUAGE_EVENT, handleEvent);
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener("message", handleMessage);
    unsubscribeBridge?.();
  };
}

type I18nContextValue = {
  language: SupportedLanguage;
  setLanguage: (language: SupportedLanguage | string) => void;
  t: (value: string) => string;
};

const I18nContext = createContext<I18nContextValue>({
  language: DEFAULT_LANGUAGE,
  setLanguage: () => {},
  t: (value) => value,
});

type I18nProviderProps = {
  children: ReactNode;
  language?: SupportedLanguage | string | null;
};

export function I18nProvider({ children, language: controlledLanguage }: I18nProviderProps) {
  const [internalLanguage, setInternalLanguage] = useState<SupportedLanguage>(
    resolveInitialLanguage
  );
  const language = normalizeLanguage(controlledLanguage || internalLanguage);
  const languageRef = useRef(language);
  languageRef.current = language;

  const setLanguage = useCallback(
    (nextLanguage: SupportedLanguage | string) => {
      const normalized = normalizeLanguage(nextLanguage);
      if (!controlledLanguage) setInternalLanguage(normalized);
      publishLanguage(normalized);
    },
    [controlledLanguage]
  );

  useEffect(() => {
    applyDocumentTranslations(language);
  }, [language]);

  useEffect(() => installDomTranslator(() => languageRef.current), []);

  useEffect(
    () =>
      subscribeLanguage((nextLanguage) => {
        if (nextLanguage === languageRef.current) return;
        if (!controlledLanguage) setInternalLanguage(nextLanguage);
      }),
    [controlledLanguage]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      language,
      setLanguage,
      t: (key) => translateText(key, language),
    }),
    [language, setLanguage]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

type LanguageSelectProps = {
  className?: string;
  compact?: boolean;
  label?: string;
};

export function LanguageSelect({
  className = "",
  compact = false,
  label,
}: LanguageSelectProps) {
  const { language, setLanguage, t } = useI18n();
  return (
    <label className={`language-select ${className}`.trim()}>
      {!compact && <span className="language-select__label">{label || t("Language")}</span>}
      <select
        value={language}
        onChange={(event) => setLanguage(event.target.value)}
        aria-label={t("Language")}
        title={t("Language")}
      >
        <option value="en">{language === "de" ? "Englisch" : "English"}</option>
        <option value="de">Deutsch</option>
      </select>
    </label>
  );
}
