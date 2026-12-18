import * as THREE from "three";
import { TIMELINE as T, clamp, easeOut, lerp, progress, smooth, breaksLooseAt } from "../story/timeline";
import { PLATE_DEPTH, PLATE_WIDTH } from "./app-window";

export interface SurfaceLayer {
  canvas: HTMLCanvasElement;
  width: number;
  depth: number;
  x: number;
  z: number;
  top: number;
}

interface Particle {
  base: THREE.Color;
  ui: THREE.Color;
  top: number;
  reveal: number;
  cloudCenter: THREE.Vector3;
  cloudOffset: THREE.Vector3;
  block: THREE.Vector3;
  plate: THREE.Vector3;
  layer: number;
  seed: number;
  spin: THREE.Vector3;
  distance: number;
}

const COLUMNS = 50;
const ROWS = 30;
const COUNT = COLUMNS * ROWS;
const BLOCK_WIDTH = 15;
const BLOCK_LAYER = 150;
const TILE_X = PLATE_WIDTH / COLUMNS;
const TILE_Z = PLATE_DEPTH / ROWS;
const CUBE = 0.1;
const CLOUD_HEIGHT = 5.8;
const RISE_DELAY = 0.003;
const RISE_SPREAD = 0.005;
const RISE_LENGTH = 0.014;
const CLOUD_BASE = -0.55;
const CLOUD_BLOBS: readonly [number, number, number, number][] = [
  [-3.2, -0.1, 0.1, 0.75],
  [-2.1, 0.05, -0.1, 1.05],
  [-0.8, 0.2, 0.15, 1.3],
  [0.7, 0.25, -0.1, 1.4],
  [2.1, 0.1, 0.1, 1.1],
  [3.2, -0.05, 0, 0.75],
  [-1.5, 0.95, 0, 0.95],
  [0.1, 1.35, 0.05, 1.15],
  [1.5, 0.95, -0.05, 0.9],
];
const BLOB_WEIGHTS = CLOUD_BLOBS.map(([, , , radius]) => radius * radius);
const TOTAL_BLOB_WEIGHT = BLOB_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
const UP = new THREE.Vector3(0, 1, 0);
const BLOCK_COLORS = [0x6e3424, 0x9a4f38, 0xb9674e, 0xd38a6f, 0xe7b8a2, 0xf1d9cb].map((hex) => new THREE.Color(hex));

export function seededRandom(seed: number) {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gradientColor(t: number, target: THREE.Color) {
  const last = BLOCK_COLORS.length - 1;
  const k = Math.min(last - 1, Math.floor(t * last));
  return target.copy(BLOCK_COLORS[k]).lerp(BLOCK_COLORS[k + 1], t * last - k);
}

function pickBlob(random: () => number) {
  let pick = random() * TOTAL_BLOB_WEIGHT;
  const index = BLOB_WEIGHTS.findIndex((weight) => (pick -= weight) <= 0);
  return CLOUD_BLOBS[index === -1 ? CLOUD_BLOBS.length - 1 : index];
}

function puffyPoint(random: () => number, radius: number, target: THREE.Vector3) {
  do target.set(random() * 2 - 1, random() * 2 - 1, random() * 2 - 1);
  while (target.lengthSq() > 1 || target.lengthSq() < 0.01);
  target.normalize().multiplyScalar(radius * (0.6 + 0.4 * Math.sqrt(random())));
  target.y *= 0.8;
  target.z *= 0.75;
  return target;
}

function cloudPoint(random: () => number) {
  const [x, y, z, radius] = pickBlob(random);
  const center = new THREE.Vector3(x, y, z);
  const offset = puffyPoint(random, radius, new THREE.Vector3());
  const height = center.y + offset.y;
  if (height < CLOUD_BASE) offset.y = CLOUD_BASE - center.y - (CLOUD_BASE - height) * 0.15;
  center.y += CLOUD_HEIGHT;
  return { center, offset };
}

function createParticle(i: number, random: () => number, initialTop: number): Particle {
  const cloud = cloudPoint(random);

  const layerIndex = Math.floor(i / BLOCK_LAYER);
  const inLayer = i % BLOCK_LAYER;
  const block = new THREE.Vector3(((inLayer % BLOCK_WIDTH) - 7) * 0.2, 0.12 + layerIndex * 0.2, (Math.floor(inLayer / BLOCK_WIDTH) - 4.5) * 0.2);
  const plate = new THREE.Vector3(((i % COLUMNS) - (COLUMNS - 1) / 2) * TILE_X, 0.1, (Math.floor(i / COLUMNS) - (ROWS - 1) / 2) * TILE_Z);
  const layer = layerIndex / 9;
  const base = gradientColor(layer, new THREE.Color());

  const seed = random();
  return {
    base,
    ui: base.clone(),
    top: initialTop,
    reveal: breaksLooseAt(seed),
    cloudCenter: cloud.center,
    cloudOffset: cloud.offset,
    block,
    plate,
    layer,
    seed,
    spin: new THREE.Vector3(random() * 6, random() * 6, random() * 6),
    distance: Math.min(1, Math.hypot(block.x, block.z) / 1.6),
  };
}

function averageColor(image: ImageData, u: number, v: number, target: THREE.Color) {
  const { width, height, data } = image;
  const px = clamp(Math.floor(u * width), 0, width - 1);
  const py = clamp(Math.floor(v * height), 0, height - 1);
  let r = 0, g = 0, b = 0, n = 0;
  for (let dy = -6; dy <= 6; dy += 3) {
    for (let dx = -6; dx <= 6; dx += 3) {
      const k = (clamp(py + dy, 0, height - 1) * width + clamp(px + dx, 0, width - 1)) * 4;
      r += data[k];
      g += data[k + 1];
      b += data[k + 2];
      n++;
    }
  }
  return target.setRGB(r / n / 255, g / n / 255, b / n / 255).convertSRGBToLinear();
}

export function createParticles(scene: THREE.Scene, initialTop: number) {
  const mesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.08 }),
    COUNT,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  const random = seededRandom(7);
  const particles = Array.from({ length: COUNT }, (_, i) => createParticle(i, random, initialTop));
  particles.forEach((q, i) => mesh.setColorAt(i, q.base));

  const dummy = new THREE.Object3D();
  const drift = new THREE.Vector3();
  const mixed = new THREE.Color();
  let coloursDirty = false;

  function sampleColours(layers: SurfaceLayer[]) {
    const images = layers.map((layer) => ({
      ...layer,
      image: layer.canvas.getContext("2d")!.getImageData(0, 0, layer.canvas.width, layer.canvas.height),
    }));
    for (const q of particles) {
      let hit = images[0];
      for (const layer of images.slice(1)) {
        const inside = Math.abs(q.plate.x - layer.x) < layer.width / 2 && Math.abs(q.plate.z - layer.z) < layer.depth / 2;
        if (inside && layer.top > hit.top) hit = layer;
      }
      const u = (q.plate.x - hit.x + hit.width / 2) / hit.width;
      const v = (q.plate.z - hit.z + hit.depth / 2) / hit.depth;
      averageColor(hit.image, u, v, q.ui);
      q.top = hit.top;
    }
  }

  function cloudPosition(q: Particle, time: number) {
    const billow = 1 + Math.sin(time * 0.55 + q.seed * 11) * 0.07;
    const churn = Math.sin(time * 0.18 + q.cloudCenter.x) * 0.12;
    drift.copy(q.cloudOffset).multiplyScalar(billow).applyAxisAngle(UP, churn).add(q.cloudCenter);
    drift.x += Math.sin(time * 0.12) * 0.3 + Math.sin(time * 0.45 + q.seed * 9) * 0.05;
    drift.y += Math.sin(time * 0.21) * 0.12 + Math.sin(time * 0.6 + q.seed * 7) * 0.05;
    return drift;
  }

  function cloudShare(q: Particle, p: number) {
    const start = q.reveal + RISE_DELAY + q.seed * RISE_SPREAD;
    return smooth(progress(p, start, start + RISE_LENGTH));
  }

  function placeLeavingApp(q: Particle, time: number, p: number) {
    const loosen = easeOut(progress(p, q.reveal, q.reveal + 0.01));
    const toCloud = cloudShare(q, p);
    dummy.position.set(q.plate.x, lerp(q.top / 2, q.top + 0.15 + q.seed * 0.3, loosen), q.plate.z);
    dummy.position.lerp(cloudPosition(q, time), toCloud);
    dummy.rotation.set(
      q.spin.x * toCloud + time * 0.2 * toCloud + loosen * (q.seed - 0.5) * 0.4,
      q.spin.y * toCloud,
      q.spin.z * toCloud,
    );
    dummy.scale.set(lerp(TILE_X, CUBE, loosen), lerp(q.top, CUBE, loosen), lerp(TILE_Z, CUBE, loosen));

  }

  function placeFallingAndSpreading(q: Particle, time: number, fall: number, spread: number, gone: number) {
    const landed = smooth((fall - q.layer * 0.55 - q.seed * 0.12) / 0.33);
    const spreading = smooth((spread - q.distance * 0.45 - q.seed * 0.08) / 0.47);
    if (spreading <= 0) {
      dummy.position.lerpVectors(cloudPosition(q, time), q.block, landed);
      dummy.position.x += Math.sin(landed * Math.PI) * Math.sin(q.seed * 12) * 0.9;
      dummy.position.z += Math.sin(landed * Math.PI) * Math.cos(q.seed * 12) * 0.6;
      dummy.rotation.set(q.spin.x * (1 - landed) + time * 0.2 * (1 - landed), q.spin.y * (1 - landed), q.spin.z * (1 - landed));
      dummy.scale.setScalar(lerp(CUBE, 0.17, landed));
    } else {
      dummy.position.lerpVectors(q.block, q.plate, spreading);
      dummy.position.y += Math.sin(spreading * Math.PI) * (0.55 + q.seed * 0.4);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(lerp(0.17, 0.15, spreading), lerp(0.17, 0.04, spreading), lerp(0.17, 0.15, spreading));
    }
    dummy.scale.multiplyScalar(1 - gone);
  }

  function update(p: number, time: number) {
    const fall = progress(p, ...T.fall);
    const spread = progress(p, ...T.spread);
    const gone = progress(p, 0.261, 0.2831);
    mesh.visible = p >= T.dissolve[0] && gone < 1;
    if (!mesh.visible) return;

    const tinted = p < T.fall[0] + 0.01;
    particles.forEach((q, i) => {
      if (tinted) {
        mixed.copy(q.ui).lerp(q.base, cloudShare(q, p));
        mesh.setColorAt(i, mixed);
      } else if (coloursDirty) {
        mesh.setColorAt(i, q.base);
      }
      if (p < T.fall[0]) placeLeavingApp(q, time, p);
      else placeFallingAndSpreading(q, time, fall, spread, gone);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor && (tinted || coloursDirty)) mesh.instanceColor.needsUpdate = true;
    coloursDirty = tinted;
  }

  return { sampleColours, update };
}
