/**
 * Pure mathematical choreography for "The Scroll Is One Lift".
 * Decoupled from Three.js / DOM so every curve, camera keyframe, weight load,
 * heat pulse, and bar elevation/flex calculation can be unit-tested cleanly.
 */

export type StopId = "door" | "steel" | "rack" | "fire" | "lift";

export interface Vec3Tuple {
  x: number;
  y: number;
  z: number;
}

export interface CameraKeyframe {
  t: number;
  pos: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
}

export interface CameraPose {
  pos: Vec3Tuple;
  target: Vec3Tuple;
  fov: number;
}

export interface LiftPhysics {
  /** Center height of the bar shaft above the rubber platform (m). Grounded = 0.265 */
  elevationY: number;
  /** Depth Z position of barbell (0 on deadlift platform -> -0.985 seated flush on J-cups) */
  positionZ: number;
  /** Downward bend at the sleeve ends due to heavy load whip (m, positive = bend down) */
  flexMeters: number;
  /** Floor contact shadow opacity (0..1) */
  contactShadowOpacity: number;
  /** Floor contact shadow radius scale (1.0 when grounded, wider/softer as it rises) */
  contactShadowScale: number;
}

export interface BeatVisibility {
  door: number;
  steel: number;
  program0: number;
  program1: number;
  program2: number;
  howAndTimings: number;
  fire: number;
  lift: number;
}

export const BAR_CONSTANTS = {
  /** Standard Olympic barbell total length (m) */
  length: 2.2,
  /** Shaft diameter (28 mm) */
  shaftRadius: 0.014,
  /** Sleeve diameter (50 mm) */
  sleeveRadius: 0.025,
  /** Distance between inner sleeve shoulders (m) */
  collarSpan: 1.31,
  /** Competition plate outer radius (45 cm diameter) */
  plateRadius: 0.225,
  /** Empty barbell weight (kg) */
  emptyBarKg: 20,
  /** Loaded final weight (kg): 20 kg bar + 4x20 kg per side = 180 kg */
  maxKg: 180,
  /** Rest height of barbell center above platform surface (y = 0.04) */
  platformTopY: 0.04,
  restCenterY: 0.04 + 0.225, // 0.265 m
  /** Lockout elevation height seated physically inside J-cup cradles (m) */
  lockoutCenterY: 1.24,
  /** Platform floor deadlift Z position */
  platformZ: 0.0,
  /** Heavy-duty J-cup cradle center Z inside the power rack (rack z=-1.65, front upright z=-1.06) */
  rackSeatZ: -0.98,
} as const;

export const STOP_ANCHORS: ReadonlyArray<{
  id: StopId;
  num: string;
  label: string;
  t: number;
  kg: number;
}> = [
  { id: "door", num: "01", label: "THE DOOR", t: 0.04, kg: 20 },
  { id: "steel", num: "02", label: "THE STEEL", t: 0.26, kg: 60 },
  { id: "rack", num: "03", label: "THE RACK", t: 0.49, kg: 100 },
  { id: "fire", num: "04", label: "THE FIRE", t: 0.72, kg: 140 },
  { id: "lift", num: "05", label: "THE LIFT", t: 0.96, kg: 180 },
];

export function clamp01(v: number): number {
  if (Number.isNaN(v)) return 0;
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x >= edge1 ? 1 : 0;
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** Smooth bell visibility window: enters [a, b], holds [b, c], exits [c, d]. */
export function windowAlpha(t: number, a: number, b: number, c: number, d: number): number {
  if (t <= a || t >= d) return 0;
  if (t < b) return smoothstep(a, b, t);
  if (t <= c) return 1;
  return 1 - smoothstep(c, d, t);
}

/** Maps scroll progress [0..1] to barbell weight loaded [20..180 kg] in 5 kg increments. */
export function getLoadedKg(progress: number): number {
  const p = clamp01(progress);
  if (p <= 0.03) return BAR_CONSTANTS.emptyBarKg;
  const raw = BAR_CONSTANTS.emptyBarKg + p * (BAR_CONSTANTS.maxKg - BAR_CONSTANTS.emptyBarKg);
  const snapped = Math.round(raw / 5) * 5;
  return Math.max(BAR_CONSTANTS.emptyBarKg, Math.min(BAR_CONSTANTS.maxKg, snapped));
}

/** Continuous float value (20..180) for the smooth thin progress bar line. */
export function getLoadedKgExact(progress: number): number {
  const p = clamp01(progress);
  return BAR_CONSTANTS.emptyBarKg + p * (BAR_CONSTANTS.maxKg - BAR_CONSTANTS.emptyBarKg);
}

/**
 * Custom forge shader heat intensity [0..1].
 * Cool dark steel until Stop 4, ignites sharply from inside at t ~ 0.65..0.72,
 * peaks molten orange at t = 0.72, then cools back to tempered iron as Stop 5 begins.
 */
export function getHeatIntensity(progress: number): number {
  const p = clamp01(progress);
  // Subtle warm hint starts building right after the rack
  const rampUp = smoothstep(0.58, 0.71, p);
  const rampDown = 1 - smoothstep(0.74, 0.88, p);
  // Tiny residual ember during early lift before fully cooling
  return clamp01(rampUp * rampDown);
}

/**
 * Computes physical bar height and elastic sleeve bend during Stop 5 (The Lift).
 * Plays identically forwards and backwards.
 */
export function getBarLiftPhysics(progress: number): LiftPhysics {
  const p = clamp01(progress);
  // Pre-tension whip: bar stays on floor while sleeves bend down as slack is pulled out (0.80 -> 0.85)
  const slackPull = smoothstep(0.80, 0.85, p);
  // Primary pull from platform up AND smoothly back onto reinforced steel J-cups (0.84 -> 0.965)
  const liftEase = smoothstep(0.84, 0.965, p);
  const rackGlide = smoothstep(0.86, 0.965, p);
  // Slight acceleration dip at breakaway, settling calmly into rigid J-cup rack bend
  const whipCurve = Math.sin(liftEase * Math.PI) * 0.014;
  // Loaded 180 kg elastic bend resting across the two inner J-cups
  const staticLoadedBend = liftEase * 0.022;
  const flexMeters = slackPull * 0.012 * (1 - liftEase * 0.35) + staticLoadedBend + whipCurve;

  const heavyLift = liftEase * liftEase * (3 - 2 * liftEase);
  const elevationY =
    BAR_CONSTANTS.restCenterY +
    heavyLift * (BAR_CONSTANTS.lockoutCenterY - BAR_CONSTANTS.restCenterY);

  const rackEase = rackGlide * rackGlide * (3 - 2 * rackGlide);
  const positionZ =
    BAR_CONSTANTS.platformZ +
    rackEase * (BAR_CONSTANTS.rackSeatZ - BAR_CONSTANTS.platformZ);

  const normalizedHeight = clamp01(
    (elevationY - BAR_CONSTANTS.restCenterY) /
      (BAR_CONSTANTS.lockoutCenterY - BAR_CONSTANTS.restCenterY),
  );
  const contactShadowOpacity = 0.62 * (1 - normalizedHeight * 0.68);
  const contactShadowScale = 1.0 + normalizedHeight * 0.82;

  return { elevationY, positionZ, flexMeters, contactShadowOpacity, contactShadowScale };
}

/**
 * Returns opacity/visibility [0..1] for each editorial text beat.
 * Windows are tuned so copy enters cleanly after the camera settles and never overlaps.
 */
export function getBeatVisibilities(progress: number): BeatVisibility {
  const p = clamp01(progress);
  return {
    // Stop 1: visible immediately on arrival at t = 0
    door: 1 - smoothstep(0.11, 0.165, p),
    // Stop 2: close-up on knurling & embossed 20 KG plate
    steel: windowAlpha(p, 0.175, 0.22, 0.315, 0.355),
    // Stop 3: Rack — programs appear one at a time, then How it starts + Timings
    program0: windowAlpha(p, 0.365, 0.39, 0.435, 0.455),
    program1: windowAlpha(p, 0.455, 0.478, 0.518, 0.538),
    program2: windowAlpha(p, 0.538, 0.558, 0.59, 0.608),
    howAndTimings: windowAlpha(p, 0.608, 0.622, 0.656, 0.672),
    // Stop 4: Forge heat shader hero beat
    fire: windowAlpha(p, 0.676, 0.704, 0.768, 0.798),
    // Stop 5: Bar lifts to lockout, stays visible to the end
    lift: smoothstep(0.84, 0.91, p),
  };
}

export function getActiveStop(progress: number): StopId {
  const p = clamp01(progress);
  if (p < 0.17) return "door";
  if (p < 0.36) return "steel";
  if (p < 0.672) return "rack";
  if (p < 0.805) return "fire";
  return "lift";
}

/**
 * Number of 20 kg plates visible per side as the user scrolls from Stop 1 -> Stop 5.
 * Ensures the 3D bar matches the visual story of "one lift loading up",
 * while keeping at least 1 outer hero plate on at all times for Stop 2 embossing.
 * Plates lock smoothly onto the sleeves between Stop 1 and Stop 4.
 */
export function getPlateSlideFactors(progress: number): [number, number, number, number] {
  const p = clamp01(progress);
  // Plate 0 (innermost 20kg): always seated so the silhouette always feels real & embossed
  // Plate 1 (second 20kg): always seated by Stop 1
  // Plate 2 (third 20kg): slides on smoothly around Stop 3
  // Plate 3 (outermost hero embossed ORUGALLU'S GYM 20 KG): always seated on the sleeve end
  return [
    smoothstep(0.0, 0.08, p),
    smoothstep(0.18, 0.30, p),
    smoothstep(0.42, 0.56, p),
    1.0, // Hero embossed 20 KG plate always on the outside face
  ];
}

/**
 * Desktop camera keyframes (16:9 widescreen).
 * Text sits consistently on the LEFT third, so the focal 3D subject is framed
 * right-of-center for Stops 1–4, then rises powerfully center-right in Stop 5.
 */
export const DESKTOP_KEYFRAMES: ReadonlyArray<CameraKeyframe> = [
  // Stop 1 — The Door: barbell & rack cleanly framed right-of-center leaving left dark space for headline
  { t: 0.0, pos: { x: -1.18, y: 1.46, z: 5.95 }, target: { x: -0.78, y: 0.52, z: -0.25 }, fov: 40 },
  { t: 0.13, pos: { x: -0.92, y: 1.28, z: 4.95 }, target: { x: -0.68, y: 0.44, z: -0.18 }, fov: 39 },

  // Stop 2 — The Steel: tight macro on bar knurling & embossed right-side 20 KG plate face
  { t: 0.21, pos: { x: 1.56, y: 0.44, z: 0.88 }, target: { x: 0.66, y: 0.27, z: 0.0 }, fov: 35 },
  { t: 0.33, pos: { x: 1.52, y: 0.38, z: 0.62 }, target: { x: 0.74, y: 0.26, z: 0.0 }, fov: 33 },

  // Stop 3 — The Rack: dramatic angled 3/4 sweep past bolted Westside uprights, holes & J-cups
  { t: 0.42, pos: { x: -2.05, y: 1.58, z: 2.18 }, target: { x: -0.58, y: 1.12, z: -1.42 }, fov: 42 },
  { t: 0.54, pos: { x: 1.65, y: 1.68, z: 1.75 }, target: { x: -0.68, y: 1.14, z: -1.48 }, fov: 42 },
  { t: 0.63, pos: { x: 1.05, y: 1.32, z: 2.75 }, target: { x: -0.78, y: 0.78, z: -0.85 }, fov: 40 },

  // Stop 4 — The Fire: heroic 3/4 view — entire barbell sits cleanly right of "Steel is made in fire."
  { t: 0.71, pos: { x: -1.85, y: 0.84, z: 3.45 }, target: { x: -0.92, y: 0.34, z: -0.05 }, fov: 39 },
  { t: 0.79, pos: { x: -1.62, y: 0.8, z: 3.55 }, target: { x: -0.84, y: 0.4, z: -0.05 }, fov: 39 },

  // Stop 5 — The Lift: wide low cinematic angle showing 180 KG barbell seated squarely on steel J-cups
  { t: 0.89, pos: { x: -1.15, y: 0.94, z: 3.45 }, target: { x: -0.68, y: 0.82, z: -0.92 }, fov: 41 },
  { t: 1.0, pos: { x: -1.08, y: 1.18, z: 3.65 }, target: { x: -0.72, y: 1.06, z: -0.98 }, fov: 42 },
];

/**
 * Dedicated portrait phone camera keyframes (390x844, ~0.46 aspect ratio).
 * Wider FOV and shifted vertical framing so the barbell sits comfortably in the
 * upper/middle third while editorial text sits cleanly in the lower dark scrim.
 */
export const MOBILE_KEYFRAMES: ReadonlyArray<CameraKeyframe> = [
  // Stop 1 — The Door
  { t: 0.0, pos: { x: 0.0, y: 1.56, z: 6.5 }, target: { x: 0.0, y: 0.14, z: -0.3 }, fov: 56 },
  { t: 0.13, pos: { x: 0.0, y: 1.36, z: 5.4 }, target: { x: 0.0, y: 0.14, z: -0.2 }, fov: 55 },

  // Stop 2 — The Steel (hero embossed plate cleanly above bottom text band)
  { t: 0.21, pos: { x: 1.65, y: 0.62, z: 1.38 }, target: { x: 0.88, y: 0.12, z: 0.0 }, fov: 48 },
  { t: 0.33, pos: { x: 1.72, y: 0.56, z: 1.08 }, target: { x: 0.88, y: 0.12, z: 0.0 }, fov: 46 },

  // Stop 3 — The Rack
  { t: 0.42, pos: { x: -1.45, y: 1.65, z: 3.6 }, target: { x: 0.05, y: 0.85, z: -1.45 }, fov: 58 },
  { t: 0.54, pos: { x: 1.45, y: 1.75, z: 3.35 }, target: { x: -0.05, y: 0.82, z: -1.55 }, fov: 58 },
  { t: 0.63, pos: { x: 0.85, y: 1.38, z: 3.75 }, target: { x: 0.0, y: 0.44, z: -0.9 }, fov: 55 },

  // Stop 4 — The Fire (entire glowing 2.2m barbell framed cleanly on 390px portrait)
  { t: 0.71, pos: { x: -0.35, y: 0.96, z: 5.15 }, target: { x: 0.0, y: 0.04, z: -0.05 }, fov: 56 },
  { t: 0.79, pos: { x: -0.28, y: 0.92, z: 5.25 }, target: { x: 0.0, y: 0.1, z: -0.05 }, fov: 56 },

  // Stop 5 — The Lift (180 KG barbell seated firmly in J-cups)
  { t: 0.89, pos: { x: -0.32, y: 0.98, z: 3.95 }, target: { x: 0.0, y: 0.62, z: -0.92 }, fov: 56 },
  { t: 1.0, pos: { x: -0.2, y: 1.24, z: 4.15 }, target: { x: 0.0, y: 0.82, z: -0.98 }, fov: 57 },
];

/** Catmull-Rom interpolation helper for silky, non-linear continuous camera motion */
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function evaluateCameraPose(
  progress: number,
  isMobile: boolean,
  out: CameraPose = { pos: { x: 0, y: 0, z: 0 }, target: { x: 0, y: 0, z: 0 }, fov: 40 },
): CameraPose {
  const frames = isMobile ? MOBILE_KEYFRAMES : DESKTOP_KEYFRAMES;
  const p = clamp01(progress);

  if (p <= frames[0].t) {
    out.pos.x = frames[0].pos.x;
    out.pos.y = frames[0].pos.y;
    out.pos.z = frames[0].pos.z;
    out.target.x = frames[0].target.x;
    out.target.y = frames[0].target.y;
    out.target.z = frames[0].target.z;
    out.fov = frames[0].fov;
    return out;
  }

  const last = frames.length - 1;
  if (p >= frames[last].t) {
    out.pos.x = frames[last].pos.x;
    out.pos.y = frames[last].pos.y;
    out.pos.z = frames[last].pos.z;
    out.target.x = frames[last].target.x;
    out.target.y = frames[last].target.y;
    out.target.z = frames[last].target.z;
    out.fov = frames[last].fov;
    return out;
  }

  let idx = 0;
  for (let i = 0; i < last; i++) {
    if (p >= frames[i].t && p <= frames[i + 1].t) {
      idx = i;
      break;
    }
  }

  const f1 = frames[idx];
  const f2 = frames[idx + 1];
  const f0 = frames[Math.max(0, idx - 1)];
  const f3 = frames[Math.min(last, idx + 2)];
  const localT = clamp01((p - f1.t) / (f2.t - f1.t));
  // Smooth inner segment slightly while retaining spline tangents
  const u = localT;

  out.pos.x = catmullRom(f0.pos.x, f1.pos.x, f2.pos.x, f3.pos.x, u);
  out.pos.y = catmullRom(f0.pos.y, f1.pos.y, f2.pos.y, f3.pos.y, u);
  out.pos.z = catmullRom(f0.pos.z, f1.pos.z, f2.pos.z, f3.pos.z, u);

  out.target.x = catmullRom(f0.target.x, f1.target.x, f2.target.x, f3.target.x, u);
  out.target.y = catmullRom(f0.target.y, f1.target.y, f2.target.y, f3.target.y, u);
  out.target.z = catmullRom(f0.target.z, f1.target.z, f2.target.z, f3.target.z, u);

  out.fov = catmullRom(f0.fov, f1.fov, f2.fov, f3.fov, u);
  return out;
}
