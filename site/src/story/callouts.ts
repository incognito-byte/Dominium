import * as THREE from "three";
import { PLATE_DEPTH, PLATE_HEIGHT, PLATE_WIDTH } from "../scene/app-window";
import { AGENT_STEP_COUNT, agentStepAt } from "../scene/agent-worker";
import { ATTACHMENT_SLOT } from "../scene/documents";
import { SOURCE_COUNT, sourcesFound } from "../scene/web-fetch";
import type { StoryLayout } from "./layout";
import { FIRST_ANSWER } from "./sample-chat";
import { TIMELINE as T, clamp, fadeWindow, progress } from "./timeline";

const DOT_SIZE = 10;
const EDGE = 8;
const MODEL_LABEL = new THREE.Vector3(-1.5, 2.05, -1);
const WIFI_CARD_CORNER = new THREE.Vector3(-1.2, 0.08, -0.53);
const PLATE_BACK_CORNER = new THREE.Vector3(PLATE_WIDTH / 2 - 0.15, PLATE_HEIGHT, -PLATE_DEPTH / 2 + 0.15);
const STREAM_LABEL = new THREE.Vector3(2.8, PLATE_HEIGHT + 0.3, 1.5);
const ABOVE_WORKER = new THREE.Vector3(0, 0.9, 0);

const TEXT_GAP = 12;

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right + TEXT_GAP && a.right > b.left - TEXT_GAP && a.top < b.bottom + TEXT_GAP && a.bottom > b.top - TEXT_GAP;

function visibleStoryText(): Box[] {
  return [...document.querySelectorAll<HTMLElement>(".t")]
    .filter((section) => Number(section.style.opacity) > 0)
    .flatMap((section) => [...section.children].map((child) => child.getBoundingClientRect()))
    .filter((box) => box.width > 0 && box.height > 0);
}

const wordsStreamed = (p: number) => {
  const shown = FIRST_ANSWER.slice(0, Math.round(progress(p, ...T.stream1) * FIRST_ANSWER.length));
  return shown.split(/\s+/).filter(Boolean).length;
};

function callout(id: string) {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing callout #${id}`);
  return { element, label: element.querySelector("b")!, side: undefined as boolean | undefined, widest: 0 };
}

type Callout = ReturnType<typeof callout>;

export function createCallouts(camera: THREE.Camera, wifiCard: THREE.Object3D, agentWorker: THREE.Object3D, webFetcher: THREE.Object3D, canvas: HTMLCanvasElement, currentLayout: () => StoryLayout) {
  const download = callout("k-dl");
  const disk = callout("k-disk");
  const wifi = callout("k-wifi");
  const stream = callout("k-stream");
  const agent = callout("k-agent");
  const files = callout("k-files");
  const web = callout("k-web");
  const projected = new THREE.Vector3();
  const wifiPoint = new THREE.Vector3();
  const workerPoint = new THREE.Vector3();
  const fetcherPoint = new THREE.Vector3();

  let storyText: Box[] = [];

  function place(target: Callout, opacity: number, world: THREE.Vector3, labelOnLeft = false) {
    target.element.style.opacity = String(opacity);
    if (opacity <= 0) {
      target.side = undefined;
      target.widest = 0;
      return;
    }
    projected.copy(world).project(camera);
    const dotLeft = (projected.x * 0.5 + 0.5) * canvas.clientWidth - DOT_SIZE / 2;
    const height = target.element.offsetHeight;
    const y = (-projected.y * 0.5 + 0.5) * canvas.clientHeight - height / 2;
    const width = target.element.offsetWidth;
    target.widest = Math.max(target.widest, width);
    const reserved = target.widest;
    const rightmost = canvas.clientWidth - EDGE - width;
    const preferred = target.side ?? labelOnLeft;
    const sides = [preferred, !preferred];
    const xFor = (onLeft: boolean) => (onLeft ? dotLeft + DOT_SIZE - width : dotLeft);
    const reservedLeft = (onLeft: boolean) => (onLeft ? dotLeft + DOT_SIZE - reserved : dotLeft);
    const fits = (onLeft: boolean) => {
      const left = reservedLeft(onLeft);
      const box = { left, top: y, right: left + reserved, bottom: y + height };
      return left >= EDGE && box.right <= canvas.clientWidth - EDGE && !storyText.some((text) => overlaps(box, text));
    };
    const clearOfText = (x: number) => !storyText.some((box) => overlaps({ left: x, top: y, right: x + width, bottom: y + height }, box));

    const side = sides.find(fits);
    const x = side === undefined ? clamp(dotLeft, EDGE, rightmost) : xFor(side);
    target.side = side;
    target.element.classList.toggle("flip", side === true);
    if (side === undefined && !clearOfText(x)) target.element.style.opacity = "0";
    target.element.style.transform = `translate(${x}px, ${y}px)`;
  }

  function update(p: number) {
    storyText = visibleStoryText();
    download.label.textContent = `Everyday model · ${Math.round(progress(p, 0.0735, 0.1801) * 100)}%`;
    place(download, fadeWindow(p, 0.0882, 0.1875), MODEL_LABEL);
    place(disk, fadeWindow(p, 0.1875, 0.2206), MODEL_LABEL);
    wifiCard.updateMatrixWorld();
    wifiPoint.copy(WIFI_CARD_CORNER).applyMatrix4(wifiCard.matrixWorld);
    place(wifi, fadeWindow(p, T.click + 0.008, 0.514), wifiPoint, true);
    stream.label.textContent = `Writing · ${wordsStreamed(p)} words`;
    place(stream, fadeWindow(p, T.click + 0.02, 0.5176), STREAM_LABEL);
    agent.label.textContent = `Agent · step ${Math.min(agentStepAt(p), AGENT_STEP_COUNT)} of ${AGENT_STEP_COUNT}`;
    workerPoint.copy(agentWorker.position).add(ABOVE_WORKER);
    place(agent, fadeWindow(p, T.agentRun[0] + 0.003, T.agentRun[1]), workerPoint);
    if (currentLayout() === "stacked") place(files, fadeWindow(p, 0.7235, 0.7662), ATTACHMENT_SLOT);
    else place(files, fadeWindow(p, 0.7235, 0.7662), PLATE_BACK_CORNER, true);
    const found = sourcesFound(p);
    web.label.textContent = found === 0 ? "Searching the web" : `Found ${found} of ${SOURCE_COUNT} sources`;
    fetcherPoint.copy(webFetcher.position).add(ABOVE_WORKER);
    place(web, fadeWindow(p, T.fetch[0] + 0.004, T.fetch[1] + 0.003), fetcherPoint);
  }

  return { update };
}
