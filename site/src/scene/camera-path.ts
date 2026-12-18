import * as THREE from "three";
import type { StoryLayout } from "../story/layout";
import { clamp, easeInOut } from "../story/timeline";

type Triple = [number, number, number];

interface Shot {
  p: number;
  position: Triple;
  look: Triple;
}

const PULL_BACK = 1.45;
const PULL_BACK_RANGE = [0.2426, 0.939] as const;

const KEYFRAMES: Shot[] = [
  { p: 0, position: [0.05, 9.2, 3.3], look: [0, 0.1, 0.4] },
  { p: 0.0184, position: [0.1, 13.3, 4.9], look: [0, 0.1, 0.4] },
  { p: 0.045, position: [4.8, 10.5, 15.5], look: [0, 3.4, 0.2] },
  { p: 0.0735, position: [4.5, 8.2, 15.5], look: [0, 2.8, 0.2] },
  { p: 0.1471, position: [6.5, 5.8, 11], look: [0, 1.3, 0] },
  { p: 0.2059, position: [7, 7.2, 10], look: [0, 1, 0] },
  { p: 0.2721, position: [6.5, 10, 9.5], look: [0.2, 0.2, 0] },
  { p: 0.3493, position: [6.6, 6.4, 10.6], look: [-0.3, 0.7, 0] },
  { p: 0.386, position: [6.2, 6.8, 11], look: [-0.3, 0.7, 0] },
  { p: 0.4037, position: [5.5, 9.5, 9.5], look: [0.6, 0.3, 0.2] },
  { p: 0.4287, position: [4.6, 7.4, 10], look: [-0.4, 1, -2] },
  { p: 0.4838, position: [4.3, 7.2, 9.7], look: [-0.4, 1, -2] },
  { p: 0.5176, position: [5.5, 9.5, 9.5], look: [0.8, 0.3, 0.2] },
  { p: 0.5559, position: [2.5, 10, 13], look: [0, 0.3, 2] },
  { p: 0.6221, position: [2.5, 10, 13], look: [0, 0.3, 2] },
  { p: 0.6838, position: [-5, 8.5, 9.5], look: [-0.4, 0.6, 0.4] },
  { p: 0.7662, position: [-3, 10, 8.5], look: [0.4, 0.3, 0.3] },
  { p: 0.8184, position: [4, 8.5, 7.5], look: [0.8, 0.3, -1.5] },
  { p: 0.8846, position: [3.2, 9, 8], look: [0.8, 0.3, -1.5] },
  { p: 0.939, position: [5, 11, 11], look: [0, 2, 0] },
  { p: 0.9757, position: [1, 4, 13], look: [0, 2.2, 0] },
  { p: 1, position: [0, 2.6, 12], look: [0, 2.3, 0] },
];

const STACKED_WEB_SHOT: Pick<Shot, "position" | "look"> = { position: [4, 9, 10.5], look: [0.8, 0.3, 1] };
const STACKED_WEB_SHOT_AT = [0.8184, 0.8846];

function pulledBack(scaleAt: (p: number) => number, frames: Shot[] = KEYFRAMES): Shot[] {
  return frames.map((shot) => {
    const scale = scaleAt(shot.p);
    return { ...shot, position: shot.position.map((v, i) => shot.look[i] + (v - shot.look[i]) * scale) as Triple };
  });
}

const inPullBackRange = (p: number) => p >= PULL_BACK_RANGE[0] && p <= PULL_BACK_RANGE[1];

export const SHOTS = pulledBack((p) => (inPullBackRange(p) ? PULL_BACK : 1));

const STACKED_HERO_PULL_BACK = 0.84;
const STACKED_PULL_BACK = 1.3;
const STACKED_HERO_END = 0.0221;

const STACKED_OPENING_PULL_BACK = 1.05;

// In the stacked layout the opening shot is angled so the app window fills more of the space above the headline.
const STACKED_OPENING_SHOT: Pick<Shot, "position"> = { position: [1.5, 9, 3.8] };

const STACKED_KEYFRAMES = KEYFRAMES.map((shot) => {
  if (shot.p === 0) return { ...shot, ...STACKED_OPENING_SHOT };
  return STACKED_WEB_SHOT_AT.includes(shot.p) ? { ...shot, ...STACKED_WEB_SHOT } : shot;
});

export const STACKED_SHOTS = pulledBack((p) => {
  if (p === 0) return STACKED_HERO_PULL_BACK * STACKED_OPENING_PULL_BACK;
  if (p <= STACKED_HERO_END) return STACKED_HERO_PULL_BACK;
  return inPullBackRange(p) ? STACKED_PULL_BACK : 1;
}, STACKED_KEYFRAMES);

const HERO_LIFT_WHEN_TEXT_STARTS_HIGH = 1.5;
const HERO_TEXT_HIGH = 0.4;
const HERO_LIFT_PER_SCREEN = 16;
const STACKED_HERO_SHIFT = -0.2;
const HERO_LEAVE = [0.0184, 0.045] as const;

function heroWeight(p: number) {
  return 1 - easeInOut(clamp((p - HERO_LEAVE[0]) / (HERO_LEAVE[1] - HERO_LEAVE[0]), 0, 1));
}

const HERO_PULL_BACK_PER_LIFT = 0.3;

function heroRoom(heroTextTop: number) {
  const lift = HERO_LIFT_WHEN_TEXT_STARTS_HIGH - HERO_LIFT_PER_SCREEN * (heroTextTop - HERO_TEXT_HIGH);
  return { drop: Math.max(0, -lift), pullBack: 1 + Math.max(0, lift) * HERO_PULL_BACK_PER_LIFT };
}

const scratch = new THREE.Vector3();

const NARROW = 1.1;

export interface Framing {
  layout: StoryLayout;
  aspect: number;
  heroTextTop: number;
}

export function cameraPose(p: number, { layout, aspect, heroTextTop }: Framing, position: THREE.Vector3, look: THREE.Vector3) {
  const shots = layout === "stacked" ? STACKED_SHOTS : SHOTS;
  let i = 0;
  while (i < shots.length - 2 && p > shots[i + 1].p) i++;
  const from = shots[i];
  const to = shots[i + 1];
  const t = easeInOut((p - from.p) / (to.p - from.p));
  look.set(...from.look).lerp(scratch.set(...to.look), t);
  position.set(...from.position).lerp(scratch.set(...to.position), t);
  const narrowScale = aspect < NARROW ? 1 + (NARROW - aspect) * 0.5 : 1;
  position.sub(look).multiplyScalar(narrowScale).add(look);
  if (layout === "stacked") {
    const weight = heroWeight(p);
    const { drop, pullBack } = heroRoom(heroTextTop);
    position.sub(look).multiplyScalar(1 + (pullBack - 1) * weight).add(look);
    const offset = scratch.set(STACKED_HERO_SHIFT, drop, 0).multiplyScalar(weight);
    position.add(offset);
    look.add(offset);
  }
}
