import * as THREE from "three";
import type { Rect } from "../scene/free-area";
import { sceneOnScreen } from "../scene/view-shift";
import { storyLayout } from "../story/layout";
import { chapterProblems, type ChapterOnPage, type PageBox } from "./layout-check";
import { addedMoves, moves } from "./motion";

export interface StoryStage {
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  poseScene(p: number, time: number): void;
  frameView(p: number): void;
  measuredSize(): string;
}

export interface SweepProbe {
  measuredSize(): string;
  showAsPhone(phone: boolean): void;
  layoutProblems(): string[];
  addedMoves(): string[];
}

declare global {
  interface Window {
    storySweep?: SweepProbe;
  }
}

const SCROLL_SAMPLES = 600;
const SMALLEST_MOVE = 0.04;
const SETTLED_SHARE = 0.32;
const BEFORE_CHAPTER_END = 0.02;
const TRACKED_POINTS = [
  { name: "a point on the ground", at: new THREE.Vector3(0, 0.5, 0) },
  { name: "a point high above it", at: new THREE.Vector3(0, 5, 0) },
];
const AXES = [
  { index: 0, size: "width", forward: "right", back: "left" },
  { index: 1, size: "height", forward: "down", back: "up" },
] as const;

function showAsPhone(phone: boolean) {
  if (phone) document.documentElement.dataset.device = "phone";
  else delete document.documentElement.dataset.device;
  document.querySelectorAll<HTMLElement>("[data-download-cta]").forEach((cta) => (cta.hidden = phone));
}

function pageBox(canvas: HTMLCanvasElement): PageBox {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  return {
    layout: storyLayout(width, height),
    width,
    height,
    headerBottom: document.querySelector("header")?.getBoundingClientRect().bottom ?? 0,
    footerTop: document.querySelector(".foot")?.getBoundingClientRect().top ?? height,
  };
}

function textBox(section: HTMLElement): Rect {
  const lines = [...section.children].map((child) => child.getBoundingClientRect()).filter((box) => box.width > 0 && box.height > 0);
  const whole = section.getBoundingClientRect();
  return { left: Math.min(...lines.map((line) => line.left)), top: whole.top, right: Math.max(...lines.map((line) => line.right)), bottom: whole.bottom };
}

function layoutProblems(stage: StoryStage): string[] {
  const page = pageBox(stage.canvas);
  const sceneAt = (p: number) => {
    stage.poseScene(p, 0);
    stage.frameView(p);
    return sceneOnScreen(stage.scene, stage.camera, page.width, page.height);
  };
  return [...document.querySelectorAll<HTMLElement>(".t[data-range]")].flatMap((section) => {
    const [start, rawEnd] = (section.dataset.range ?? "0,1").split(",").map(Number);
    const end = Math.min(rawEnd, 1);
    const heading = section.querySelector<HTMLElement>("h1, h2");
    const words = [...(heading?.querySelectorAll<HTMLElement>(".w") ?? [])];
    const chapter: ChapterOnPage = {
      text: textBox(section),
      widestWordRight: Math.max(0, ...words.map((word) => word.getBoundingClientRect().right)),
      scenes: [sceneAt(start === 0 ? 0 : start + (end - start) * SETTLED_SHARE), sceneAt((start + end) / 2), sceneAt(end - BEFORE_CHAPTER_END)],
    };
    return chapterProblems(chapter, page).map((problem) => `"${heading?.textContent?.trim()}": ${problem}`);
  });
}

function movesTheFramingAdds(stage: StoryStage): string[] {
  const { canvas, camera } = stage;
  const size = [canvas.clientWidth, canvas.clientHeight];
  const projected = new THREE.Vector3();
  const onScreen = (point: THREE.Vector3) => {
    projected.copy(point).project(camera);
    return [(projected.x * 0.5 + 0.5) * size[0], (-projected.y * 0.5 + 0.5) * size[1]];
  };
  const cameraOnly = TRACKED_POINTS.map(() => [] as number[][]);
  const framed = TRACKED_POINTS.map(() => [] as number[][]);
  for (let i = 0; i <= SCROLL_SAMPLES; i++) {
    const p = i / SCROLL_SAMPLES;
    stage.poseScene(p, 0);
    camera.clearViewOffset();
    TRACKED_POINTS.forEach(({ at }, point) => cameraOnly[point].push(onScreen(at)));
    stage.frameView(p);
    TRACKED_POINTS.forEach(({ at }, point) => framed[point].push(onScreen(at)));
  }
  return TRACKED_POINTS.flatMap(({ name }, point) =>
    AXES.flatMap((axis) => {
      const track = (samples: number[][]) => moves(samples.map((sample) => sample[axis.index]), SMALLEST_MOVE * size[axis.index]);
      return addedMoves(track(cameraOnly[point]), track(framed[point])).map((move) => {
        const share = Math.round((100 * Math.abs(move.change)) / size[axis.index]);
        return `${name} moves ${move.change > 0 ? axis.forward : axis.back} by ${share}% of the ${axis.size}, from ${move.from.toFixed(3)} to ${move.to.toFixed(3)} of the scroll`;
      });
    }),
  );
}

export function installSweepProbe(stage: StoryStage) {
  window.storySweep = {
    measuredSize: stage.measuredSize,
    showAsPhone,
    layoutProblems: () => layoutProblems(stage),
    addedMoves: () => movesTheFramingAdds(stage),
  };
}
