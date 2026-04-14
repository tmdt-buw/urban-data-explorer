type SidebarLocalStationsCardProps = {
  showLocalWeatherStations: boolean;
  onToggleLocalWeatherStations: () => void;

  onGenerateLocalWeather: () => void;
  onLoadCatalogWeatherStation: () => void;

  localLoading: boolean;
  localError: string | null;
  localLastGenerated: Date | null;
  localCount: number;
};

export default function SidebarLocalStationsCard({
  showLocalWeatherStations,
  onToggleLocalWeatherStations,
  onGenerateLocalWeather,
  onLoadCatalogWeatherStation,
  localLoading,
  localError,
  localLastGenerated,
  localCount,
}: SidebarLocalStationsCardProps) {
  const localGeneratedTime =
    localLastGenerated &&
    localLastGenerated.toLocaleString("de-DE", { timeZone: "Europe/Berlin" });

  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Anzeige</span>
      </div>

      <label style={{ display: "flex", gap: 10, alignItems: "center", cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={showLocalWeatherStations}
          onChange={onToggleLocalWeatherStations}
        />
        <span>Lokale Wetterstationen anzeigen</span>
      </label>

      <div className="sidebar-actions">
        <button
          type="button"
          className="sidebar-btn sidebar-btn-primary"
          onClick={onGenerateLocalWeather}
          disabled={localLoading}
        >
          {localLoading ? "Berechne lokale Wetterwerte…" : "Start: Lokale Wetterwerte berechnen"}
        </button>

        <button
          type="button"
          className="sidebar-btn"
          onClick={onLoadCatalogWeatherStation}
          disabled={localLoading}
          style={{ marginTop: 10 }}
        >
          {localLoading ? "Lade Catalog-Wetterstation…" : "Catalog-Wetterstation laden"}
        </button>

        <div className="sidebar-meta-row">
          <span className="sidebar-meta-label">Lokale Stationen</span>
          <span className="sidebar-meta-value">
            {localCount > 0 ? `${localCount} geladen` : "noch keine"}
          </span>
        </div>

        {localGeneratedTime && (
          <div className="sidebar-meta-row">
            <span className="sidebar-meta-label">Zuletzt geladen</span>
            <span className="sidebar-meta-value">{localGeneratedTime}</span>
          </div>
        )}

        {localError && (
          <div className="sidebar-alert">
            <b>Fehler:</b> {localError}
          </div>
        )}

        <div className="sidebar-btn-subtext">
          Du kannst lokale Simulationswerte berechnen oder zusätzlich Catalog-Wetterstationen laden.
        </div>
      </div>
    </div>
  );
}