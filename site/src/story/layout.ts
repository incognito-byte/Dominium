export type StoryLayout = "side" | "stacked";

const WIDEST_STACKED_ASPECT = 4 / 3;

export function storyLayout(width: number, height: number): StoryLayout {
  return width / height <= WIDEST_STACKED_ASPECT ? "stacked" : "side";
}

export function trackStoryLayout(viewport: HTMLElement) {
  let layout: StoryLayout = "side";
  const update = () => {
    layout = storyLayout(viewport.clientWidth, viewport.clientHeight);
    document.documentElement.dataset.layout = layout;
  };
  update();
  addEventListener("resize", update);
  return () => layout;
}
