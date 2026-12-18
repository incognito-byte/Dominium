import * as THREE from "three";
import { COLORS, createSlab, drawText, fillCard, fillDot, setOpacity, type Slab } from "./canvas-slab";
import { PLATE_HEIGHT, surfaceHeightAt } from "./app-window";
import { HOPPER_SIZE, createHopper } from "./hopper";
import { TIMELINE as T, easeInOut, easeOut, lerp, progress } from "../story/timeline";

interface TileState {
  done: boolean;
  active: boolean;
}

const STEPS = ["Read 14 notes", "Group by project", "Find open to-dos", "Draft a summary"];
const TILE_WIDTH = 1.75;
const TILE_DEPTH = 1.05;
const TILE_GAP = 0.35;
const TILE_ROW_Z = 4.4;
const WORKER_COLOR = 0xb9674e;
const EMERGE_SHARE = 0.22;
const FIRST_TRAVEL_SHARE = 0.65;
const TRAVEL_SHARE = 0.4;
const DONE_AT = 0.85;
const HOME = new THREE.Vector3(1.6, PLATE_HEIGHT + 0.2 + HOPPER_SIZE / 2, 0.6);
const SINK = 0.4;

const tileX = (index: number) => (index - (STEPS.length - 1) / 2) * (TILE_WIDTH + TILE_GAP);

function paintTile(index: number) {
  return (c: CanvasRenderingContext2D, width: number, depth: number, state: TileState) => {
    fillCard(c, width, depth, state.done ? "#f5e6de" : "#fbf9f4");
    drawText(c, `Step ${index + 1}`, 0.18, 0.32, 0.13, 600, COLORS.muted);
    drawText(c, STEPS[index], 0.18, 0.62, 0.17, 600, state.done ? COLORS.accentInk : COLORS.ink);
    const x = width - 0.3;
    const y = depth - 0.28;
    if (state.done) {
      fillDot(c, x, y, 0.15, COLORS.accent);
      c.strokeStyle = "#fff";
      c.lineWidth = 0.04;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x - 0.07, y);
      c.lineTo(x - 0.015, y + 0.055);
      c.lineTo(x + 0.08, y - 0.06);
      c.stroke();
    } else {
      c.strokeStyle = state.active ? COLORS.accent : "#d8d0c3";
      c.lineWidth = 0.03;
      c.beginPath();
      c.arc(x, y, 0.13, 0, Math.PI * 2);
      c.stroke();
    }
  };
}

function stepWindow(index: number) {
  const length = (T.agentRun[1] - T.agentRun[0]) / STEPS.length;
  const start = T.agentRun[0] + index * length;
  const travel = index === 0 ? FIRST_TRAVEL_SHARE : TRAVEL_SHARE;
  return { start, landed: start + length * travel, end: start + length };
}

export function agentStepAt(p: number) {
  const index = STEPS.findIndex((_, i) => p < stepWindow(i).end);
  return index === -1 ? STEPS.length : index + 1;
}

export const AGENT_STEP_COUNT = STEPS.length;

export function createAgentWorker(scene: THREE.Scene) {
  const tiles: Slab<TileState>[] = STEPS.map((_, index) => {
    const tile = createSlab(TILE_WIDTH, TILE_DEPTH, 0.1, 0.14, paintTile(index), 220);
    tile.mesh.position.set(tileX(index), 0, TILE_ROW_Z);
    scene.add(tile.mesh);
    return tile;
  });

  const { mesh: worker, hopAlong, emerge, rest } = createHopper(scene, WORKER_COLOR, surfaceHeightAt);

  const stops = [HOME, ...STEPS.map((_, i) => new THREE.Vector3(tileX(i), 0.1 + HOPPER_SIZE / 2, TILE_ROW_Z)), HOME];
  function placeWorker(p: number, time: number) {
    if (p >= T.agentReturn[0]) {
      const t = progress(p, ...T.agentReturn);
      if (t < 0.8) hopAlong(stops[STEPS.length], stops[STEPS.length + 1], t / 0.8);
      else emerge(stops[STEPS.length + 1], 1 - progress(t, 0.8, 1));
      return;
    }
    for (let i = 0; i < STEPS.length; i++) {
      const { start, landed, end } = stepWindow(i);
      if (p >= end) continue;
      if (p >= landed) rest(stops[i + 1], progress(p, landed, end), time);
      else if (i > 0) hopAlong(stops[i], stops[i + 1], progress(p, start, landed));
      else {
        const t = progress(p, start, landed);
        if (t < EMERGE_SHARE) emerge(stops[0], t / EMERGE_SHARE);
        else hopAlong(stops[0], stops[1], progress(t, EMERGE_SHARE, 1));
      }
      return;
    }
  }

  function update(p: number, time: number) {
    const shown = easeOut(progress(p, ...T.stepTilesIn)) * (1 - easeInOut(progress(p, ...T.stepTilesOut)));
    tiles.forEach((tile, index) => {
      tile.mesh.visible = shown > 0;
      if (!tile.mesh.visible) return;
      const { landed, end } = stepWindow(index);
      tile.draw({ done: p >= lerp(landed, end, DONE_AT), active: p >= landed && p < end });
      tile.mesh.position.y = -(1 - shown) * SINK;
      setOpacity(tile.mesh.material, shown);
    });
    worker.visible = p >= T.agentRun[0] && p < T.agentReturn[1];
    if (worker.visible) placeWorker(p, time);
  }

  return { worker, update };
}
