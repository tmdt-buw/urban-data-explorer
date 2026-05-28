type SidebarLastBicycleSensorCardProps = {
  lastUpdated: Date | null;
};

export default function SidebarLastBicycleSensorCard({
  lastUpdated,
}: SidebarLastBicycleSensorCardProps) {
  const lastUpdatedTime =
    lastUpdated && lastUpdated.toLocaleString("en-GB", { timeZone: "Europe/Berlin" });

  return (
    <div className="sidebar-card">
      <div className="sidebar-card-header">
        <span className="sidebar-card-title">Latest bicycle sensor update</span>
      </div>

      {lastUpdatedTime ? (
        <div className="sidebar-meta-row">
          <span className="sidebar-meta-label">Updated</span>
          <span className="sidebar-meta-value">{lastUpdatedTime}</span>
        </div>
      ) : (
        <div className="sidebar-placeholder-text">No bicycle sensor data loaded yet.</div>
      )}
    </div>
  );
}
