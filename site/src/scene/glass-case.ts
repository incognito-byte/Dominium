import * as THREE from "three";
import { PLATE_DEPTH, PLATE_HEIGHT, PLATE_WIDTH } from "./app-window";
import { TIMELINE as T, easeInOut, easeOut, lerp, progress } from "../story/timeline";

const CASE_WIDTH = PLATE_WIDTH + 0.5;
const CASE_DEPTH = PLATE_DEPTH + 0.5;
const CASE_HEIGHT = 1.9;
const WALL_OPACITY = 0.2;
const LID_OPACITY = 0.1;
const FRAME_OPACITY = 0.85;
const FRAME = 0.035;
const CHAT_COLORS = [0xb9674e, 0xd38a6f, 0x9a4f38, 0xe7b8a2];

const PRIVACY_LENGTH = T.privacy[1] - T.privacy[0];
const at = (fraction: number) => T.privacy[0] + PRIVACY_LENGTH * fraction;
const RISE = [at(0.05), at(0.3)] as const;
const SINK = [at(0.88), at(1.12)] as const;
const FLIGHT_LENGTH = PRIVACY_LENGTH * 0.2;
const IMPACT = 0.45;

interface Flight {
  start: number;
  x: number;
  z: number;
  cube: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>;
  ripple: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
}

const FLIGHT_SPOTS: readonly [number, number, number][] = [
  [0.3, -1.6, 0.6],
  [0.38, 1.8, -0.9],
  [0.45, -0.4, 1.1],
  [0.5, 2.6, 0.8],
  [0.56, -2.7, -0.7],
  [0.62, 0.9, -1.4],
  [0.68, -1.2, -0.2],
];

function glassPanel(width: number, height: number) {
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.1,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
}

function createWalls() {
  const walls = new THREE.Group();
  const front = glassPanel(CASE_WIDTH, 1);
  front.position.set(0, 0.5, CASE_DEPTH / 2);
  const back = glassPanel(CASE_WIDTH, 1);
  back.position.set(0, 0.5, -CASE_DEPTH / 2);
  const left = glassPanel(CASE_DEPTH, 1);
  left.rotation.y = Math.PI / 2;
  left.position.set(-CASE_WIDTH / 2, 0.5, 0);
  const right = glassPanel(CASE_DEPTH, 1);
  right.rotation.y = Math.PI / 2;
  right.position.set(CASE_WIDTH / 2, 0.5, 0);
  walls.add(front, back, left, right);
  return { walls, materials: [front, back, left, right].map((wall) => wall.material) };
}

function createFrame() {
  const material = new THREE.MeshStandardMaterial({ color: 0xb9674e, roughness: 0.4, transparent: true, opacity: 0 });
  const bar = (width: number, height: number, depth: number, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    return mesh;
  };
  const ring = (y: number) => {
    const group = new THREE.Group();
    group.add(
      bar(CASE_WIDTH, FRAME, FRAME, 0, y, CASE_DEPTH / 2),
      bar(CASE_WIDTH, FRAME, FRAME, 0, y, -CASE_DEPTH / 2),
      bar(FRAME, FRAME, CASE_DEPTH, CASE_WIDTH / 2, y, 0),
      bar(FRAME, FRAME, CASE_DEPTH, -CASE_WIDTH / 2, y, 0),
    );
    return group;
  };
  const posts = new THREE.Group();
  for (const x of [-1, 1]) for (const z of [-1, 1]) posts.add(bar(FRAME, 1, FRAME, (x * CASE_WIDTH) / 2, 0.5, (z * CASE_DEPTH) / 2));
  return { base: ring(FRAME / 2), top: ring(0), posts, material };
}

function createFlight([start, x, z]: readonly [number, number, number], i: number): Flight {
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.22, 0.22),
    new THREE.MeshStandardMaterial({ color: CHAT_COLORS[i % CHAT_COLORS.length], roughness: 0.6, transparent: true }),
  );
  cube.castShadow = true;
  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.16, 0.22, 40),
    new THREE.MeshBasicMaterial({ color: 0xb9674e, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  ripple.rotation.x = -Math.PI / 2;
  return { start: at(start), x, z, cube, ripple };
}

function caseHeight(p: number) {
  const risen = easeOut(progress(p, ...RISE));
  const sunk = easeInOut(progress(p, ...SINK));
  return CASE_HEIGHT * risen * (1 - sunk);
}

function flyAndBounce(flight: Flight, p: number, lidY: number) {
  const t = progress(p, flight.start, flight.start + FLIGHT_LENGTH);
  const flying = t > 0 && t < 1;
  flight.cube.visible = flying;
  const restY = PLATE_HEIGHT + 0.45;
  const ceilingY = lidY - 0.12;
  const y =
    t < IMPACT
      ? lerp(restY, ceilingY, Math.pow(t / IMPACT, 1.6))
      : lerp(ceilingY, restY, easeInOut((t - IMPACT) / (1 - IMPACT)));
  flight.cube.position.set(flight.x, y, flight.z);
  flight.cube.rotation.set(t * 4, t * 3, 0);
  flight.cube.material.opacity = Math.min(1, t * 8, (1 - t) * 5);

  const ring = progress(t, IMPACT, IMPACT + 0.35);
  flight.ripple.visible = ring > 0 && ring < 1;
  flight.ripple.position.set(flight.x, lidY - 0.01, flight.z);
  flight.ripple.scale.setScalar(1 + ring * 4);
  flight.ripple.material.opacity = (1 - ring) * 0.9;
}

export function createGlassCase(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);

  const { walls, materials: wallMaterials } = createWalls();
  const frame = createFrame();
  const lid = glassPanel(CASE_WIDTH, CASE_DEPTH);
  lid.rotation.x = -Math.PI / 2;
  const flights = FLIGHT_SPOTS.map(createFlight);
  group.add(walls, frame.base, frame.top, frame.posts, lid, ...flights.flatMap((flight) => [flight.cube, flight.ripple]));

  function update(p: number) {
    const height = caseHeight(p);
    const fadeOut = 1 - progress(p, ...SINK);
    group.visible = height > 0.001;
    if (!group.visible) return;

    walls.scale.y = height;
    frame.posts.scale.y = height;
    frame.top.position.y = height;
    lid.position.y = height;
    const standing = height / CASE_HEIGHT;
    wallMaterials.forEach((material) => (material.opacity = WALL_OPACITY * Math.min(1, standing * 3)));
    lid.material.opacity = LID_OPACITY * standing;
    frame.material.opacity = FRAME_OPACITY * fadeOut;
    flights.forEach((flight) => flyAndBounce(flight, p, height));
  }

  return { update };
}
