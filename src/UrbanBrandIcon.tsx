import { faMapLocationDot } from "@fortawesome/free-solid-svg-icons";
const [width, height, , , paths] = faMapLocationDot.icon;
export default function UrbanBrandIcon() {
  return <svg viewBox={`0 0 ${width} ${height}`} fill="currentColor" aria-hidden="true" focusable="false" data-icon={faMapLocationDot.iconName}>
    {(Array.isArray(paths) ? paths : [paths]).map((d, index) => <path key={index} d={d} />)}
  </svg>;
}
