import * as THREE from "three";
import { clamp, easeInOut, lerp, progress } from "../story/timeline";

const TEXT_GAP = 32;
const TEXT_BELOW_WHEN_TOP_PAST = 0.45;
const SAMPLES_PER_CHAPTER = 5;
const FILL = 0.9;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 1.3;
const BLEED_WIDTH = 2.4;
const BLEED_MARGIN = 0;
const BLEED_GAP = 12;
const BLEED_FILL = 1.5;
const LEAD_BLEED_FILL = 1.1;

interface View {
  x: number;
  y: number;
  zoom: number;
}

interface Stop {
  p: number;
  view: View;
}

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface ViewShiftOptions {
  canvas: HTMLCanvasElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  header: HTMLElement | null;
  footer: HTMLElement | null;
  poseScene(p: number, time: number): void;
}

const emptyRect = (): Rect => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
const corner = new THREE.Vector3();
const meshBox = new THREE.Box3();

function addProjectedBox(rect: Rect, box: THREE.Box3, camera: THREE.Camera, width: number, height: number) {
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z);
    corner.project(camera);
    const x = (corner.x * 0.5 + 0.5) * width;
    const y = (-corner.y * 0.5 + 0.5) * height;
    rect.left = Math.min(rect.left, x);
    rect.right = Math.max(rect.right, x);
    rect.top = Math.min(rect.top, y);
    rect.bottom = Math.max(rect.bottom, y);
  }
}

function addVisibleScene(rect: Rect, scene: THREE.Scene, camera: THREE.Camera, width: number, height: number) {
  scene.traverseVisible((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.backdrop) return;
    if (object instanceof THREE.InstancedMesh) {
      object.computeBoundingBox();
      meshBox.copy(object.boundingBox!);
    } else {
      if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
      meshBox.copy(object.geometry.boundingBox!);
    }
    addProjectedBox(rect, meshBox.applyMatrix4(object.matrixWorld), camera, width, height);
  });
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

function fitBleeding(subject: Rect, free: Rect, heightFill = BLEED_FILL, bleedWidth = BLEED_WIDTH): View {
  const freeHeight = free.bottom - free.top;
  const zoom = Math.min(
    (bleedWidth * (free.right - free.left)) / (subject.right - subject.left),
    (freeHeight * heightFill) / (subject.bottom - subject.top),
  );
  return { x: subject.left - BLEED_MARGIN / zoom, y: subject.bottom - (free.bottom - BLEED_GAP) / zoom, zoom };
}

function fitFilling(subject: Rect, free: Rect, fill: number, above: number): View {
  const freeWidth = free.right - free.left;
  const extended = { ...subject, top: subject.top - above * (subject.bottom - subject.top) };
  const zoom = Math.min(
    (freeWidth * fill) / (extended.right - extended.left),
    ((free.bottom - free.top) * FILL) / (extended.bottom - extended.top),
  );
  const subjectX = (extended.left + extended.right) / 2;
  const subjectY = (extended.top + extended.bottom) / 2;
  return { x: subjectX - (free.left + freeWidth / 2) / zoom, y: subjectY - (free.top + (free.bottom - free.top) / 2) / zoom, zoom };
}

function freeAreaBeside(text: DOMRect, headerBottom: number, footerTop: number, width: number, height: number): Rect {
  if (text.top > height * TEXT_BELOW_WHEN_TOP_PAST) return { left: 0, top: headerBottom, right: width, bottom: text.top };
  return { left: text.right + TEXT_GAP, top: headerBottom, right: width, bottom: footerTop };
}

function viewAt(stops: Stop[], p: number): View | undefined {
  if (stops.length === 0) return undefined;
  if (p <= stops[0].p) return stops[0].view;
  const next = stops.findIndex((stop) => stop.p >= p);
  if (next === -1) return stops[stops.length - 1].view;
  const from = stops[next - 1];
  const to = stops[next];
  const t = easeInOut(progress(p, from.p, to.p));
  return { x: lerp(from.view.x, to.view.x, t), y: lerp(from.view.y, to.view.y, t), zoom: lerp(from.view.zoom, to.view.zoom, t) };
}

export function createViewShift({ canvas, scene, camera, header, footer, poseScene }: ViewShiftOptions) {
  const chapters = [...document.querySelectorAll<HTMLElement>(".t[data-range]")];
  let stops: Stop[] = [];

  function viewFor(section: HTMLElement, [start, end]: readonly [number, number], fill: string | undefined, above: number, bleeds: boolean, heightFill: number | undefined, origin: DOMRect, headerBottom: number, footerTop: number, width: number, height: number, bleedWidth?: number): View {
    const subject = emptyRect();
    for (let i = 0; i < SAMPLES_PER_CHAPTER; i++) {
      poseScene(lerp(start, end, i / (SAMPLES_PER_CHAPTER - 1)), 0);
      addVisibleScene(subject, scene, camera, width, height);
    }
    const text = section.getBoundingClientRect();
    const free = freeAreaBeside(new DOMRect(text.x - origin.x, text.y - origin.y, text.width, text.height), headerBottom, footerTop, width, height);
    const portrait = width < height;
    if (portrait && bleeds) return fitBleeding(subject, free, heightFill, bleedWidth);
    if (portrait && fill) return fitFilling(subject, free, Number(fill), above);
    return fit(subject, free);
  }

  function chapterStops(section: HTMLElement, origin: DOMRect, headerBottom: number, footerTop: number, width: number, height: number): Stop[] {
    const [chapterStart, chapterEnd] = chapterRange(section);
    const portrait = width < height;
    const midpoint = (chapterStart + chapterEnd) / 2;
    if (!portrait) return [{ p: midpoint, view: viewFor(section, fitRange(section), undefined, 0, false, undefined, origin, headerBottom, footerTop, width, height) }];
    const { phoneFit, above, stop, hold, bleed, bleedWidth, fill, leadFit, leadStop, leadHold, leadFill, leadBleed } = section.dataset;
    const main = viewFor(section, phoneFit ? (phoneFit.split(",").map(Number) as [number, number]) : fitRange(section), fill, Number(above ?? 0), bleed !== undefined, undefined, origin, headerBottom, footerTop, width, height, bleedWidth ? Number(bleedWidth) : undefined);
    const stops: Stop[] = [{ p: stop ? Number(stop) : midpoint, view: main }];
    if (hold) stops.push({ p: Number(hold), view: main });
    if (leadFit && leadStop) {
      const [a, b] = leadFit.split(",").map(Number);
      const lead = viewFor(section, [a, b], leadFill, 0, leadBleed !== undefined, LEAD_BLEED_FILL, origin, headerBottom, footerTop, width, height);
      stops.push({ p: Number(leadStop), view: lead });
      if (leadHold) stops.push({ p: Number(leadHold), view: lead });
    }
    return stops;
  }

  function measure() {
    camera.clearViewOffset();
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    // Measure relative to the canvas, not the viewport, so a shifting visual viewport can't skew the fit.
    const origin = canvas.getBoundingClientRect();
    const headerBottom = header ? header.getBoundingClientRect().bottom - origin.top : 0;
    const footerTop = footer ? footer.getBoundingClientRect().top - origin.top : height;
    stops = chapters.flatMap((section) => chapterStops(section, origin, headerBottom, footerTop, width, height)).sort((a, b) => a.p - b.p);
  }

  function apply(p: number) {
    const view = viewAt(stops, p);
    if (!view) {
      camera.clearViewOffset();
      return;
    }
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    camera.setViewOffset(width, height, view.x, view.y, width / view.zoom, height / view.zoom);
  }

  return { measure, apply };
}
