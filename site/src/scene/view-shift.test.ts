// @vitest-environment jsdom
import * as THREE from "three";
import { beforeEach, describe, expect, it } from "vitest";
import { blendViews, createViewShift } from "./view-shift";

const WIDTH = 1200;
const HEIGHT = 600;

function sizedCanvas(width = WIDTH, height = HEIGHT) {
  const canvas = document.createElement("canvas");
  Object.defineProperty(canvas, "clientWidth", { value: width });
  Object.defineProperty(canvas, "clientHeight", { value: height });
  return canvas;
}

function stage(aspect = WIDTH / HEIGHT) {
  const scene = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 1));
  scene.add(box);
  const camera = new THREE.PerspectiveCamera(30, aspect, 0.1, 100);
  camera.position.set(0, 0, 20);
  const poseScene = (p: number) => {
    box.position.x = p * 4;
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  };
  return { scene, box, camera, poseScene };
}

const framedView = (camera: THREE.PerspectiveCamera) => ({ ...camera.view });
const framedWidth = (camera: THREE.PerspectiveCamera) => camera.view?.width ?? 0;

describe("createViewShift", () => {
  beforeEach(() => {
    document.body.innerHTML = `<section class="t" data-range="0,1"></section>`;
  });

  it("frames a chapter where its pose puts the scene, whatever the last drawn frame showed", () => {
    const { scene, box, camera, poseScene } = stage();
    const viewShift = createViewShift({ canvas: sizedCanvas(), scene, camera, header: null, footer: null, poseScene });

    viewShift.measure("side");
    viewShift.apply(0.5);
    const beforeAnyFrame = framedView(camera);

    box.position.x = 40;
    scene.updateMatrixWorld();
    viewShift.measure("side");
    viewShift.apply(0.5);

    expect(framedView(camera)).toEqual(beforeAnyFrame);
  });

  it("frames the whole path of a moving scene, not only where it starts", () => {
    const { scene, camera, poseScene } = stage();
    const viewShift = createViewShift({ canvas: sizedCanvas(), scene, camera, header: null, footer: null, poseScene });

    viewShift.measure("side");
    viewShift.apply(0.5);
    const moving = framedWidth(camera);

    const still = stage();
    const stillShift = createViewShift({ canvas: sizedCanvas(), scene: still.scene, camera: still.camera, header: null, footer: null, poseScene: () => still.poseScene(0) });
    stillShift.measure("side");
    stillShift.apply(0.5);

    expect(moving).toBeGreaterThan(framedWidth(still.camera));
  });

  it("keeps its neighbours' framing through a chapter that follows the camera", () => {
    const framedMidway = (chapters: string) => {
      document.body.innerHTML = chapters;
      const { scene, box, camera } = stage();
      const poseScene = (p: number) => {
        box.position.y = p > 0.4 && p < 0.6 ? 30 : 0;
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
      };
      const viewShift = createViewShift({ canvas: sizedCanvas(), scene, camera, header: null, footer: null, poseScene });
      viewShift.measure("side");
      viewShift.apply(0.5);
      return framedView(camera);
    };
    const first = `<section class="t" data-range="0,0.3"></section>`;
    const last = `<section class="t" data-range="0.7,1"></section>`;

    const withoutTheChapter = framedMidway(first + last);
    const following = framedMidway(`${first}<section class="t" data-range="0.3,0.7" data-follow-camera></section>${last}`);
    const reframing = framedMidway(`${first}<section class="t" data-range="0.3,0.7"></section>${last}`);

    expect(following).toEqual(withoutTheChapter);
    expect(reframing).not.toEqual(withoutTheChapter);
  });

  it("bleeds a close-up off a narrow screen but keeps it inside a wide one", () => {
    const framed = (width: number, height: number, chapter: string) => {
      document.body.innerHTML = chapter;
      const section = document.querySelector<HTMLElement>(".t")!;
      section.getBoundingClientRect = () => new DOMRect(0, height * 0.6, width, height * 0.3);
      const { scene, camera, poseScene } = stage(width / height);
      const viewShift = createViewShift({ canvas: sizedCanvas(width, height), scene, camera, header: null, footer: null, poseScene });
      viewShift.measure("stacked");
      viewShift.apply(0.5);
      return framedView(camera);
    };
    const plain = `<section class="t" data-range="0,1"></section>`;
    const bleeding = `<section class="t" data-range="0,1" data-bleed></section>`;

    expect(framed(390, 844, bleeding)).not.toEqual(framed(390, 844, plain));
    expect(framed(1024, 768, bleeding)).toEqual(framed(1024, 768, plain));
  });

  describe("a bleeding close-up on a phone", () => {
    const width = 390;
    const height = 844;
    const textTop = height * 0.6;
    const gapAboveText = 28;
    const lowest = (points: { y: number }[]) => Math.max(...points.map((point) => point.y));

    function placeAt(selector: string, box: DOMRect) {
      document.querySelector<HTMLElement>(selector)!.getBoundingClientRect = () => box;
    }

    function layOutWithin(parent: string, selector: string, box: Record<"offsetLeft" | "offsetTop" | "offsetWidth" | "offsetHeight", number>) {
      const element = document.querySelector<HTMLElement>(selector)!;
      Object.entries(box).forEach(([name, value]) => Object.defineProperty(element, name, { value }));
      Object.defineProperty(element, "offsetParent", { value: document.querySelector(parent) });
    }

    function slabOutlineOnScreen() {
      const scene = new THREE.Scene();
      const slab = new THREE.Mesh(new THREE.BoxGeometry(12, 0.1, 6));
      scene.add(slab);
      const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
      camera.position.set(3, 12, 6);
      const poseScene = () => {
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
      };
      const viewShift = createViewShift({ canvas: sizedCanvas(width, height), scene, camera, header: null, footer: null, poseScene });
      viewShift.measure("stacked");
      viewShift.apply(0.5);
      const outline = pointsAlongEdges(slab, camera, width, height);
      const onScreen = outline.filter((point) => point.x >= 0 && point.x <= width);
      expect(onScreen.length).toBeLessThan(outline.length);
      return onScreen;
    }

    it("rests the part that is on screen just above the text", () => {
      document.body.innerHTML = `<section class="t" data-range="0,1" data-bleed></section>`;
      placeAt(".t", new DOMRect(0, textTop, width, 250));

      expect(lowest(slabOutlineOnScreen())).toBeCloseTo(textTop - gapAboveText, 0);
    });

    it("tucks in beside a short first heading line without touching any text", () => {
      const lineHeight = 60;
      const firstLineRight = 160;
      const clearance = 24;
      document.body.innerHTML = `<section class="t" data-range="0,1" data-bleed><h1><span class="w first">Short</span> <span class="w second">Much longer line</span></h1></section>`;
      placeAt(".t", new DOMRect(0, textTop, width, 250));
      layOutWithin(".t", ".first", { offsetLeft: 16, offsetTop: 0, offsetWidth: firstLineRight - 16, offsetHeight: lineHeight });
      layOutWithin(".t", ".second", { offsetLeft: 16, offsetTop: lineHeight, offsetWidth: 350, offsetHeight: lineHeight });

      const onScreen = slabOutlineOnScreen();
      const aboveFirstLine = lowest(onScreen.filter((point) => point.x <= firstLineRight + clearance)) - (textTop - gapAboveText);
      const aboveSecondLine = lowest(onScreen) - (textTop + lineHeight - gapAboveText);

      expect(lowest(onScreen)).toBeGreaterThan(textTop);
      expect(Math.max(aboveFirstLine, aboveSecondLine)).toBeCloseTo(0, 0);
    });
  });
});

function pointsAlongEdges(box: THREE.Mesh, camera: THREE.Camera, width: number, height: number) {
  const { min, max } = box.geometry.boundingBox ?? new THREE.Box3().setFromObject(box);
  const cornerAt = (i: number) => new THREE.Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z);
  const steps = 2000;
  const points: { x: number; y: number }[] = [];
  for (let from = 0; from < 8; from++) {
    for (const bit of [1, 2, 4]) {
      if (from & bit) continue;
      for (let step = 0; step <= steps; step++) {
        const point = cornerAt(from).lerp(cornerAt(from | bit), step / steps);
        box.localToWorld(point).project(camera);
        points.push({ x: (point.x * 0.5 + 0.5) * width, y: (-point.y * 0.5 + 0.5) * height });
      }
    }
  }
  return points;
}

describe("blendViews", () => {
  const pivot = { x: 600, y: 300 };
  const onScreen = (view: { x: number; y: number; zoom: number }) => ({ x: (pivot.x - view.x) * view.zoom, y: (pivot.y - view.y) * view.zoom });

  it("holds the scene still when two framings place it at the same spot with different zoom", () => {
    const wide = { x: -1000, y: -500, zoom: 0.6 };
    const close = { x: -200, y: -100, zoom: 1.2 };
    expect(onScreen(wide)).toEqual(onScreen(close));

    for (const t of [0.25, 0.5, 0.75]) {
      const between = onScreen(blendViews(wide, close, t, pivot));
      expect(between.x).toBeCloseTo(onScreen(wide).x);
      expect(between.y).toBeCloseTo(onScreen(wide).y);
    }
  });

  it("moves the scene in a straight line from one framing to the next", () => {
    const from = { x: -900, y: -400, zoom: 0.6 };
    const to = { x: -100, y: 50, zoom: 1.1 };
    const halfway = onScreen(blendViews(from, to, 0.5, pivot));

    expect(halfway.x).toBeCloseTo((onScreen(from).x + onScreen(to).x) / 2);
    expect(halfway.y).toBeCloseTo((onScreen(from).y + onScreen(to).y) / 2);
  });
});
