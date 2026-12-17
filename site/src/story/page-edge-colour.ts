type Rgb = [number, number, number];

const STOPS: [number, Rgb][] = [
  [0, [0xf3, 0xf0, 0xeb]],
  [0.5, [0xe7, 0xe4, 0xde]],
  [1, [0xd6, 0xd1, 0xc8]],
];

function hex([r, g, b]: Rgb) {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

export function pageColourAt(depth: number): string {
  const t = Math.min(1, Math.max(0, depth));
  const upper = STOPS.findIndex(([at]) => at >= t);
  if (upper <= 0) return hex(STOPS[0][1]);
  const [fromAt, from] = STOPS[upper - 1];
  const [toAt, to] = STOPS[upper];
  const k = (t - fromAt) / (toAt - fromAt);
  return hex(from.map((v, i) => v + (to[i] - v) * k) as Rgb);
}

export function createPageEdgeColour(themeColour: HTMLMetaElement | null) {
  let current = "";
  return {
    update() {
      const page = document.documentElement;
      const colour = pageColourAt((scrollY + page.clientHeight) / page.scrollHeight);
      if (colour === current) return;
      current = colour;
      page.style.backgroundColor = colour;
      themeColour?.setAttribute("content", colour);
    },
  };
}
