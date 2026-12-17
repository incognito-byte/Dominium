import "@fontsource/inter-tight/latin-400.css";
import "@fontsource/inter-tight/latin-500.css";
import "@fontsource/inter-tight/latin-600.css";
import "@fontsource/inter-tight/latin-700.css";
import "./styles.css";
import { setUpDownloadButtons } from "./download/download-buttons";

void setUpDownloadButtons();
void import("./scene/start-story").then(({ startStory }) => startStory());
