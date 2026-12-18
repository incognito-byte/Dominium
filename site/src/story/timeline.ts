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

export const TIMELINE = {
  dissolve: [0.018, 0.03],
  fall: [0.0735, 0.1838],
  spread: [0.2059, 0.261],
  plateIn: [0.2426, 0.2721],
  build: [0.2757, 0.3309],
  privacy: [0.3346, 0.4007],
  stream1: [0.4103, 0.5176],
  toWifi: [0.4287, 0.45],
  click: 0.4559,
  arcsOff: [0.4559, 0.4743],
  agentAsk: 0.5331,
  stepTilesIn: [0.5331, 0.5404],
  agentRun: [0.5404, 0.6353],
  agentReturn: [0.6353, 0.6426],
  stepTilesOut: [0.6426, 0.6515],
  pdfIn: [0.6618, 0.6956],
  pdfSlot: [0.6956, 0.714],
  ask2: 0.7154,
  stream2: [0.7206, 0.7662],
  webSearch: [0.7941, 0.8088],
  sourcesIn: [0.8088, 0.8235],
  fetch: [0.8088, 0.8735],
  sourcesFan: [0.8735, 0.8824],
  sourcesSlot: [0.8853, 0.8912],
  webRun: [0.8912, 0.9051],
  explode: [0.9051, 0.9353],
  collapse: [0.9353, 0.9691],
  handoff: [0.9603, 0.9691],
  iconUp: [0.9603, 0.9904],
} as const;

export const breaksLooseAt = (seed: number) => lerp(TIMELINE.dissolve[0], TIMELINE.dissolve[1], seed * 0.6);
