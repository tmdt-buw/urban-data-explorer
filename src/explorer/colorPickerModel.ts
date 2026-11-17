export type HSV = { h: number; s: number; v: number };

export function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, "");
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toLowerCase()}` : null;
}

export function hexToHsv(hex: string): HSV {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [r, g, b] = rgb, max = Math.max(...rgb), min = Math.min(...rgb), delta = max - min;
  let h = 0;
  if (delta) {
    h = max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? delta / max * 100 : 0, v: max * 100 };
}

export function hsvToHex({ h, s, v }: HSV): string {
  const hue = ((h % 360) + 360) % 360 / 60;
  const value = Math.max(0, Math.min(100, v)) / 100;
  const chroma = value * Math.max(0, Math.min(100, s)) / 100;
  const x = chroma * (1 - Math.abs(hue % 2 - 1)), m = value - chroma;
  const rgb = hue < 1 ? [chroma, x, 0] : hue < 2 ? [x, chroma, 0]
    : hue < 3 ? [0, chroma, x] : hue < 4 ? [0, x, chroma]
    : hue < 5 ? [x, 0, chroma] : [chroma, 0, x];
  return '#' + rgb.map(c => Math.round((c + m) * 255).toString(16).padStart(2, '0')).join('');
}
