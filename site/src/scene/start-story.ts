import { createFrameBudget } from "./frame-budget";
import { createStoryScene, type StoryScene } from "./story-scene";
import { createCallouts } from "../story/callouts";
import { trackStoryLayout, type StoryLayout } from "../story/layout";
import { createStoryText } from "../story/story-text";
import { clamp } from "../story/timeline";

const SCROLL_SMOOTHING = 0.075;

function scrollRange() {
  const page = document.documentElement;
  return page.scrollHeight - page.clientHeight;
}

function scrollProgress() {
  const max = scrollRange();
  return max > 0 ? clamp(scrollY / max, 0, 1) : 0;
}

function wireJumpLinks(reducedMotion: boolean) {
  document.querySelectorAll<HTMLElement>("[data-go]").forEach((link) =>
    link.addEventListener("click", (event) => {
      event.preventDefault();
      const max = scrollRange();
      scrollTo({ top: max * Number(link.dataset.go), behavior: reducedMotion ? "auto" : "smooth" });
    }),
  );
}

async function loadCanvasFonts() {
  await Promise.all([400, 500, 600, 700].map((weight) => document.fonts.load(`${weight} 16px "Inter Tight"`)));
}

function tryCreateScene(canvas: HTMLCanvasElement, reducedMotion: boolean, currentLayout: () => StoryLayout): StoryScene | undefined {
  try {
    return createStoryScene(canvas, reducedMotion, currentLayout);
  } catch {
    document.body.classList.add("no-webgl");
    return undefined;
  }
}

export async function startStory() {
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canvas = document.getElementById("gl") as HTMLCanvasElement;
  const currentLayout = trackStoryLayout(canvas);
  const text = createStoryText(document.getElementById("steps")!, document.querySelector(".foot"));
  wireJumpLinks(reducedMotion);

  await loadCanvasFonts();
  const scene = tryCreateScene(canvas, reducedMotion, currentLayout);
  const callouts = scene ? createCallouts(scene.camera, scene.wifiCard, scene.agentWorker, scene.webFetcher, scene.canvas, currentLayout) : undefined;
  if (scene) addEventListener("resize", scene.resize);

  const pointer = { x: 0, y: 0 };
  addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      pointer.x = event.clientX / innerWidth - 0.5;
      pointer.y = event.clientY / innerHeight - 0.5;
    },
    { passive: true },
  );

  const startedAt = performance.now();
  let smoothed = -1;
  const budget = createFrameBudget();
  let canLowerResolution = true;
  const frame = (now: number) => {
    if (scene && canLowerResolution && budget.isStruggling(now)) canLowerResolution = scene.lowerResolution();
    const target = scrollProgress();
    smoothed = smoothed < 0 || reducedMotion ? target : smoothed + (target - smoothed) * SCROLL_SMOOTHING;
    if (Math.abs(target - smoothed) < 1e-5) smoothed = target;
    const time = reducedMotion ? 0 : (now - startedAt) / 1000;
    scene?.render(smoothed, time, pointer);
    text.update(smoothed);
    callouts?.update(smoothed);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

