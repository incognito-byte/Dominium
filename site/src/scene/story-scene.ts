import * as THREE from "three";
import { createAppIcon } from "./app-icon";
import { PLATE_DEPTH, PLATE_HEIGHT, PLATE_WIDTH, createAppWindow } from "./app-window";
import { cameraPose } from "./camera-path";
import { createDocuments } from "./documents";
import { createParticles } from "./particles";
import { createGlassCase } from "./glass-case";
import { createFrameLines, createStage } from "./stage";
import { createViewShift } from "./view-shift";
import { createWifi } from "./wifi";
import { fadeWindow } from "../story/timeline";

export interface StoryScene {
  camera: THREE.Camera;
  wifiCard: THREE.Object3D;
  canvas: HTMLCanvasElement;
  lowerResolution(): boolean;
  resize(): void;
  render(p: number, time: number, pointer: { x: number; y: number }): void;
}

export function createStoryScene(canvas: HTMLCanvasElement, reducedMotion: boolean): StoryScene {
  const stage = createStage(canvas);
  const { renderer, scene, camera } = stage;
  const hero = document.querySelector<HTMLElement>(".t.hero");
  const framing = { aspect: camera.aspect, heroTextTop: 0.6 };
  const particles = createParticles(scene, PLATE_HEIGHT);
  const blockLines = createFrameLines(scene, 3.3, 2.3, 10);
  const plateLines = createFrameLines(scene, PLATE_WIDTH, PLATE_DEPTH, 24);
  const appWindow = createAppWindow(scene);
  const glassCase = createGlassCase(scene);
  const wifi = createWifi(scene);
  const documents = createDocuments(scene);
  const icon = createAppIcon(scene, reducedMotion);

  icon.draw();
  particles.sampleColours(appWindow.drawHero());

  const position = new THREE.Vector3();
  const look = new THREE.Vector3();

  function poseScene(p: number, time: number) {
    particles.update(p, time);
    blockLines.material.opacity = 0.55 * fadeWindow(p, 0.17, 0.3, 0.02);
    plateLines.material.opacity = 0.45 * fadeWindow(p, 0.33, 0.558, 0.02);
    const { online } = appWindow.update(p);
    glassCase.update(p);
    wifi.update(p, time, online);
    documents.update(p);
    icon.update(p, time);

    cameraPose(p, framing, position, look);
    camera.position.copy(position);
    camera.lookAt(look);
    camera.updateMatrixWorld();
  }

  const viewShift = createViewShift({ canvas, scene, camera, header: document.querySelector("header"), footer: document.querySelector(".foot"), poseScene });
  const resize = () => {
    stage.resize();
    framing.aspect = camera.aspect;
    if (hero) framing.heroTextTop = hero.getBoundingClientRect().top / canvas.clientHeight;
    viewShift.measure();
  };
  resize();

  function render(p: number, time: number, pointer: { x: number; y: number }) {
    poseScene(p, time);
    camera.position.x += pointer.x * 0.7;
    camera.position.y -= pointer.y * 0.4;
    camera.lookAt(look);
    camera.updateMatrixWorld();
    viewShift.apply(p);
    renderer.render(scene, camera);
  }

  return { camera, wifiCard: wifi.card, canvas, resize, lowerResolution: stage.lowerResolution, render };
}
