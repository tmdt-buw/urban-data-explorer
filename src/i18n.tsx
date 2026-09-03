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
  "Weather stations": "Wetterstationen",
  "Creating simulated weather stations...": "Simulierte Wetterstationen werden erstellt...",
  "Create simulated weather stations": "Simulierte Wetterstationen erstellen",
  "Remove simulated weather stations": "Simulierte Wetterstationen entfernen",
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
  Sensors: "Sensoren",
  "Toggle legend": "Legende umschalten",
  "Bicycle counter": "Fahrradzähler",
  "Bicycle count": "Fahrradanzahl",
  "Count & speed": "Anzahl & Geschwindigkeit",
  "Movement count (bikes)": "Bewegungsanzahl (Fahrr\u00e4der)",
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
    return enToDe[body] ? withOriginalWhitespace(value, enToDe[body]) : value;
  }
  return deToEn[body] ? withOriginalWhitespace(value, deToEn[body]) : value;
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
  if (node.nodeType === Node.TEXT_NODE) {
    const next = translateText(node.nodeValue || "", language);
    if (next !== node.nodeValue) node.nodeValue = next;
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const element = node as Element;
  const tagName = element.tagName;
  if (["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA"].includes(tagName)) {
    return;
  }

  translateElementAttributes(element, language);
  node.childNodes.forEach((child) => translateNode(child, language));
}

function applyDocumentTranslations(language: SupportedLanguage): void {
  if (!document.body) return;
  document.documentElement.lang = language;
  translateNode(document.body, language);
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
