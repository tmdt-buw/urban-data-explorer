import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import { hexToHsv, hsvToHex, normalizeHex } from "./colorPickerModel";
import type { HSV } from "./colorPickerModel";
import "./colorPicker.css";

type Props = {
  label: string;
  de: boolean;
  color: string;
  visibility: number;
  visibilityDisabled: boolean;
  customized: boolean;
  onColorChange: (color: string) => void;
  onVisibilityChange: (visibility: number) => void;
  onReset: () => void;
};
const palette = ["#327ab5", "#26734d", "#ad617f", "#d9821c", "#8851c9", "#18a1ac", "#ce4747", "#334155"];

export default function LayerColorPicker(props: Props) {
  const { label, de, color, visibility, visibilityDisabled, customized, onColorChange, onVisibilityChange, onReset } = props;
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState(() => hexToHsv(color));
  const [hex, setHex] = useState(color);
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const trigger = useRef<HTMLButtonElement>(null), popup = useRef<HTMLDivElement>(null);
  const id = useId();
  const title = de ? "Farbe und Sichtbarkeit" : "Color and visibility";
  const resetTitle = de ? "Farbe und Sichtbarkeit zurücksetzen" : "Reset color and visibility";
  const close = () => { setOpen(false); trigger.current?.focus(); };

  useEffect(() => {
    // Preserve the selected hue at white/black, where the hex value has no hue.
    setHsv(old => hsvToHex(old) === color.toLowerCase() ? old : hexToHsv(color));
    setHex(color);
  }, [color]);

  useLayoutEffect(() => {
    if (!open) return;
    const positionPopup = () => {
      const anchor = trigger.current?.getBoundingClientRect(), box = popup.current;
      if (!anchor || !box) return;
      const width = box.offsetWidth, height = box.offsetHeight;
      const below = anchor.bottom + 8;
      setPosition({
        left: Math.max(12, Math.min(anchor.right - width, window.innerWidth - width - 12)),
        top: Math.max(12, Math.min(below + height <= window.innerHeight - 12 ? below : anchor.top - height - 8, window.innerHeight - height - 12)),
      });
    };
    positionPopup();
    window.addEventListener("resize", positionPopup);
    window.addEventListener("scroll", positionPopup, true);
    return () => {
      window.removeEventListener("resize", positionPopup);
      window.removeEventListener("scroll", positionPopup, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    popup.current?.focus();
    const outside = (event: PointerEvent | FocusEvent) => {
      if (event.target instanceof Node && !popup.current?.contains(event.target) && !trigger.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      trigger.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [open]);

  const updateHsv = (value: HSV) => {
    setHsv(value);
    const next = hsvToHex(value);
    setHex(next);
    onColorChange(next);
  };
  const selectPoint = (event: ReactPointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    updateHsv({ ...hsv, s: Math.max(0, Math.min(100, (event.clientX - box.left) / box.width * 100)), v: Math.max(0, Math.min(100, (1 - (event.clientY - box.top) / box.height) * 100)) });
  };

  return <span className="explorer-color-inline">
    <button ref={trigger} type="button" className="explorer-color-trigger"
      aria-label={`${title}: ${label}`} title={`${title}: ${visibility} %`}
      aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => setOpen(value => !value)}>
      <span className="explorer-color-swatch"><i style={{ background: color, opacity: visibility / 100 }} /></span>
    </button>
    <button type="button" className="explorer-color-reset" aria-label={`${resetTitle}: ${label}`}
      title={resetTitle} disabled={!customized} onClick={onReset}><Icon name="retry" /></button>
    {open && createPortal(<div ref={popup} id={id} role="dialog" aria-label={`${title}: ${label}`} tabIndex={-1}
      className="explorer-color-popup" style={position}>
      <header><strong>{title}</strong><button type="button" aria-label={de ? "Schließen" : "Close"} onClick={close}><Icon name="close" /></button></header>
      <div className="explorer-color-square" role="slider" tabIndex={0}
        aria-label={de ? "Sättigung und Helligkeit" : "Saturation and brightness"}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(hsv.s)}
        aria-valuetext={`${Math.round(hsv.s)} % ${de ? "Sättigung" : "saturation"}, ${Math.round(hsv.v)} % ${de ? "Helligkeit" : "brightness"}`}
        style={{ backgroundColor: `hsl(${hsv.h} 100% 50%)` }}
        onPointerDown={event => { event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); selectPoint(event); }}
        onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) selectPoint(event); }}
        onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId); }}
        onKeyDown={event => {
          if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
          event.preventDefault();
          const step = event.shiftKey ? 10 : 1;
          const s = event.key === "Home" ? 0 : event.key === "End" ? 100 : hsv.s + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0);
          const v = hsv.v + (event.key === "ArrowUp" ? step : event.key === "ArrowDown" ? -step : 0);
          updateHsv({ ...hsv, s: Math.max(0, Math.min(100, s)), v: Math.max(0, Math.min(100, v)) });
        }}><i style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%` }} /></div>
      <label className="explorer-color-field">{de ? "Farbton" : "Hue"}
        <input className="explorer-color-hue" type="range" min="0" max="359" value={Math.round(hsv.h) % 360}
          onChange={event => updateHsv({ ...hsv, h: Number(event.target.value) })} />
      </label>
      <div className="explorer-color-palette" aria-label={de ? "Farbauswahl" : "Color palette"}>
        {palette.map(value => <button key={value} type="button" aria-label={`${de ? "Farbe" : "Color"} ${value}`} aria-pressed={color.toLowerCase() === value}
          style={{ background: value }} onClick={() => onColorChange(value)} />)}
      </div>
      <label className="explorer-color-hex">Hex
        <input type="text" value={hex} spellCheck={false} autoComplete="off" maxLength={7}
          aria-label={de ? "Hex-Farbwert" : "Hex color"}
          onChange={event => { setHex(event.target.value); const valid = normalizeHex(event.target.value); if (valid) onColorChange(valid); }}
          onBlur={() => setHex(color)} />
      </label>
      <label className="explorer-color-field explorer-color-visibility">
        <span>{de ? "Sichtbarkeit" : "Visibility"}<output>{visibility} %</output></span>
        <input type="range" min="0" max="100" step="1" value={visibility}
          aria-label={`${de ? "Sichtbarkeit" : "Visibility"}: ${label}`} aria-valuetext={`${visibility} %`}
          disabled={visibilityDisabled}
          title={visibilityDisabled ? (de ? "Nach dem Hinzufügen und Laden einstellbar" : "Adjustable after adding and loading the layer") : undefined}
          style={{ background: `linear-gradient(to right, transparent, ${color}), repeating-conic-gradient(#dbe3ec 0% 25%, #fff 0% 50%) 0 / 12px 12px` }}
          onChange={event => onVisibilityChange(Number(event.target.value))} />
        <span className="explorer-color-endpoints"><small>0 %</small><small>100 %</small></span>
      </label>
    </div>, document.body)}
  </span>;
}
