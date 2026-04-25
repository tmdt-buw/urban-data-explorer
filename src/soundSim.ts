// src/soundSim.ts
/**
 * Simuliert Lautstärke (dB(A)) pro Bezirk / Station.
 * Ziel: plausible Werte + stabiler Bezirk-Offset + Tageszeit-Effekt.
 */

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function hash32(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function noise(rand: () => number, range: number) {
  return (rand() * 2 - 1) * range;
}

/** sehr grob: nachts leiser, rush hour lauter */
function timeOfDayOffset(date: Date) {
  const h = date.getHours() + date.getMinutes() / 60;

  // Nacht: 0-5 -> -6dB, Früh: 6-8 -> +2dB, Rush: 16-18 -> +3dB, Abend: 22-23 -> -3dB
  if (h < 5) return -6;
  if (h < 6) return -4;
  if (h < 9) return 2;
  if (h < 16) return 0;
  if (h < 19) return 3;
  if (h < 22) return 0;
  return -3;
}

/**
 * districtName optional: stabiler Offset pro Bezirk
 * stationId: falls districtName nicht da ist
 */
export function simulateSoundLevelDb(params: {
  stationId: string;
  districtName?: string;
  now?: Date;
}): number {
  const now = params.now ?? new Date();
  const key = params.districtName ?? params.stationId;

  const seed = hash32(`${key}|${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}`);
  const rand = mulberry32(seed);

  // Basis: ruhige Stadtteile 45-55, normale 50-60, lautere 55-68
  // Wir wählen baseline aus Bezirk-hash:
  const baseSelector = (hash32(key) % 1000) / 1000; // 0..1
  let base = 52;
  if (baseSelector < 0.25) base = 48;       // eher ruhig
  else if (baseSelector < 0.75) base = 54;  // normal
  else base = 60;                           // eher laut

  const tod = timeOfDayOffset(now);
  const jitter = noise(rand, 2.5); // kleine Schwankung

  const value = clamp(base + tod + jitter, 35, 85);
  return Number(value.toFixed(1));
}
