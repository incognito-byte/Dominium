import type { StoryLayout } from "../story/layout";

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Page {
  width: number;
  height: number;
  headerBottom: number;
  footerTop: number;
}

const TEXT_GAP = 32;

export function freeArea(layout: StoryLayout, text: Rect, page: Page): Rect {
  if (layout === "stacked") return { left: 0, top: page.headerBottom, right: page.width, bottom: text.top };
  return { left: text.right + TEXT_GAP, top: page.headerBottom, right: page.width, bottom: page.footerTop };
}
