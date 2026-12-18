import { describe, expect, it } from "vitest";
import { addedMoves, moves } from "./motion";

describe("moves", () => {
  it("reports one move for a steady rise", () => {
    expect(moves([0, 10, 20, 30, 40], 5)).toEqual([{ from: 0, to: 1, change: 40 }]);
  });

  it("ignores wiggles smaller than the threshold", () => {
    expect(moves([0, 10, 8, 20, 18, 30], 5)).toEqual([{ from: 0, to: 1, change: 30 }]);
  });

  it("reports a there-and-back as two moves that meet at the turn", () => {
    expect(moves([0, 20, 40, 20, 0], 5)).toEqual([
      { from: 0, to: 0.5, change: 40 },
      { from: 0.5, to: 1, change: -40 },
    ]);
  });

  it("reports nothing for a point that stays put", () => {
    expect(moves([7, 8, 7, 6, 7], 5)).toEqual([]);
  });
});

describe("addedMoves", () => {
  const cameraPansRight = [{ from: 0.2, to: 0.6, change: 50 }];

  it("drops a move that follows the camera in the same direction", () => {
    expect(addedMoves(cameraPansRight, [{ from: 0.25, to: 0.65, change: 70 }])).toEqual([]);
  });

  it("keeps a move that goes against the camera", () => {
    const back = { from: 0.3, to: 0.5, change: -20 };
    expect(addedMoves(cameraPansRight, [back])).toEqual([back]);
  });

  it("keeps a move made while the camera is still", () => {
    const later = { from: 0.7, to: 0.9, change: 30 };
    expect(addedMoves(cameraPansRight, [later])).toEqual([later]);
  });
});
