/**
 * Pure simulation & state helpers for Aur Labs' interactive winter snowbank
 * and Snow Penguin builder on the website footer.
 */

export const SNOW_PER_PENGUIN = 100;
export const MAX_SNOW_PENGUINS = 6;
export const DEFAULT_SNOW_BINS = 180;
export const MAX_SNOW_DRIFT_HEIGHT = 48;

export type SnowPenguinStyle =
  | "scarf-classic"
  | "beanie-cozy"
  | "earmuffs-gold"
  | "baby-chick"
  | "winter-royal"
  | "auri-twin";

export type SnowPenguin = {
  id: string;
  /** Horizontal position across the footer snowbank in percent (8..92). */
  xPercent: number;
  style: SnowPenguinStyle;
  scale: number;
  facing: 1 | -1;
  quip: string;
  builtAt: number;
};

export const PENGUIN_PRESETS: readonly {
  style: SnowPenguinStyle;
  scale: number;
  quip: string;
}[] = [
  { style: "scarf-classic", scale: 1.0, quip: "Noot noot! Cozy winter at Aur Labs!" },
  { style: "beanie-cozy", scale: 0.96, quip: "Auri helped me pick this beanie!" },
  { style: "earmuffs-gold", scale: 1.02, quip: "Fresh snow makes the best penguins!" },
  { style: "baby-chick", scale: 0.84, quip: "Tiny snow penguin reporting in!" },
  { style: "winter-royal", scale: 1.05, quip: "Keep scooping to grow the colony!" },
  { style: "auri-twin", scale: 0.98, quip: "Warm scarf, cool code, zero price tags!" },
];

/**
 * Generates an organic initial snowbank height-field (in pixels, 0..maxHeight)
 * so the footer already greets visitors with soft freshly fallen drifts.
 */
export function createInitialSnowbank(
  bins = DEFAULT_SNOW_BINS,
  maxHeight = MAX_SNOW_DRIFT_HEIGHT
): Float32Array {
  const safeBins = Math.max(16, Math.floor(bins));
  const field = new Float32Array(safeBins);
  for (let i = 0; i < safeBins; i++) {
    const t = i / (safeBins - 1);
    const waveA = Math.sin(t * Math.PI * 2.6 + 0.5) * 0.16;
    const waveB = Math.cos(t * Math.PI * 5.2 - 0.8) * 0.08;
    const edgeTaper = Math.sin(t * Math.PI);
    const base = 0.48 + waveA + waveB + edgeTaper * 0.14;
    field[i] = Math.max(8, Math.min(maxHeight * 0.82, base * maxHeight));
  }
  return field;
}

/**
 * Deposits falling snow gently onto the height-field around `normX` (0..1).
 */
export function depositSnowAt(
  field: Float32Array,
  normX: number,
  amount: number,
  maxHeight = MAX_SNOW_DRIFT_HEIGHT
): void {
  if (!field.length || amount <= 0) return;
  const clamped = Math.max(0, Math.min(1, normX));
  const center = Math.round(clamped * (field.length - 1));
  const spread = 3;
  for (let dx = -spread; dx <= spread; dx++) {
    const idx = center + dx;
    if (idx < 0 || idx >= field.length) continue;
    const falloff = Math.exp(-(dx * dx) / (spread * 1.4));
    field[idx] = Math.min(maxHeight, field[idx] + amount * falloff);
  }
}

/**
 * Relaxes steep snow slopes so drifts stay pillowy and rounded (angle-of-repose pass).
 */
export function relaxSnowField(
  field: Float32Array,
  maxHeight = MAX_SNOW_DRIFT_HEIGHT
): void {
  const len = field.length;
  if (len < 3) return;
  const maxStep = 2.6;
  for (let i = 0; i < len - 1; i++) {
    const diff = field[i] - field[i + 1];
    if (Math.abs(diff) > maxStep) {
      const transfer = (diff - Math.sign(diff) * maxStep) * 0.34;
      field[i] = Math.max(0, Math.min(maxHeight, field[i] - transfer));
      field[i + 1] = Math.max(0, Math.min(maxHeight, field[i + 1] + transfer));
    }
  }
}

/**
 * Carves snow away around `normX` (0..1) as the user moves their cursor or finger
 * across the footer snowbank, gently pushing a whisper of displaced powder to the edges.
 * Returns the raw height removed and normalized snow units collected toward a Snow Penguin.
 */
export function scoopSnowAt(
  field: Float32Array,
  normX: number,
  normRadius = 0.042,
  strength = 0.68,
  maxHeight = MAX_SNOW_DRIFT_HEIGHT
): { removedVolume: number; collectedUnits: number } {
  const len = field.length;
  if (!len) return { removedVolume: 0, collectedUnits: 0 };

  const clampedX = Math.max(0, Math.min(1, normX));
  const centerIdx = clampedX * (len - 1);
  const radiusBins = Math.max(2, normRadius * len);
  const minIdx = Math.max(0, Math.floor(centerIdx - radiusBins * 1.35));
  const maxIdx = Math.min(len - 1, Math.ceil(centerIdx + radiusBins * 1.35));

  let removedVolume = 0;
  for (let i = minIdx; i <= maxIdx; i++) {
    const dist = Math.abs(i - centerIdx);
    if (dist <= radiusBins) {
      const factor = Math.cos((dist / radiusBins) * (Math.PI / 2));
      const carve = field[i] * Math.min(0.92, strength * factor);
      if (carve > 0.05) {
        field[i] = Math.max(0, field[i] - carve);
        removedVolume += carve;
      }
    } else if (removedVolume > 0 && dist <= radiusBins * 1.35) {
      // Subtle rim pile-up at the edges of the cursor scoop
      field[i] = Math.min(maxHeight, field[i] + 0.14);
    }
  }

  // Tuned so 2–3 sweeping cursor passes along the footer collect 100 snow units cleanly
  const collectedUnits = removedVolume * 0.24;
  return { removedVolume, collectedUnits };
}

/**
 * Picks a visually balanced horizontal spot (in percent 10..88) for a new Snow Penguin
 * without overlapping existing penguins or colliding with the bottom-right Auri dock.
 */
export function pickPenguinSpot(
  existing: readonly SnowPenguin[],
  preferredPercent?: number
): number {
  const minX = 10;
  const maxX = 86;
  const minSpacing = 12;

  const isClear = (x: number) =>
    existing.every((p) => Math.abs(p.xPercent - x) >= minSpacing);

  if (typeof preferredPercent === "number" && Number.isFinite(preferredPercent)) {
    const clamped = Math.max(minX, Math.min(maxX, preferredPercent));
    if (isClear(clamped)) return Math.round(clamped * 10) / 10;
  }

  // Preferred balanced landing slots across the footer crest
  const candidates = [24, 72, 48, 14, 60, 36, 82];
  for (const spot of candidates) {
    if (isClear(spot)) return spot;
  }

  // Fallback: maximize distance from all existing penguins
  let bestX = 50;
  let bestMinDist = -1;
  for (let x = minX; x <= maxX; x += 2) {
    const nearest = existing.reduce(
      (min, p) => Math.min(min, Math.abs(p.xPercent - x)),
      Infinity
    );
    if (nearest > bestMinDist) {
      bestMinDist = nearest;
      bestX = x;
    }
  }
  return bestX;
}

/**
 * Creates the next Snow Penguin if the user has collected enough snow and has room.
 */
export function buildSnowPenguin(
  existing: readonly SnowPenguin[],
  collectedSnow: number,
  preferredPercent?: number
): { penguin: SnowPenguin | null; remainingSnow: number } {
  if (existing.length >= MAX_SNOW_PENGUINS || collectedSnow < SNOW_PER_PENGUIN) {
    return { penguin: null, remainingSnow: collectedSnow };
  }
  const preset = PENGUIN_PRESETS[existing.length % PENGUIN_PRESETS.length];
  const xPercent = pickPenguinSpot(existing, preferredPercent);
  const penguin: SnowPenguin = {
    id: `penguin-${Date.now()}-${existing.length}`,
    xPercent,
    style: preset.style,
    scale: preset.scale,
    facing: existing.length % 2 === 0 ? 1 : -1,
    quip: preset.quip,
    builtAt: Date.now(),
  };
  return {
    penguin,
    remainingSnow: Math.max(0, collectedSnow - SNOW_PER_PENGUIN),
  };
}

/** Measures average snow depth as a 0..1 ratio (useful for auto-replenishment). */
export function averageSnowDepthRatio(
  field: Float32Array,
  maxHeight = MAX_SNOW_DRIFT_HEIGHT
): number {
  if (!field.length || maxHeight <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < field.length; i++) sum += field[i];
  return sum / (field.length * maxHeight);
}
