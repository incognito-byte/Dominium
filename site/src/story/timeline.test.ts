import { describe, expect, it } from "vitest";
import { TIMELINE as T } from "./timeline";

describe("window to icon handoff", () => {
  it("shows the icon only while the window is finishing its collapse, so neither one blinks out", () => {
    expect(T.handoff[0]).toBeGreaterThan(T.collapse[0]);
    expect(T.handoff[1]).toBe(T.collapse[1]);
    expect(T.iconUp[0]).toBe(T.handoff[0]);
  });
});
