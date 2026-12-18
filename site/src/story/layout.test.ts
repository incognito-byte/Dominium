import { describe, expect, it } from "vitest";
import { storyLayout } from "./layout";

describe("storyLayout", () => {
  it.each([
    ["a wide desktop window", 1790, 1226],
    ["a laptop", 1440, 900],
    ["a phone held sideways", 844, 390],
    ["a small landscape window", 800, 560],
  ])("puts the text beside the scene on %s", (_, width, height) => {
    expect(storyLayout(width, height)).toBe("side");
  });

  it.each([
    ["a phone", 390, 844],
    ["a short phone", 375, 667],
    ["a tablet held upright", 834, 1194],
    ["a 4:3 tablet held sideways", 1024, 768],
    ["a near-square window", 1000, 950],
  ])("puts the text under the scene on %s", (_, width, height) => {
    expect(storyLayout(width, height)).toBe("stacked");
  });
});
