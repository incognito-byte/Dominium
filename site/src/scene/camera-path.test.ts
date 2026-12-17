import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cameraPose } from "./camera-path";
import { TIMELINE, liftY } from "../story/timeline";

describe("cameraPose", () => {
  it.each([
    ["a desktop", { aspect: 1.6, heroTextTop: 0.3 }],
    ["a tall phone", { aspect: 0.46, heroTextTop: 0.62 }],
    ["a short phone", { aspect: 0.56, heroTextTop: 0.4 }],
  ])("never lets the app sink while it lifts toward the cloud on %s", (_, framing) => {
    const position = new THREE.Vector3();
    const look = new THREE.Vector3();
    let previous = -Infinity;
    for (let p = 0; p <= TIMELINE.lift[1]; p += 0.001) {
      cameraPose(p, framing, position, look);
      const heightAboveView = liftY(p) - look.y;
      expect(heightAboveView).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = heightAboveView;
    }
  });
});
