export type Span = readonly [number, number];

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
export const smooth = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
};
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeInOut = (t: number) => {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
export const progress = (p: number, start: number, end: number) => clamp((p - start) / (end - start), 0, 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const fadeWindow = (p: number, start: number, end: number, fade = 0.012) =>
  Math.min(progress(p, start, start + fade), 1 - progress(p, end - fade, end));

export const LIFT_HEIGHT = 4.2;

export const TIMELINE = {
  lift: [0.025, 0.09],
  dissolve: [0.04, 0.07],
  fall: [0.1, 0.25],
  spread: [0.28, 0.355],
  plateIn: [0.33, 0.37],
  build: [0.375, 0.45],
  stream1: [0.47, 0.645],
  toWifi: [0.5, 0.535],
  click: 0.545,
  arcsOff: [0.545, 0.575],
  pdfIn: [0.665, 0.72],
  pdfSlot: [0.72, 0.75],
  ask2: 0.752,
  stream2: [0.76, 0.835],
  explode: [0.845, 0.895],
  collapse: [0.895, 0.95],
  iconUp: [0.92, 0.985],
} as const;

export const WIPE_HALF_WIDTH = 4.4;

export const wipeEdge = (p: number) => lerp(-WIPE_HALF_WIDTH, WIPE_HALF_WIDTH, progress(p, ...TIMELINE.dissolve));

export const wipeReachesAt = (x: number) =>
  lerp(TIMELINE.dissolve[0], TIMELINE.dissolve[1], (x + WIPE_HALF_WIDTH) / (2 * WIPE_HALF_WIDTH));

export const liftY = (p: number) => LIFT_HEIGHT * easeInOut(progress(p, ...TIMELINE.lift));
