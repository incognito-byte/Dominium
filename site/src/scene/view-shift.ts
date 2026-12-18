import * as THREE from "three";
import type { StoryLayout } from "../story/layout";
import { clamp, easeInOut, lerp, progress } from "../story/timeline";
import { freeArea, type Page, type Rect } from "./free-area";

const SAMPLES_PER_CHAPTER = 5;
const FILL = 0.9;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.3;
const BLEED_WIDTH = 2.4;
const BLEED_GAP = 28;
const BLEED_FILL = 1.5;
const LEAD_BLEED_FILL = 1.1;
const BLEEDS_BELOW_WIDTH = 700;
const TUCK_CLEARANCE = 24;

interface View {
  x: number;
  y: number;
  zoom: number;
}

interface Stop {
  p: number;
  view: View;
}

interface ViewShiftOptions {
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  header: HTMLElement | null;
  footer: HTMLElement | null;
  poseScene(p: number, time: number): void;
}

interface Point {
  x: number;
  y: number;
}

const emptyRect = (): Rect => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
const corner = new THREE.Vector3();
const meshBox = new THREE.Box3();
const BOX_CORNERS = [0, 1, 2, 3, 4, 5, 6, 7];
const BOX_EDGES = BOX_CORNERS.flatMap((from) => [1, 2, 4].filter((axis) => !(from & axis)).map((axis) => [from, from | axis] as const));

function projectedCorners(box: THREE.Box3, camera: THREE.Camera, width: number, height: number): Point[] {
  return BOX_CORNERS.map((i) => {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
    corner.project(camera);
    return { x: (corner.x * 0.5 + 0.5) * width, y: (-corner.y * 0.5 + 0.5) * height };
  });
}

function eachVisibleBox(scene: THREE.Scene, visit: (box: THREE.Box3) => void) {
  scene.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.backdrop) return;
    if (object instanceof THREE.InstancedMesh) {
      object.computeBoundingBox();
      meshBox.copy(object.boundingBox!);
    } else {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      meshBox.copy(object.geometry.boundingBox!);
    }
    visit(meshBox.applyMatrix4(object.matrixWorld));
  });
}

function addVisibleScene(rect: Rect, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) {
  eachVisibleBox(scene, (box) => {
    for (const { x, y } of projectedCorners(box, camera, width, height)) {
      rect.left = Math.min(rect.left, x);
      rect.right = Math.max(rect.right, x);
      rect.top = Math.min(rect.top, y);
      rect.bottom = Math.max(rect.bottom, y);
    }
  });
}

function lowestOnEdge(from: Point, to: Point, left: number, right: number) {
  const run = to.x - from.x;
  if (run === 0) return from.x >= left && from.x <= right ? Math.max(from.y, to.y) : -Infinity;
  const atLeft = (left - from.x) / run;
  const atRight = (right - from.x) / run;
  const enters = Math.max(0, Math.min(atLeft, atRight));
  const leaves = Math.min(1, Math.max(atLeft, atRight));
  if (enters > leaves) return -Infinity;
  return Math.max(lerp(from.y, to.y, enters), lerp(from.y, to.y, leaves));
}

function lowestVisibleScene(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number, left: number, right: number) {
  let lowest = -Infinity;
  eachVisibleBox(scene, (box) => {
    const corners = projectedCorners(box, camera, width, height);
    for (const [from, to] of BOX_EDGES) lowest = Math.max(lowest, lowestOnEdge(corners[from], corners[to], left, right));
  });
  return lowest;
}

export function sceneOnScreen(scene: THREE.Scene, camera: THREE.Camera, width: number, height: number): Rect {
  const rect = emptyRect();
  scene.updateMatrixWorld();
  addVisibleScene(rect, scene, camera, width, height);
  return rect;
}

function chapterRange(section: HTMLElement) {
  const [start, end] = (section.dataset.range ?? "0,1").split(",").map(Number);
  return [start, Math.min(end, 1)] as const;
}

// The part of a chapter the framing is fitted to. Defaults to the whole chapter; a chapter can narrow it
// (data-fit) so a deliberate close-up at its start may overflow the screen instead of shrinking the rest.
function fitRange(section: HTMLElement) {
  if (!section.dataset.fit) return chapterRange(section);
  const [start, end] = section.dataset.fit.split(",").map(Number);
  return [start, end] as const;
}

function fit(subject: Rect, free: Rect): View {
  const freeWidth = free.right - free.left;
  const freeHeight = free.bottom - free.top;
  const zoom = clamp(
    Math.min((freeHeight * FILL) / (subject.bottom - subject.top), (freeWidth * FILL) / (subject.right - subject.left)),
    MIN_ZOOM,
    MAX_ZOOM,
  );
  const subjectX = (subject.left + subject.right) / 2;
  const subjectY = (subject.top + subject.bottom) / 2;
  return { x: subjectX - (free.left + freeWidth / 2) / zoom, y: subjectY - (free.top + freeHeight / 2) / zoom, zoom };
}

type LowestBetween = (left: number, right: number) => number;

function fitBleeding(subject: Rect, free: Rect, ledges: Rect[], lowestBetween: LowestBetween, heightFill = BLEED_FILL, bleedWidth = BLEED_WIDTH): View {
  const freeWidth = free.right - free.left;
  const freeHeight = free.bottom - free.top;
  const subjectWidth = subject.right - subject.left;
  const zoom = Math.min((bleedWidth * freeWidth) / subjectWidth, (freeHeight * heightFill) / (subject.bottom - subject.top));
  const spareWidth = Math.max(0, freeWidth - subjectWidth * zoom);
  const x = subject.left - (free.left + spareWidth / 2) / zoom;
  const restingOn = (ledge: Rect) => lowestBetween(x + ledge.left / zoom, x + ledge.right / zoom) - (ledge.top - BLEED_GAP) / zoom;
  const y = Math.max(...ledges.map(restingOn));
  return { x, y: Number.isFinite(y) ? y : subject.bottom - (free.bottom - BLEED_GAP) / zoom, zoom };
}

function fitFilling(subject: Rect, free: Rect, fill: number): View {
  const freeWidth = free.right - free.left;
  const freeHeight = free.bottom - free.top;
  const zoom = Math.min((freeWidth * fill) / (subject.right - subject.left), (freeHeight * FILL) / (subject.bottom - subject.top));
  const subjectX = (subject.left + subject.right) / 2;
  const subjectY = (subject.top + subject.bottom) / 2;
  return { x: subjectX - (free.left + freeWidth / 2) / zoom, y: subjectY - (free.top + freeHeight / 2) / zoom, zoom };
}

interface Measurement {
  layout: StoryLayout;
  page: Page;
  origin: DOMRect;
}

interface Framing {
  range: readonly [number, number];
  fill?: string;
  bleeds?: boolean;
  heightFill?: number;
  bleedWidth?: number;
}

function boxOf(element: Element, origin: DOMRect): Rect {
  const box = element.getBoundingClientRect();
  return { left: box.left - origin.left, top: box.top - origin.top, right: box.right - origin.left, bottom: box.bottom - origin.top };
}

const textRect = (section: HTMLElement, origin: DOMRect) => boxOf(section, origin);
const hasSize = (box: Rect) => box.right > box.left && box.bottom > box.top;

function laidOutBox(element: HTMLElement, section: HTMLElement, text: Rect): Rect {
  let left = text.left;
  let top = text.top;
  for (let node: HTMLElement | null = element; node && node !== section; node = node.offsetParent as HTMLElement | null) {
    left += node.offsetLeft;
    top += node.offsetTop;
  }
  return { left, top, right: left + element.offsetWidth, bottom: top + element.offsetHeight };
}

function textLedges(section: HTMLElement, origin: DOMRect, page: Page): Rect[] {
  const text = textRect(section, origin);
  const acrossThePage = (top: number): Rect => ({ left: 0, top, right: page.width, bottom: page.height });
  const boxes = (elements: Iterable<HTMLElement>) => [...elements].map((element) => laidOutBox(element, section, text)).filter(hasSize);
  const words = boxes(section.querySelectorAll<HTMLElement>("h1 .w, h2 .w"));
  if (words.length === 0) return [acrossThePage(text.top)];
  const onFirstLine = (word: Rect) => word.top - words[0].top < (words[0].bottom - words[0].top) / 2;
  const firstLine = words.filter(onFirstLine);
  const below = [...words.filter((word) => !onFirstLine(word)), ...boxes(section.querySelectorAll<HTMLElement>(":scope > :not(h1, h2)"))];
  const firstLineLedge = { ...acrossThePage(Math.min(...firstLine.map((word) => word.top))), right: Math.max(...firstLine.map((word) => word.right)) + TUCK_CLEARANCE };
  return below.length > 0 ? [firstLineLedge, acrossThePage(Math.min(...below.map((box) => box.top)))] : [firstLineLedge];
}

function keptRightOf(left: number, subject: Rect, view: View): View {
  const intrusion = Math.max(0, left - (subject.left - view.x) * view.zoom);
  return { ...view, x: view.x - intrusion / view.zoom };
}

const onScreen = (point: Point, view: View): Point => ({ x: (point.x - view.x) * view.zoom, y: (point.y - view.y) * view.zoom });

export function blendViews(from: View, to: View, t: number, pivot: Point): View {
  const zoom = lerp(from.zoom, to.zoom, t);
  const start = onScreen(pivot, from);
  const end = onScreen(pivot, to);
  return { x: pivot.x - lerp(start.x, end.x, t) / zoom, y: pivot.y - lerp(start.y, end.y, t) / zoom, zoom };
}

function viewAt(stops: Stop[], p: number, pivot: Point): View | undefined {
  if (stops.length === 0) return undefined;
  if (p <= stops[0].p) return stops[0].view;
  const next = stops.findIndex((stop) => stop.p >= p);
  if (next === -1) return stops[stops.length - 1].view;
  const from = stops[next - 1];
  const to = stops[next];
  return blendViews(from.view, to.view, easeInOut(progress(p, from.p, to.p)), pivot);
}

export function createViewShift({ canvas, scene, camera, header, footer, poseScene }: ViewShiftOptions) {
  const chapters = [...document.querySelectorAll<HTMLElement>(".t[data-range]")];
  let stops: Stop[] = [];

  function eachSample([start, end]: readonly [number, number], visit: () => void) {
    for (let i = 0; i < SAMPLES_PER_CHAPTER; i++) {
      poseScene(lerp(start, end, i / (SAMPLES_PER_CHAPTER - 1)), 0);
      scene.updateMatrixWorld();
      visit();
    }
  }

  function sceneOver(range: readonly [number, number], page: Page): Rect {
    const subject = emptyRect();
    eachSample(range, () => addVisibleScene(subject, scene, camera, page.width, page.height));
    return subject;
  }

  function lowestSceneOver(range: readonly [number, number], page: Page): LowestBetween {
    return (left, right) => {
      let lowest = -Infinity;
      eachSample(range, () => (lowest = Math.max(lowest, lowestVisibleScene(scene, camera, page.width, page.height, left, right))));
      return lowest;
    };
  }

  function viewFor(section: HTMLElement, { range, fill, bleeds = false, heightFill, bleedWidth }: Framing, { layout, page, origin }: Measurement): View {
    const subject = sceneOver(range, page);
    const free = freeArea(layout, textRect(section, origin), page);
    if (layout === "side") return fit(subject, free);
    if (bleeds && page.width < BLEEDS_BELOW_WIDTH) {
      return fitBleeding(subject, free, textLedges(section, origin, page), lowestSceneOver(range, page), heightFill, bleedWidth);
    }
    return fitFilling(subject, free, Number(fill ?? FILL));
  }

  function sideStops(section: HTMLElement, measurement: Measurement): Stop[] {
    if (section.dataset.followCamera !== undefined) return [];
    const [chapterStart, chapterEnd] = chapterRange(section);
    const settled = viewFor(section, { range: fitRange(section) }, measurement);
    const stops: Stop[] = [{ p: (chapterStart + chapterEnd) / 2, view: settled }];
    if (!section.dataset.fit) return stops;
    const closeUp = sceneOver([chapterStart, chapterStart], measurement.page);
    const free = freeArea("side", textRect(section, measurement.origin), measurement.page);
    return [{ p: chapterStart, view: keptRightOf(free.left, closeUp, settled) }, ...stops];
  }

  function chapterStops(section: HTMLElement, measurement: Measurement): Stop[] {
    if (measurement.layout === "side") return sideStops(section, measurement);
    const [chapterStart, chapterEnd] = chapterRange(section);
    const midpoint = (chapterStart + chapterEnd) / 2;
    const { phoneFit, stop, hold, bleed, bleedWidth, fill, leadFit, leadStop, leadHold, leadFill, leadBleed } = section.dataset;
    const main = viewFor(
      section,
      {
        range: phoneFit ? (phoneFit.split(",").map(Number) as [number, number]) : fitRange(section),
        fill,
        bleeds: bleed !== undefined,
        bleedWidth: bleedWidth ? Number(bleedWidth) : undefined,
      },
      measurement,
    );
    const stops: Stop[] = [{ p: stop ? Number(stop) : midpoint, view: main }];
    if (hold) stops.push({ p: Number(hold), view: main });
    if (leadFit && leadStop) {
      const [a, b] = leadFit.split(",").map(Number);
      const lead = viewFor(section, { range: [a, b], fill: leadFill, bleeds: leadBleed !== undefined, heightFill: LEAD_BLEED_FILL }, measurement);
      stops.push({ p: Number(leadStop), view: lead });
      if (leadHold) stops.push({ p: Number(leadHold), view: lead });
    }
    return stops;
  }

  function measure(layout: StoryLayout) {
    camera.clearViewOffset();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    // Measure relative to the canvas, not the viewport, so a shifting visual viewport can't skew the fit.
    const origin = canvas.getBoundingClientRect();
    const headerBottom = header ? header.getBoundingClientRect().bottom - origin.top : 0;
    const footerTop = footer ? footer.getBoundingClientRect().top - origin.top : height;
    const measurement = { layout, page: { width, height, headerBottom, footerTop }, origin };
    stops = chapters.flatMap((section) => chapterStops(section, measurement)).sort((a, b) => a.p - b.p);
  }

  function apply(p: number) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const view = viewAt(stops, p, { x: width / 2, y: height / 2 });
    if (!view) {
      camera.clearViewOffset();
      return;
    }
    camera.setViewOffset(width, height, view.x, view.y, width / view.zoom, height / view.zoom);
  }

  return { measure, apply };
}
