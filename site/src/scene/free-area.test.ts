import { describe, expect, it } from "vitest";
import { freeArea } from "./free-area";

const TEXT_GAP = 32;

describe("freeArea", () => {
  it("gives the scene the space right of a short text block that sits low in a side layout", () => {
    const text = { left: 64, top: 558, right: 684, bottom: 731 };
    const page = { width: 1775, height: 1226, headerBottom: 76, footerTop: 1180 };
    expect(freeArea("side", text, page)).toEqual({ left: 684 + TEXT_GAP, top: 76, right: 1775, bottom: 1180 });
  });

  it("gives the scene the space above a tall text block that starts high in a stacked layout", () => {
    const text = { left: 16, top: 254, right: 359, bottom: 595 };
    const page = { width: 360, height: 667, headerBottom: 76, footerTop: 611 };
    expect(freeArea("stacked", text, page)).toEqual({ left: 0, top: 76, right: 360, bottom: 254 });
  });
});
