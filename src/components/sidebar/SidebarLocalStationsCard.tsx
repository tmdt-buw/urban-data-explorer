type SidebarLocalStationsCardProps = {
  onGenerateLocalWeather: () => void;
  onRemoveSimulatedWeather: () => void;

  localLoading: boolean;
  hasSimulatedWeatherStations: boolean;
  localError: string | null;
};

export default function SidebarLocalStationsCard({
  onGenerateLocalWeather,
  onRemoveSimulatedWeather,
  localLoading,
  hasSimulatedWeatherStations,
  localError,
}: SidebarLocalStationsCardProps) {
  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Weather stations</span>
      </div>

      <div className="sidebar-actions">
        <button
          type="button"
          className="sidebar-btn sidebar-btn-primary"
          onClick={onGenerateLocalWeather}
          disabled={localLoading}
        >
          {localLoading ? "Creating simulated weather stations..." : "Create simulated weather stations"}
        </button>

        <button
          type="button"
          className="sidebar-btn"
          onClick={onRemoveSimulatedWeather}
          disabled={localLoading || !hasSimulatedWeatherStations}
        >
          Remove simulated weather stations
        </button>

        {localError && (
          <div className="sidebar-alert">
            <b>Error:</b> {localError}
          </div>
        )}

      </div>
    </div>
  );
}
