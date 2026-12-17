import { describe, expect, it } from "vitest";
import { pageColourAt } from "./page-edge-colour";

describe("pageColourAt", () => {
  it("matches the page background's colour stops", () => {
    expect(pageColourAt(0)).toBe("#f3f0eb");
    expect(pageColourAt(0.5)).toBe("#e7e4de");
    expect(pageColourAt(1)).toBe("#d6d1c8");
  });

  it("blends between stops", () => {
    expect(pageColourAt(0.75)).toBe("#dfdbd3");
  });

  it("clamps outside the page", () => {
    expect(pageColourAt(-1)).toBe("#f3f0eb");
    expect(pageColourAt(2)).toBe("#d6d1c8");
  });
});
