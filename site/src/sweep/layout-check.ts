import type { Rect } from "../scene/free-area";
import type { StoryLayout } from "../story/layout";

export interface PageBox {
  layout: StoryLayout;
  width: number;
  height: number;
  headerBottom: number;
  footerTop: number;
}

export interface ChapterOnPage {
  text: Rect;
  widestWordRight: number;
  scenes: [early: Rect, middle: Rect, late: Rect];
}

const MOMENTS = ["early", "middle", "late"] as const;
const SMALLEST_ROOM_ABOVE_TEXT = 110;
const SMALLEST_SCREEN_SHARE = 0.025;
const SMALLEST_VISIBLE_SHARE = 0.3;
const LARGEST_TEXT_COVER = 0.08;

const area = (rect: Rect) => Math.max(0, rect.right - rect.left) * Math.max(0, rect.bottom - rect.top);
const overlap = (a: Rect, b: Rect): Rect => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
});
const percent = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;

function textProblems({ text, widestWordRight }: ChapterOnPage, page: PageBox) {
  const problems: string[] = [];
  if (text.top < page.headerBottom) problems.push(`text starts ${Math.round(page.headerBottom - text.top)}px under the header`);
  if (text.bottom > page.footerTop) problems.push(`text ends ${Math.round(text.bottom - page.footerTop)}px over the footer`);
  if (widestWordRight > page.width) problems.push(`a heading word is cut off by ${Math.round(widestWordRight - page.width)}px`);
  const roomAbove = text.top - page.headerBottom;
  if (page.layout === "stacked" && roomAbove >= 0 && roomAbove < SMALLEST_ROOM_ABOVE_TEXT) {
    problems.push(`only ${Math.round(roomAbove)}px of room for the scene above the text`);
  }
  return problems;
}

function sceneProblems(scene: Rect, moment: (typeof MOMENTS)[number], text: Rect, page: PageBox) {
  const screen: Rect = { left: 0, top: 0, right: page.width, bottom: page.height };
  const visible = area(overlap(scene, screen));
  const screenShare = visible / area(screen);
  const visibleShare = visible / Math.max(1, area(scene));
  const textCover = area(overlap(scene, text)) / Math.max(1, area(text));
  const problems: string[] = [];
  if (visibleShare < SMALLEST_VISIBLE_SHARE) problems.push(`only ${percent(visibleShare)} of the scene is on screen (${moment})`);
  else if (screenShare < SMALLEST_SCREEN_SHARE) problems.push(`scene fills only ${percent(screenShare, 1)} of the screen (${moment})`);
  if (moment !== "early" && textCover > LARGEST_TEXT_COVER) problems.push(`scene covers ${percent(textCover)} of the text (${moment})`);
  return problems;
}

export function chapterProblems(chapter: ChapterOnPage, page: PageBox): string[] {
  return [...textProblems(chapter, page), ...chapter.scenes.flatMap((scene, i) => sceneProblems(scene, MOMENTS[i], chapter.text, page))];
}
