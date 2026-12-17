import * as THREE from "three";
import { easeInOut } from "../story/timeline";

type Triple = [number, number, number];

interface Shot {
  p: number;
  position: Triple;
  look: Triple;
}

const PULL_BACK = 1.45;
const PULL_BACK_RANGE = [0.33, 0.9] as const;

const KEYFRAMES: Shot[] = [
  { p: 0, position: [5.6, 9.6, 12], look: [-0.45, 0.1, 0.4] },
  { p: 0.03, position: [5.8, 9.6, 12.5], look: [-0.45, 0.3, 0.4] },
  { p: 0.075, position: [4.8, 10.5, 15.5], look: [0, 3.4, 0.2] },
  { p: 0.098, position: [4.5, 8.2, 15.5], look: [0, 2.8, 0.2] },
  { p: 0.2, position: [6.5, 5.8, 11], look: [0, 1.3, 0] },
  { p: 0.28, position: [7, 7.2, 10], look: [0, 1, 0] },
  { p: 0.37, position: [6.5, 10, 9.5], look: [0.2, 0.2, 0] },
  { p: 0.46, position: [5.5, 9.5, 9.5], look: [0.6, 0.3, 0.2] },
  { p: 0.5, position: [5.5, 7, 9], look: [1.2, 1, -2.2] },
  { p: 0.59, position: [5.2, 6.8, 8.7], look: [1.2, 1, -2.2] },
  { p: 0.645, position: [5.5, 9.5, 9.5], look: [0.8, 0.3, 0.2] },
  { p: 0.7, position: [-5, 8.5, 9.5], look: [-0.4, 0.6, 0.4] },
  { p: 0.835, position: [-3, 10, 8.5], look: [0.4, 0.3, 0.3] },
  { p: 0.9, position: [5, 11, 11], look: [0, 2, 0] },
  { p: 0.96, position: [1, 4, 13], look: [0, 2.2, 0] },
  { p: 1, position: [0, 2.6, 12], look: [0, 2.3, 0] },
];

export const SHOTS: Shot[] = KEYFRAMES.map((shot) => {
  const inRange = shot.p >= PULL_BACK_RANGE[0] && shot.p <= PULL_BACK_RANGE[1];
  const scale = inRange ? PULL_BACK : 1;
  return { ...shot, position: shot.position.map((v, i) => shot.look[i] + (v - shot.look[i]) * scale) as Triple };
});

const scratch = new THREE.Vector3();

export function cameraPose(p: number, aspect: number, position: THREE.Vector3, look: THREE.Vector3) {
  let i = 0;
  while (i < SHOTS.length - 2 && p > SHOTS[i + 1].p) i++;
  const from = SHOTS[i];
  const to = SHOTS[i + 1];
  const t = easeInOut((p - from.p) / (to.p - from.p));
  look.set(...from.look).lerp(scratch.set(...to.look), t);
  position.set(...from.position).lerp(scratch.set(...to.position), t);
  const narrowScale = aspect < 1.1 ? 1 + (1.1 - aspect) * 0.9 : 1;
  position.sub(look).multiplyScalar(narrowScale).add(look);
}
