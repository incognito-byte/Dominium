import * as THREE from "three";
import { easeInOut, easeOut, progress } from "../story/timeline";

export const HOPPER_SIZE = 0.42;
const HOP_HEIGHT = 0.8;
const HOP_STRIDE = 2.3;
const AIR_SHARE = 0.7;
const LEAN = 0.25;
const SQUASH = 0.22;

export interface Hopper {
  mesh: THREE.Mesh;
  hopAlong(from: THREE.Vector3, to: THREE.Vector3, t: number, stride?: number): void;
  emerge(at: THREE.Vector3, t: number): void;
  rest(at: THREE.Vector3, sinceLanding: number, time: number): void;
}

export function createHopper(scene: THREE.Scene, color: number, surfaceAt: (x: number, z: number) => number = () => 0): Hopper {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(HOPPER_SIZE, HOPPER_SIZE, HOPPER_SIZE),
    new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05 }),
  );
  mesh.castShadow = true;
  mesh.visible = false;
  scene.add(mesh);

  const axis = new THREE.Vector3();
  const travel = new THREE.Vector3();

  function squashBy(amount: number) {
    mesh.scale.set(1 + amount * 0.5, 1 - amount, 1 + amount * 0.5);
    mesh.position.y -= amount * (HOPPER_SIZE / 2);
  }

  function stayAboveSurface() {
    const bottom = surfaceAt(mesh.position.x, mesh.position.z) + (HOPPER_SIZE / 2) * mesh.scale.y;
    mesh.position.y = Math.max(mesh.position.y, bottom);
  }

  function hopAlong(from: THREE.Vector3, to: THREE.Vector3, t: number, stride = HOP_STRIDE) {
    const count = Math.max(1, Math.ceil(from.distanceTo(to) / stride));
    const along = Math.min(t * count, count - 1e-6);
    const index = Math.floor(along);
    const phase = along - index;
    const air = Math.min(phase / AIR_SHARE, 1);
    const landing = progress(phase, AIR_SHARE, 1);
    mesh.position.lerpVectors(from, to, (index + easeInOut(air)) / count);
    mesh.position.y += Math.sin(Math.PI * air) * HOP_HEIGHT;
    travel.subVectors(to, from).setY(0);
    axis.set(travel.z, 0, -travel.x).normalize();
    mesh.quaternion.setFromAxisAngle(axis, Math.sin(Math.PI * air) * LEAN);
    mesh.scale.setScalar(1);
    squashBy(Math.sin(Math.PI * landing) * SQUASH - Math.sin(Math.PI * air) * SQUASH * 0.4);
    stayAboveSurface();
  }

  function emerge(at: THREE.Vector3, t: number) {
    const rise = easeOut(progress(t, 0, 0.6));
    const settle = progress(t, 0.6, 1);
    mesh.quaternion.identity();
    mesh.position.copy(at);
    mesh.position.y -= (1 - rise) * HOPPER_SIZE;
    mesh.scale.setScalar(Math.max(rise, 0.001));
    squashBy(Math.sin(Math.PI * settle) * SQUASH);
  }

  function rest(at: THREE.Vector3, sinceLanding: number, time: number) {
    mesh.position.copy(at);
    mesh.quaternion.identity();
    mesh.scale.setScalar(1);
    squashBy(Math.sin(time * 3) * 0.025 - Math.sin(time * 6) * 0.01);
    mesh.rotation.y = Math.sin(time * 2.2) * 0.12 * Math.min(1, sinceLanding * 4);
  }

  return { mesh, hopAlong, emerge, rest };
}
