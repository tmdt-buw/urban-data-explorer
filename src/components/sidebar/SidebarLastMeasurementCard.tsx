type SidebarLastMeasurementCardProps = {
  lastUpdated: Date | null;
};

export default function SidebarLastMeasurementCard({
  lastUpdated,
}: SidebarLastMeasurementCardProps) {
  const lastUpdatedTime =
    lastUpdated && lastUpdated.toLocaleString("de-DE", { timeZone: "Europe/Berlin" });

  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Letzte Bodensensormessung</span>
      </div>

      {lastUpdatedTime ? (
        <div className="sidebar-meta-row">
          <span className="sidebar-meta-label">Stand</span>
          <span className="sidebar-meta-value">{lastUpdatedTime}</span>
        </div>
      ) : (
        <div className="sidebar-placeholder-text">Noch keine Messdaten geladen.</div>
      )}
    </div>
  );
}