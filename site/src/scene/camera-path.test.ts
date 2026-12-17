import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { cameraPose } from "./camera-path";
import { TIMELINE, liftY } from "../story/timeline";

describe("cameraPose", () => {
  it("never lets the app sink while it lifts toward the cloud", () => {
    const position = new THREE.Vector3();
    const look = new THREE.Vector3();
    let previous = -Infinity;
    for (let p = 0; p <= TIMELINE.lift[1]; p += 0.001) {
      cameraPose(p, 1.6, position, look);
      const heightAboveView = liftY(p) - look.y;
      expect(heightAboveView).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = heightAboveView;
    }
  });
});
