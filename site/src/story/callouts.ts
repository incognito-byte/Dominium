import * as THREE from "three";
import { PLATE_HEIGHT } from "../scene/app-window";
import { TIMELINE as T, fadeWindow, progress } from "./timeline";

const DOT_SIZE = 10;
const EDGE = 8;
const MODEL_LABEL = new THREE.Vector3(1.8, 2.3, 0);
const CHAT_LABEL = new THREE.Vector3(3.3, PLATE_HEIGHT + 0.3, 0.6);
const WIFI_CARD_LEFT_OF_TITLE = new THREE.Vector3(-1.4, 0.1, -0.15);
const STREAM_LABEL = new THREE.Vector3(1.5, PLATE_HEIGHT + 0.3, 1.5);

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

  function place(target: { element: HTMLElement }, opacity: number, world: THREE.Vector3, labelOnLeft = false) {
    target.element.style.opacity = String(opacity);
    if (opacity <= 0) return;
    projected.copy(world).project(camera);
    const dotLeft = (projected.x * 0.5 + 0.5) * canvas.clientWidth - DOT_SIZE / 2;
    const y = (-projected.y * 0.5 + 0.5) * canvas.clientHeight - target.element.offsetHeight / 2;
    const width = target.element.offsetWidth;
    const flip = labelOnLeft || dotLeft + width > canvas.clientWidth - EDGE;
    target.element.classList.toggle("flip", flip);
    const x = flip ? dotLeft + DOT_SIZE - width : dotLeft;
    target.element.style.transform = `translate(${x}px, ${y}px)`;
  }

  function update(p: number) {
    download.label.textContent = `Everyday model · ${Math.round(progress(p, 0.1, 0.245) * 100)}%`;
    place(download, fadeWindow(p, 0.12, 0.255), MODEL_LABEL);
    place(disk, fadeWindow(p, 0.255, 0.3), MODEL_LABEL);
    wifiCard.updateMatrixWorld();
    wifiPoint.copy(WIFI_CARD_LEFT_OF_TITLE).applyMatrix4(wifiCard.matrixWorld);
    place(wifi, fadeWindow(p, T.click + 0.008, 0.64), wifiPoint, true);
    place(stream, fadeWindow(p, T.click + 0.02, 0.645), STREAM_LABEL);
    place(files, fadeWindow(p, 0.765, 0.835), CHAT_LABEL);
  }

  return { update };
}
