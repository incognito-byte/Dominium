import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cameraPose } from "./camera-path";
import { TIMELINE } from "../story/timeline";

const CLOUD_FORMED = 0.045;

const BOX_BUILT = 0.2059;

const FRAMINGS = [
  ["a desktop", { layout: "side", aspect: 1.6, heroTextTop: 0.3 }],
  ["a tall phone", { layout: "stacked", aspect: 0.46, heroTextTop: 0.62 }],
  ["a short phone", { layout: "stacked", aspect: 0.56, heroTextTop: 0.4 }],
  ["a 4:3 tablet held sideways", { layout: "stacked", aspect: 1.33, heroTextTop: 0.55 }],
] as const;

describe("cameraPose", () => {
  it.each(FRAMINGS)("keeps looking downward from the cloud to the finished box on %s", (_, framing) => {
    const position = new THREE.Vector3();
    const look = new THREE.Vector3();
    let previous = Infinity;
    for (let p = CLOUD_FORMED; p <= BOX_BUILT; p += 0.001) {
      cameraPose(p, framing, position, look);
      expect(look.y).toBeLessThanOrEqual(previous + 1e-9);
      previous = look.y;
    }
  });

  it.each(FRAMINGS)("keeps looking upward while the cubes rise into the cloud on %s", (_, framing) => {
    const position = new THREE.Vector3();
    const look = new THREE.Vector3();
    let previous = -Infinity;
    for (let p = TIMELINE.dissolve[0]; p <= CLOUD_FORMED; p += 0.001) {
      cameraPose(p, framing, position, look);
      expect(look.y).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = look.y;
    }
  });
});
