import * as THREE from "three";
import { createAgentWorker } from "./agent-worker";
import { createAppIcon } from "./app-icon";
import { PLATE_DEPTH, PLATE_HEIGHT, PLATE_WIDTH, createAppWindow } from "./app-window";
import { cameraPose, type Framing } from "./camera-path";
import { createDocuments } from "./documents";
import { createParticles } from "./particles";
import { createGlassCase } from "./glass-case";
import { createFrameLines, createStage } from "./stage";
import { createViewShift } from "./view-shift";
import { createWebFetch } from "./web-fetch";
import { createWifi } from "./wifi";
import type { StoryLayout } from "../story/layout";
import { fadeWindow } from "../story/timeline";

export interface StoryScene {
  camera: THREE.Camera;
  wifiCard: THREE.Object3D;
  agentWorker: THREE.Object3D;
  webFetcher: THREE.Object3D;
  canvas: HTMLCanvasElement;
  lowerResolution(): boolean;
  resize(): void;
  render(p: number, time: number, pointer: { x: number; y: number }): void;
}

export function createStoryScene(canvas: HTMLCanvasElement, reducedMotion: boolean, currentLayout: () => StoryLayout): StoryScene {
  const stage = createStage(canvas);
  const { renderer, scene, camera } = stage;
  const hero = document.querySelector<HTMLElement>(".t.hero");
  const framing: Framing = { layout: currentLayout(), aspect: camera.aspect, heroTextTop: 0.6 };
  const particles = createParticles(scene, PLATE_HEIGHT);
  const blockLines = createFrameLines(scene, 3.3, 2.3, 10);
  const plateLines = createFrameLines(scene, PLATE_WIDTH, PLATE_DEPTH, 24);
  const appWindow = createAppWindow(scene);
  const glassCase = createGlassCase(scene);
  const wifi = createWifi(scene);
  const agent = createAgentWorker(scene);
  const documents = createDocuments(scene);
  const webFetch = createWebFetch(scene, () => framing.layout === "stacked");
  const icon = createAppIcon(scene, reducedMotion);

  icon.draw();
  particles.sampleColours(appWindow.drawHero());

  const position = new THREE.Vector3();
  const look = new THREE.Vector3();

  function poseScene(p: number, time: number) {
    particles.update(p, time);
    blockLines.material.opacity = 0.55 * fadeWindow(p, 0.125, 0.2206, 0.02);
    plateLines.material.opacity = 0.45 * fadeWindow(p, 0.2426, 0.4103, 0.02);
    const { online } = appWindow.update(p);
    glassCase.update(p);
    wifi.update(p, time, online);
    agent.update(p, time);
    documents.update(p);
    webFetch.update(p, time);
    icon.update(p, time);

    cameraPose(p, framing, position, look);
    camera.position.copy(position);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  const viewShift = createViewShift({ canvas, scene, camera, header: document.querySelector("header"), footer: document.querySelector(".foot"), poseScene });
  // Mobile browsers fire "resize" while the toolbar slides in/out during fast scrolls. The canvas is
  // sized in lvh so its box doesn't change then; re-framing mid-scroll would read transient DOM rects
  // and make the zoom jump. Only re-measure when the canvas size really changes.
  let measuredSize = "";
  const frameChapters = () => {
    framing.layout = currentLayout();
    framing.aspect = camera.aspect;
    if (hero) framing.heroTextTop = (hero.getBoundingClientRect().top - canvas.getBoundingClientRect().top) / canvas.clientHeight;
    viewShift.measure(framing.layout);
  };
  const resize = () => {
    stage.resize();
    const size = `${canvas.clientWidth}x${canvas.clientHeight}`;
    if (size === measuredSize) return;
    measuredSize = size;
    frameChapters();
  };
  resize();
  const chapterTextResized = new ResizeObserver(frameChapters);
  document.querySelectorAll(".t[data-range]").forEach((chapter) => chapterTextResized.observe(chapter));

  if (import.meta.env.DEV) {
    void import("../sweep/probe").then(({ installSweepProbe }) =>
      installSweepProbe({ canvas, scene, camera, poseScene, frameView: viewShift.apply, measuredSize: () => measuredSize }),
    );
  }

  function render(p: number, time: number, pointer: { x: number; y: number }) {
    poseScene(p, time);
    camera.position.x += pointer.x * 0.7;
    camera.position.y -= pointer.y * 0.4;
    camera.lookAt(look);
    camera.updateMatrixWorld();
    viewShift.apply(p);
    renderer.render(scene, camera);
  }

  return { camera, wifiCard: wifi.card, agentWorker: agent.worker, webFetcher: webFetch.fetcher, canvas, resize, lowerResolution: stage.lowerResolution, render };
}
