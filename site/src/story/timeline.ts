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
  privacy: [0.455, 0.545],
  stream1: [0.558, 0.704],
  toWifi: [0.583, 0.612],
  click: 0.62,
  arcsOff: [0.62, 0.645],
  pdfIn: [0.72, 0.766],
  pdfSlot: [0.766, 0.791],
  ask2: 0.793,
  stream2: [0.8, 0.862],
  explode: [0.871, 0.912],
  collapse: [0.912, 0.958],
  handoff: [0.946, 0.958],
  iconUp: [0.946, 0.987],
} as const;

export const breaksLooseAt = (seed: number) => lerp(TIMELINE.dissolve[0], TIMELINE.dissolve[1], seed * 0.6);

export const liftY = (p: number) => LIFT_HEIGHT * easeInOut(progress(p, ...TIMELINE.lift));
