type SidebarLastWeatherStationCardProps = {
  lastUpdated: Date | null;
};

export default function SidebarLastWeatherStationCard({
  lastUpdated,
}: SidebarLastWeatherStationCardProps) {
  const lastUpdatedTime =
    lastUpdated && lastUpdated.toLocaleString("en-GB", { timeZone: "Europe/Berlin" });

  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Latest weather station update</span>
      </div>

      {lastUpdatedTime ? (
        <div className="sidebar-meta-row">
          <span className="sidebar-meta-label">Updated</span>
          <span className="sidebar-meta-value">{lastUpdatedTime}</span>
        </div>
      ) : (
        <div className="sidebar-placeholder-text">No weather station data loaded yet.</div>
      )}
    </div>
  );
}
