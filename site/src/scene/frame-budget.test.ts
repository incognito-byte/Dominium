import { describe, expect, it } from "vitest";
import { createFrameBudget } from "./frame-budget";

function run(gaps: number[]) {
  const budget = createFrameBudget();
  let now = 0;
  budget.isStruggling(now);
  return gaps.map((gap) => budget.isStruggling((now += gap)));
}

describe("createFrameBudget", () => {
  it("reports struggling after a window of mostly slow frames", () => {
    const results = run(Array(60).fill(40));
    expect(results.slice(0, 59).some(Boolean)).toBe(false);
    expect(results[59]).toBe(true);
  });

  it("stays quiet when most frames are on time", () => {
    expect(run([...Array(40).fill(16), ...Array(20).fill(40)]).some(Boolean)).toBe(false);
  });

  it("ignores long pauses such as a hidden tab", () => {
    expect(run(Array(120).fill(1000)).some(Boolean)).toBe(false);
  });
});
