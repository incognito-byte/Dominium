import * as THREE from "three";
import { LIFT_HEIGHT, TIMELINE as T, clamp, easeOut, lerp, liftY, progress, smooth, wipeEdge, wipeReachesAt } from "../story/timeline";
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
  cloud: THREE.Vector3;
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
const CUBE = 0.075;
const CLOUD_BLOBS: readonly [number, number, number, number][] = [
  [-1.7, 0, 0, 1.5],
  [0, 0.55, 0, 1.95],
  [1.75, 0.05, 0, 1.45],
  [0.6, -0.35, 0.7, 1.35],
  [-0.75, -0.25, -0.7, 1.3],
  [2.9, -0.4, 0.2, 0.9],
  [-2.9, -0.45, 0.1, 0.85],
];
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

function createParticle(i: number, random: () => number, initialTop: number): Particle {
  const blob = CLOUD_BLOBS[Math.floor(random() * CLOUD_BLOBS.length)];
  let x: number, y: number, z: number;
  do {
    x = random() * 2 - 1;
    y = random() * 2 - 1;
    z = random() * 2 - 1;
  } while (x * x + y * y + z * z > 1);
  const cloud = new THREE.Vector3(blob[0] + x * blob[3], LIFT_HEIGHT + 0.5 + blob[1] + y * blob[3] * 0.5, blob[2] + z * blob[3] * 0.75);

  const layerIndex = Math.floor(i / BLOCK_LAYER);
  const inLayer = i % BLOCK_LAYER;
  const block = new THREE.Vector3(((inLayer % BLOCK_WIDTH) - 7) * 0.2, 0.12 + layerIndex * 0.2, (Math.floor(inLayer / BLOCK_WIDTH) - 4.5) * 0.2);
  const plate = new THREE.Vector3(((i % COLUMNS) - (COLUMNS - 1) / 2) * TILE_X, 0.1, (Math.floor(i / COLUMNS) - (ROWS - 1) / 2) * TILE_Z);
  const layer = layerIndex / 9;
  const base = gradientColor(layer, new THREE.Color());

  return {
    base,
    ui: base.clone(),
    top: initialTop,
    reveal: wipeReachesAt(plate.x - TILE_X / 2),
    cloud,
    block,
    plate,
    layer,
    seed: random(),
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
    drift.copy(q.cloud);
    drift.x += Math.sin(time * 0.4 + q.seed * 9) * 0.08;
    drift.y += Math.sin(time * 0.6 + q.seed * 7) * 0.06;
    return drift;
  }

  function cloudShare(q: Particle, p: number) {
    const start = q.reveal + 0.004 + q.seed * 0.008;
    return smooth(progress(p, start, start + 0.018));
  }

  function placeLeavingApp(q: Particle, time: number, p: number, appY: number) {
    const revealed = wipeEdge(p) >= q.plate.x - TILE_X / 2;
    const loosen = easeOut(progress(p, q.reveal, q.reveal + 0.01));
    const toCloud = cloudShare(q, p);
    dummy.position.set(q.plate.x, appY + lerp(q.top / 2, q.top + 0.15 + q.seed * 0.3, loosen), q.plate.z);
    dummy.position.lerp(cloudPosition(q, time), toCloud);
    dummy.rotation.set(
      q.spin.x * toCloud + time * 0.2 * toCloud + loosen * (q.seed - 0.5) * 0.4,
      q.spin.y * toCloud,
      q.spin.z * toCloud,
    );
    dummy.scale
      .set(lerp(TILE_X, CUBE, loosen), lerp(q.top, CUBE, loosen), lerp(TILE_Z, CUBE, loosen))
      .multiplyScalar(revealed ? 1 : 0);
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
    const gone = progress(p, 0.355, 0.385);
    const appY = liftY(p);
    mesh.visible = p > T.dissolve[0] && gone < 1;
    if (!mesh.visible) return;

    const tinted = p < T.fall[0] + 0.01;
    particles.forEach((q, i) => {
      if (tinted) {
        mixed.copy(q.ui).lerp(q.base, cloudShare(q, p));
        mesh.setColorAt(i, mixed);
      } else if (coloursDirty) {
        mesh.setColorAt(i, q.base);
      }
      if (p < T.fall[0]) placeLeavingApp(q, time, p, appY);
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
