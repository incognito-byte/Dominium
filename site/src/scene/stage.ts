import * as THREE from "three";
import { QUALITY } from "./quality";

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  resize(): void;
  lowerResolution(): boolean;
}

const LOWEST_PIXEL_RATIO = 1;
const PIXEL_RATIO_STEP = 0.25;

function addLights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd7cdbf, 0.55 * Math.PI));
  const sun = new THREE.DirectionalLight(0xfff1e2, 0.9 * Math.PI);
  sun.position.set(-6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(QUALITY.shadowMapSize, QUALITY.shadowMapSize);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 40 });
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffd4c0, 0.35 * Math.PI);
  rim.position.set(8, 5, -8);
  scene.add(rim);
}

function addGround(scene: THREE.Scene) {
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.ShadowMaterial({ opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.userData.backdrop = true;
  scene.add(ground);

  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = QUALITY.groundTextureSize;
  const c = canvas.getContext("2d")!;
  c.scale(QUALITY.groundTextureSize / 1024, QUALITY.groundTextureSize / 1024);
  c.filter = `blur(${28 * (QUALITY.groundTextureSize / 1024)}px)`;
  c.fillStyle = "rgba(255,255,255,.55)";
  c.translate(512, 512);
  c.rotate(-0.55);
  for (let i = -6; i < 6; i++) c.fillRect(-900, i * 150, 1800, 62);
  const windowLight = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  windowLight.rotation.x = -Math.PI / 2;
  windowLight.position.set(2, 0.002, 0);
  windowLight.userData.backdrop = true;
  scene.add(windowLight);
}

export function createStage(canvas: HTMLCanvasElement): Stage {
  THREE.ColorManagement.enabled = false;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  let pixelRatio = Math.min(devicePixelRatio, QUALITY.pixelRatio);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 120);
  addLights(scene);
  addGround(scene);

  let size = "";
  const resize = () => {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const next = `${width}x${height}@${pixelRatio}`;
    if (next === size) return;
    size = next;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1.1 ? 30 + (1.1 - camera.aspect) * 22 : 30;
    if (width / height > 1.1) camera.setViewOffset(width, height, -width * 0.2, 0, width, height);
    else camera.setViewOffset(width, height, 0, height * 0.16, width, height);
    camera.updateProjectionMatrix();
  };
  resize();

  const lowerResolution = () => {
    if (pixelRatio <= LOWEST_PIXEL_RATIO) return false;
    pixelRatio = Math.max(LOWEST_PIXEL_RATIO, pixelRatio - PIXEL_RATIO_STEP);
    renderer.setPixelRatio(pixelRatio);
    resize();
    return true;
  };
  return { renderer, scene, camera, resize, lowerResolution };
}

export function createFrameLines(scene: THREE.Scene, width: number, depth: number, ticks: number) {
  const vertices: number[] = [];
  const hw = width / 2;
  const hd = depth / 2;
  const overhang = 0.45;
  const y = 0.01;
  vertices.push(
    -hw - overhang, y, -hd, hw + overhang, y, -hd,
    -hw - overhang, y, hd, hw + overhang, y, hd,
    -hw, y, -hd - overhang, -hw, y, hd + overhang,
    hw, y, -hd - overhang, hw, y, hd + overhang,
  );
  for (let i = 0; i <= ticks; i++) {
    const x = -hw + (width * i) / ticks;
    vertices.push(x, y, hd + 0.18, x, y, hd + 0.3);
  }
  const depthTicks = Math.round((ticks * depth) / width);
  for (let i = 0; i <= depthTicks; i++) {
    const z = -hd + (depth * i) / depthTicks;
    vertices.push(hw + 0.18, y, z, hw + 0.3, y, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({ color: 0x3a3631, transparent: true, opacity: 0 }),
  );
  scene.add(lines);
  return lines;
}
