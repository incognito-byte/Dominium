import * as THREE from "three";
import { COLORS, createSlab, drawText, fillCard, fillDot, setOpacity, type Slab } from "./canvas-slab";
import { PLATE_HEIGHT, surfaceHeightAt } from "./app-window";
import { HOPPER_SIZE, createHopper } from "./hopper";
import { TIMELINE as T, easeInOut, easeOut, lerp, progress, type Span } from "../story/timeline";

type Leg =
  | { kind: "emerge"; share: number }
  | { kind: "hop"; share: number; from: number; to: number; stride?: number }
  | { kind: "rest"; share: number; at: number };

const SOURCES = ["Lisbon forecast", "Weekend weather", "City events"];
const FETCHER_COLOR = 0x7d8ea3;
const SOURCE_INK = "#4f6075";
const CARD_WIDTH = 1.7;
const CARD_DEPTH = 1.0;
const CARD_GAP = 0.45;
const BACK_ROW = { x: -1.35, z: -4.4 };
const FRONT_ROW = { x: -(CARD_WIDTH + CARD_GAP), z: 4.4 };
const SINK = 0.4;
const CARRIED_SCALE = 0.3;
const STACK_STEP = 0.05;
const PICK_SHARE = 0.5;
const LOADED_STRIDE = 2.6;
const HOME_AT = { x: 2.6, z: -1.2 };
const HOME = new THREE.Vector3(HOME_AT.x, surfaceHeightAt(HOME_AT.x, HOME_AT.z) + 0.02 + HOPPER_SIZE / 2, HOME_AT.z);
const SOURCE_SLOT = new THREE.Vector3(1.4, PLATE_HEIGHT + 0.36, -0.6);
const FAN_LIFT = 0.8;
const FAN_TILT = 0.6;
const FAN_STAGGER = 0.12;
const SLOTTED_SCALE = 0.12;
const STACK_TOP = HOME.y + HOPPER_SIZE / 2 + 0.02;

const fannedSpot = (index: number) => new THREE.Vector3(-1.0 + index * 1.9, 2.2 + index * 0.12, 1.0 - index * 0.15);

const cardSpotIn = (row: { x: number; z: number }, index: number) => new THREE.Vector3(row.x + index * (CARD_WIDTH + CARD_GAP), 0, row.z);

const LEGS: Leg[] = [
  { kind: "emerge", share: 0.06 },
  { kind: "hop", share: 0.22, from: -1, to: 0 },
  { kind: "rest", share: 0.08, at: 0 },
  { kind: "hop", share: 0.12, from: 0, to: 1 },
  { kind: "rest", share: 0.08, at: 1 },
  { kind: "hop", share: 0.12, from: 1, to: 2 },
  { kind: "rest", share: 0.08, at: 2 },
  { kind: "hop", share: 0.24, from: 2, to: -1, stride: LOADED_STRIDE },
];

function legSpans(): Span[] {
  const [start, end]: Span = T.fetch;
  let at: number = start;
  return LEGS.map((leg) => {
    const span: Span = [at, at + leg.share * (end - start)];
    at = span[1];
    return span;
  });
}

const SPANS = legSpans();
const PICK_LENGTH = (SPANS[2][1] - SPANS[2][0]) * PICK_SHARE;
const PICKED_AT = LEGS.flatMap((leg, index) => (leg.kind === "rest" ? [SPANS[index][0]] : []));

export const SOURCE_COUNT = SOURCES.length;
export const sourcesFound = (p: number) => PICKED_AT.filter((at) => p >= at).length;

function paintSource(index: number) {
  return (c: CanvasRenderingContext2D, width: number) => {
    fillCard(c, width, CARD_DEPTH);
    fillDot(c, 0.3, 0.3, 0.1, SOURCE_INK);
    drawText(c, `Source ${index + 1}`, 0.48, 0.35, 0.13, 600, COLORS.muted);
    drawText(c, SOURCES[index], 0.2, 0.68, 0.17, 600, COLORS.ink);
  };
}

export function createWebFetch(scene: THREE.Scene, frontRow: () => boolean) {
  const cards: Slab<null>[] = SOURCES.map((_, index) => {
    const card = createSlab(CARD_WIDTH, CARD_DEPTH, 0.08, 0.12, paintSource(index), 220);
    card.draw(null);
    card.mesh.visible = false;
    scene.add(card.mesh);
    return card;
  });
  const fetcher = createHopper(scene, FETCHER_COLOR, surfaceHeightAt);
  const cardSpot = (index: number) => cardSpotIn(frontRow() ? FRONT_ROW : BACK_ROW, index);
  const stop = (index: number) => (index < 0 ? HOME : cardSpot(index).setY(0.08 + HOPPER_SIZE / 2));
  const slot = new THREE.Vector3();

  function placeFetcher(p: number, time: number) {
    if (p >= T.sourcesFan[0]) {
      fetcher.emerge(HOME, 1 - progress(p, ...T.sourcesFan));
      return;
    }
    const index = Math.max(0, SPANS.findIndex(([, end]) => p < end));
    const leg = LEGS[index];
    const t = progress(p, ...SPANS[index]);
    if (leg.kind === "emerge") fetcher.emerge(HOME, t);
    else if (leg.kind === "hop") fetcher.hopAlong(stop(leg.from), stop(leg.to), t, leg.stride);
    else fetcher.rest(stop(leg.at), t, time);
  }

  function placeCard(card: Slab<null>, index: number, p: number, risen: number) {
    const mesh = card.mesh;
    const pickedAt = PICKED_AT[index];
    const pick = easeInOut(progress(p, pickedAt, pickedAt + PICK_LENGTH));
    const fanStart = index * FAN_STAGGER;
    const fan = easeInOut(progress(progress(p, ...T.sourcesFan), fanStart, fanStart + 1 - FAN_STAGGER * (SOURCE_COUNT - 1)));
    const slotIn = easeInOut(progress(p, ...T.sourcesSlot));

    if (fan > 0) {
      slot.copy(HOME).setY(STACK_TOP + index * STACK_STEP);
      mesh.position.lerpVectors(slot, fannedSpot(index), fan);
      mesh.position.y += Math.sin(Math.PI * fan) * FAN_LIFT;
    } else {
      slot.copy(fetcher.mesh.position);
      slot.y += HOPPER_SIZE / 2 + 0.02 + index * STACK_STEP;
      mesh.position.copy(cardSpot(index)).setY(-(1 - risen) * SINK);
      mesh.position.lerp(slot, pick);
    }
    mesh.position.lerp(SOURCE_SLOT, slotIn);

    if (fan > 0) mesh.rotation.set(FAN_TILT * fan * (1 - slotIn), (index - 1) * 0.15 * fan * (1 - slotIn), 0);
    else mesh.quaternion.identity().slerp(fetcher.mesh.quaternion, pick);

    const carried = lerp(1, CARRIED_SCALE, pick);
    mesh.scale.setScalar(lerp(lerp(carried, 1, fan), SLOTTED_SCALE, slotIn));
    setOpacity(mesh.material, risen * (1 - easeOut(progress(slotIn, 0.7, 1))));
  }

  function update(p: number, time: number) {
    const active = p >= T.fetch[0] && p < T.sourcesSlot[1];
    fetcher.mesh.visible = active;
    cards.forEach((card) => (card.mesh.visible = active));
    if (!active) return;
    placeFetcher(p, time);
    const risen = easeOut(progress(p, ...T.sourcesIn));
    cards.forEach((card, index) => placeCard(card, index, p, risen));
  }

  return { fetcher: fetcher.mesh, update };
}
