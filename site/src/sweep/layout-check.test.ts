import { describe, expect, it } from "vitest";
import { chapterProblems, type ChapterOnPage, type PageBox } from "./layout-check";

const page: PageBox = { layout: "side", width: 1000, height: 600, headerBottom: 60, footerTop: 560 };
const textOnTheLeft = { left: 40, top: 200, right: 400, bottom: 400 };
const sceneOnTheRight = { left: 480, top: 120, right: 940, bottom: 500 };
const chapter = (changes: Partial<ChapterOnPage> = {}): ChapterOnPage => ({
  text: textOnTheLeft,
  widestWordRight: 400,
  scenes: [sceneOnTheRight, sceneOnTheRight, sceneOnTheRight],
  ...changes,
});

describe("chapterProblems", () => {
  it("finds nothing wrong when the text and the scene each have their own space", () => {
    expect(chapterProblems(chapter(), page)).toEqual([]);
  });

  it("reports text that runs under the header or over the footer", () => {
    const tall = { ...textOnTheLeft, top: 40, bottom: 580 };
    expect(chapterProblems(chapter({ text: tall }), page)).toEqual(["text starts 20px under the header", "text ends 20px over the footer"]);
  });

  it("reports a heading word that is cut off at the right edge", () => {
    expect(chapterProblems(chapter({ widestWordRight: 1012 }), page)).toEqual(["a heading word is cut off by 12px"]);
  });

  it("reports a scene that sits on the text once the chapter has settled", () => {
    const onText = { left: 40, top: 200, right: 400, bottom: 500 };
    expect(chapterProblems(chapter({ scenes: [sceneOnTheRight, onText, sceneOnTheRight] }), page)).toEqual(["scene covers 100% of the text (middle)"]);
  });

  it("reports a scene that is mostly off screen", () => {
    const offRight = { left: 950, top: 120, right: 1950, bottom: 500 };
    expect(chapterProblems(chapter({ scenes: [sceneOnTheRight, sceneOnTheRight, offRight] }), page)).toEqual(["only 5% of the scene is on screen (late)"]);
  });

  it("reports a scene too small to read", () => {
    const speck = { left: 700, top: 300, right: 760, bottom: 340 };
    expect(chapterProblems(chapter({ scenes: [speck, sceneOnTheRight, sceneOnTheRight] }), page)).toEqual(["scene fills only 0.4% of the screen (early)"]);
  });

  it("reports a stacked chapter that leaves almost no room above the text", () => {
    const stacked: PageBox = { ...page, layout: "stacked" };
    const highText = { left: 40, top: 140, right: 960, bottom: 500 };
    const inTheBand = { left: 300, top: 65, right: 700, bottom: 135 };
    expect(chapterProblems(chapter({ text: highText, widestWordRight: 900, scenes: [inTheBand, inTheBand, inTheBand] }), stacked)).toEqual([
      "only 80px of room for the scene above the text",
    ]);
  });
});
