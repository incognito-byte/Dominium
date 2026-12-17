import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/500.css";
import "@fontsource/inter-tight/600.css";
import "@fontsource/inter-tight/700.css";
import "./styles.css";
import { setUpDownloadButtons } from "./download/download-buttons";

const PHONE_LAYOUT = "(max-width: 760px), (max-height: 500px) and (pointer: coarse)";

const phone = matchMedia(PHONE_LAYOUT);
let storyStarted = false;

function startStoryOnWideScreens() {
  if (storyStarted || phone.matches) return;
  storyStarted = true;
  void import("./scene/start-story").then(({ startStory }) => startStory(() => phone.matches));
}

void setUpDownloadButtons();
startStoryOnWideScreens();
phone.addEventListener("change", startStoryOnWideScreens);
