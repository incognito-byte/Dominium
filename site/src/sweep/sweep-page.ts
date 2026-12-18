import { clamp } from "../story/timeline";
import type { SweepProbe } from "./probe";

type Size = readonly [width: number, height: number];

const PHONE_BELOW_WIDTH = 500;
const POLL_MS = 50;
const PROBE_TIMEOUT_MS = 15000;
const MEASURE_TIMEOUT_MS = 5000;
const SETTLE_MS = 350;
const SCROLL_TIMEOUT_MS = 30000;
const MOST_TILES = 12;
const TILE_WIDTH = 300;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const named = ([width, height]: Size) => `${width}x${height}`;
const isPhone = ([width, height]: Size) => width < PHONE_BELOW_WIDTH && height > width;
const field = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

async function until(condition: () => boolean, timeoutMs: number) {
  for (let waited = 0; waited < timeoutMs && !condition(); waited += POLL_MS) await sleep(POLL_MS);
  return condition();
}

function parseSizes(text: string): Size[] {
  return [...text.matchAll(/(\d+)\s*x\s*(\d+)/g)].map((match) => [Number(match[1]), Number(match[2])] as const);
}

function parsePositions(text: string): number[] {
  return text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number)
    .filter((position) => position >= 0 && position <= 1);
}

function storyFrame(size: Size) {
  const frame = document.createElement("iframe");
  frame.src = "./";
  resize(frame, size);
  return frame;
}

function resize(frame: HTMLIFrameElement, [width, height]: Size) {
  frame.style.width = `${width}px`;
  frame.style.height = `${height}px`;
}

async function probeIn(frame: HTMLIFrameElement): Promise<SweepProbe> {
  const loaded = await until(() => frame.contentWindow?.storySweep !== undefined, PROBE_TIMEOUT_MS);
  if (!loaded) throw new Error("The story did not start. Open this page from the dev server (pnpm sweep).");
  return frame.contentWindow!.storySweep!;
}

async function measuredAt(frame: HTMLIFrameElement, probe: SweepProbe, size: Size) {
  resize(frame, size);
  probe.showAsPhone(isPhone(size));
  const measured = await until(() => probe.measuredSize() === named(size), MEASURE_TIMEOUT_MS);
  await sleep(SETTLE_MS);
  return measured;
}

async function checkEach(sizes: Size[], check: (probe: SweepProbe) => string[], report: (text: string) => void) {
  const frame = storyFrame(sizes[0]);
  frame.className = "probe";
  document.body.append(frame);
  const probe = await probeIn(frame);
  const lines: string[] = [];
  let withFindings = 0;
  for (const [done, size] of sizes.entries()) {
    report(`Checking ${named(size)} (${done + 1} of ${sizes.length})…`);
    const findings = (await measuredAt(frame, probe, size)) ? check(probe) : ["the story did not re-measure at this size"];
    if (findings.length > 0) withFindings++;
    lines.push(findings.length > 0 ? `${named(size)}\n${findings.map((finding) => `    ${finding}`).join("\n")}` : `${named(size)}  ok`);
  }
  frame.remove();
  report(`${sizes.length} sizes checked, ${withFindings} with findings.\n\n${lines.join("\n")}`);
}

function settledAt(frame: HTMLIFrameElement, position: number) {
  const story = frame.contentDocument!;
  const bars = [...story.querySelectorAll<HTMLElement>("#steps b")];
  return [...story.querySelectorAll<HTMLElement>(".t[data-range]")].every((chapter, i) => {
    const [start, end] = (chapter.dataset.range ?? "0,1").split(",").map(Number);
    const expected = clamp((position - start) / (Math.min(end, 1) - start), 0, 1) * 100;
    return Math.abs(parseFloat(bars[i]?.style.width || "0") - expected) < 0.4;
  });
}

function scrollTo(frame: HTMLIFrameElement, position: number) {
  const page = frame.contentDocument!.documentElement;
  frame.contentWindow!.scrollTo(0, (page.scrollHeight - page.clientHeight) * position);
}

async function showTiles(size: Size, positions: number[], sheet: HTMLElement) {
  const scale = TILE_WIDTH / size[0];
  const tiles = positions.slice(0, MOST_TILES).map((position) => {
    const frame = storyFrame(size);
    frame.style.transform = `scale(${scale})`;
    const viewport = document.createElement("div");
    viewport.className = "tile";
    viewport.style.width = `${TILE_WIDTH}px`;
    viewport.style.height = `${Math.round(size[1] * scale)}px`;
    viewport.append(frame);
    const figure = document.createElement("figure");
    const caption = document.createElement("figcaption");
    caption.textContent = `${named(size)} at ${position}`;
    figure.append(caption, viewport);
    return { frame, position, figure };
  });
  sheet.replaceChildren(...tiles.map((tile) => tile.figure));
  await Promise.all(
    tiles.map(async ({ frame, position }) => {
      (await probeIn(frame)).showAsPhone(isPhone(size));
      await sleep(SETTLE_MS);
      scrollTo(frame, position);
      await until(() => settledAt(frame, position), SCROLL_TIMEOUT_MS);
    }),
  );
}

function run(button: HTMLButtonElement, work: () => Promise<void>, report: (text: string) => void) {
  button.addEventListener("click", async () => {
    const buttons = [...document.querySelectorAll("button")];
    buttons.forEach((each) => (each.disabled = true));
    report("Starting…");
    try {
      await work();
    } catch (error) {
      report(error instanceof Error ? error.message : String(error));
    } finally {
      buttons.forEach((each) => (each.disabled = false));
    }
  });
}

const report = (text: string) => (field("report").textContent = text);
const sizes = () => parseSizes(field<HTMLTextAreaElement>("sizes").value);

run(field("check-layout"), () => checkEach(sizes(), (probe) => probe.layoutProblems(), report), report);
run(field("check-motion"), () => checkEach(sizes(), (probe) => probe.addedMoves(), report), report);
run(
  field("show-tiles"),
  async () => {
    const [size] = parseSizes(field<HTMLInputElement>("tile-size").value);
    if (!size) throw new Error("Give the window size as width x height, for example 1440x900.");
    await showTiles(size, parsePositions(field<HTMLInputElement>("tile-positions").value), field("sheet"));
  },
  report,
);
