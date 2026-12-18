import * as THREE from "three";
import { PLATE_DEPTH, PLATE_HEIGHT, PLATE_WIDTH } from "../scene/app-window";
import { FIRST_ANSWER } from "./sample-chat";
import { TIMELINE as T, clamp, fadeWindow, progress } from "./timeline";

const DOT_SIZE = 10;
const EDGE = 8;
const MODEL_LABEL = new THREE.Vector3(-1.5, 2.05, -1);
const PLATE_BACK_CORNER = new THREE.Vector3(PLATE_WIDTH / 2 - 0.15, PLATE_HEIGHT, -PLATE_DEPTH / 2 + 0.15);
const WIFI_CARD_CORNER = new THREE.Vector3(-1.2, 0.08, -0.53);
const STREAM_LABEL = new THREE.Vector3(2.8, PLATE_HEIGHT + 0.3, 1.5);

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
    .filter((section) => section.style.visibility === "visible" && Number(section.style.opacity) > 0)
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
  return { element, label: element.querySelector("b")! };
}

export function createCallouts(camera: THREE.Camera, wifiCard: THREE.Object3D, canvas: HTMLCanvasElement) {
  const download = callout("k-dl");
  const disk = callout("k-disk");
  const wifi = callout("k-wifi");
  const stream = callout("k-stream");
  const files = callout("k-files");
  const projected = new THREE.Vector3();
  const wifiPoint = new THREE.Vector3();

  let storyText: Box[] = [];

  function place(target: { element: HTMLElement }, opacity: number, world: THREE.Vector3, labelOnLeft = false) {
    target.element.style.opacity = String(opacity);
    if (opacity <= 0) return;
    projected.copy(world).project(camera);
    const dotLeft = (projected.x * 0.5 + 0.5) * canvas.clientWidth - DOT_SIZE / 2;
    const height = target.element.offsetHeight;
    const y = (-projected.y * 0.5 + 0.5) * canvas.clientHeight - height / 2;
    const width = target.element.offsetWidth;
    const rightmost = canvas.clientWidth - EDGE - width;
    const sides = labelOnLeft ? [true, false] : [false, true];
    const xFor = (onLeft: boolean) => (onLeft ? dotLeft + DOT_SIZE - width : dotLeft);
    const onScreen = (x: number) => x >= EDGE && x <= rightmost;
    const clearOfText = (x: number) => !storyText.some((box) => overlaps({ left: x, top: y, right: x + width, bottom: y + height }, box));

    const side = sides.find((onLeft) => onScreen(xFor(onLeft)) && clearOfText(xFor(onLeft)));
    const x = side === undefined ? clamp(dotLeft, EDGE, rightmost) : xFor(side);
    target.element.classList.toggle("flip", side === true);
    if (side === undefined && !clearOfText(x)) target.element.style.opacity = "0";
    target.element.style.transform = `translate(${x}px, ${y}px)`;
  }

  function update(p: number) {
    storyText = visibleStoryText();
    download.label.textContent = `Everyday model · ${Math.round(progress(p, 0.1, 0.245) * 100)}%`;
    place(download, fadeWindow(p, 0.12, 0.255), MODEL_LABEL);
    place(disk, fadeWindow(p, 0.255, 0.3), MODEL_LABEL);
    wifiCard.updateMatrixWorld();
    wifiPoint.copy(WIFI_CARD_CORNER).applyMatrix4(wifiCard.matrixWorld);
    place(wifi, fadeWindow(p, T.click + 0.008, 0.699), wifiPoint, true);
    stream.label.textContent = `Writing · ${wordsStreamed(p)} words`;
    place(stream, fadeWindow(p, T.click + 0.02, 0.704), STREAM_LABEL);
    place(files, fadeWindow(p, 0.804, 0.862), PLATE_BACK_CORNER, true);
  }

  return { update };
}
