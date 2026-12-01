import { useState } from "react";
import type { Dataset } from "./model";
import Icon from "./Icon";
export default function AccessBadge({ dataset, de }: { dataset: Dataset; de: boolean }) {
  const [open, setOpen] = useState(false);
  const rights = dataset.local && !dataset.webSource ? "local" : dataset.accessRights ?? "unknown";
  const label = rights === "public" ? "Public" : rights === "restricted" ? "Restricted" : rights === "local" ? de ? "Eigene Datei, nicht veröffentlicht" : "Own file, not published" : de ? "Zugriffsrechte unbekannt" : "Access rights unknown";
  return <button type="button" className={`explorer-access explorer-access--${rights}`} aria-label={label}
    onClick={() => setOpen(v => !v)} onBlur={() => setOpen(false)} onMouseLeave={() => setOpen(false)}>
    <Icon name={rights === "public" ? "public" : rights === "restricted" ? "lock" : rights === "local" ? "file" : "unknown"} />
    <span className={open ? "is-visible" : ""} role="tooltip">{label}</span>
  </button>;
}
