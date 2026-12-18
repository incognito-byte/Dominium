import * as THREE from "three";
import { COLORS, FONT, createSlab, drawMark, drawText, fillCard, fillDot, roundRect, setOpacity, type Paint, type Slab } from "./canvas-slab";
import { CONVERSATIONS, HERO_ANSWER_SHOWN, type Topic } from "../story/sample-chat";
import { TIMELINE as T, easeInOut, easeOut, lerp, progress, type Span } from "../story/timeline";
import type { SurfaceLayer } from "./particles";

export const PLATE_WIDTH = 8.4;
export const PLATE_DEPTH = 5.4;
export const PLATE_HEIGHT = 0.18;

interface ChatState {
  topic: Topic;
  online: boolean;
}
interface HeaderState extends ChatState {
  badgeShown: boolean;
}
interface BubbleState {
  topic: Topic;
  shown: number;
}
interface ReplyState {
  topic: Topic;
  shown: number;
  writing: boolean;
}
interface ComposerState {
  attachment: boolean;
  draft: string;
}

const OTHER_CHATS = ["Lisbon trip", "Weekly notes", "Cover letter"];

interface Panel<S> extends Slab<S> {
  x: number;
  z: number;
  lift: number;
}

interface WrappedLine {
  text: string;
  start: number;
}

const wrapCache = new Map<string, WrappedLine[]>();

function wrapLines(c: CanvasRenderingContext2D, text: string, maxWidth: number): WrappedLine[] {
  const cached = wrapCache.get(text);
  if (cached) return cached;
  const lines: WrappedLine[] = [];
  let index = 0;
  for (const paragraph of text.split("\n")) {
    if (!paragraph) {
      lines.push({ text: "", start: index });
      index += 1;
      continue;
    }
    let line = "";
    let start = index;
    for (const word of paragraph.split(" ")) {
      const candidate = line ? `${line} ${word}` : word;
      if (c.measureText(candidate).width > maxWidth && line) {
        lines.push({ text: line, start });
        start += line.length + 1;
        line = word;
      } else {
        line = candidate;
      }
    }
    lines.push({ text: line, start });
    index += paragraph.length + 1;
  }
  wrapCache.set(text, lines);
  return lines;
}

const paintPlate: Paint<object> = (c, width, depth) => {
  fillCard(c, width, depth, "#e4ddd0");
  ["#e46b5a", "#e9b44c", "#6cbf62"].forEach((color, i) => fillDot(c, 0.28 + i * 0.17, 0.24, 0.055, color));
  c.fillStyle = "#e9e3d8";
  for (let x = 0.4; x < width; x += 0.3) for (let y = 0.5; y < depth; y += 0.3) c.fillRect(x, y, 0.018, 0.018);
};

const paintSidebar: Paint<ChatState> = (c, width, depth, state) => {
  fillCard(c, width, depth, "#ede7dc");
  drawMark(c, 0.25, 0.32, 0.17, COLORS.ink);
  drawText(c, "Dominium", 0.4, 0.38, 0.19, 700);
  ["New chat", "Models", "Agents", "Sessions"].forEach((name, i) => {
    const selected = name === "Agents" && state.topic === "agent";
    if (selected) {
      c.fillStyle = COLORS.soft;
      roundRect(c, 0.12, 0.6 + i * 0.3, width - 0.24, 0.3, 0.07);
      c.fill();
    }
    drawText(c, name, 0.24, 0.82 + i * 0.3, 0.15, selected ? 600 : 500, selected ? COLORS.accentInk : COLORS.ink);
  });
  drawText(c, "Chats", 0.24, 2.12, 0.12, 600, COLORS.muted);
  const title = CONVERSATIONS[state.topic].title;
  const chats = [title, ...OTHER_CHATS.filter((name) => name !== title)].slice(0, 3);
  chats.forEach((name, i) => {
    if (i === 0) {
      c.fillStyle = COLORS.soft;
      roundRect(c, 0.12, 2.24, width - 0.24, 0.3, 0.07);
      c.fill();
    }
    drawText(c, name, 0.24, 2.44 + i * 0.32, 0.145, i ? 400 : 600, i ? COLORS.ink : COLORS.accentInk);
  });
  fillDot(c, 0.26, depth - 0.3, 0.05, state.online ? COLORS.good : COLORS.accent);
  drawText(c, state.online ? "Running on this computer" : "Offline · running here", 0.38, depth - 0.26, 0.12, 500, COLORS.muted);
};

const paintHeader: Paint<HeaderState> = (c, width, depth, state) => {
  fillCard(c, width, depth);
  const { title, badge } = CONVERSATIONS[state.topic];
  drawText(c, title, 0.24, 0.35, 0.18, 600);
  if (badge && state.badgeShown) {
    c.font = `600 0.14px ${FONT}`;
    const pill = c.measureText(badge).width + 0.4;
    c.fillStyle = COLORS.soft;
    roundRect(c, width - 0.2 - pill, 0.1, pill, 0.35, 0.17);
    c.fill();
    drawText(c, badge, width - 0.2 - pill / 2, 0.33, 0.14, 600, COLORS.accentInk, "center");
  } else if (state.online) {
    c.fillStyle = "#e7efe8";
    roundRect(c, width - 1.4, 0.1, 1.2, 0.35, 0.17);
    c.fill();
    drawText(c, "Online", width - 0.8, 0.33, 0.14, 600, COLORS.good, "center");
  } else {
    c.fillStyle = COLORS.soft;
    roundRect(c, width - 2.05, 0.1, 1.85, 0.35, 0.17);
    c.fill();
    drawText(c, "No internet needed", width - 1.12, 0.33, 0.14, 600, COLORS.accentInk, "center");
  }
};

const paintBubble: Paint<BubbleState> = (c, width, depth, state) => {
  fillCard(c, width, depth, "#ece4d8");
  drawText(c, CONVERSATIONS[state.topic].question.slice(0, state.shown), width - 0.22, 0.35, 0.16, 500, COLORS.ink, "right");
};

const VISIBLE_REPLY_LINES = 10;

const paintReply: Paint<ReplyState> = (c, width, depth, state) => {
  fillCard(c, width, depth);
  fillDot(c, 0.28, 0.3, 0.08, COLORS.accent);
  drawText(c, "Auto · Everyday", 0.44, 0.35, 0.13, 600, COLORS.muted);
  c.font = `400 0.165px ${FONT}`;
  const lines = wrapLines(c, CONVERSATIONS[state.topic].answer, width - 0.5);
  const shown: string[] = [];
  for (const line of lines) {
    if (line.start > state.shown) break;
    shown.push(line.text.slice(0, Math.max(0, state.shown - line.start)));
  }
  let y = 0.7;
  let caret: [number, number] | undefined;
  c.fillStyle = COLORS.ink;
  for (const line of shown.slice(-VISIBLE_REPLY_LINES)) {
    c.fillText(line, 0.28, y);
    caret = [0.28 + c.measureText(line).width, y];
    y += line ? 0.21 : 0.1;
  }
  if (state.writing && caret) fillDot(c, caret[0] + 0.08, caret[1] - 0.05, 0.045, COLORS.accent);
};

const paintComposer: Paint<ComposerState> = (c, width, depth, state) => {
  fillCard(c, width, depth);
  drawText(c, "+", 0.22, 0.47, 0.3, 300, COLORS.muted);
  let x = 0.6;
  if (state.attachment) {
    c.fillStyle = COLORS.soft;
    roundRect(c, x, 0.16, 2.05, 0.38, 0.08);
    c.fill();
    c.fillStyle = COLORS.accent;
    roundRect(c, x + 0.08, 0.23, 0.24, 0.24, 0.04);
    c.fill();
    drawText(c, "lease-agreement.pdf", x + 0.42, 0.41, 0.13, 600, COLORS.accentInk);
    x += 2.2;
  }
  const placeholder = state.attachment ? "" : "Ask anything";
  drawText(c, state.draft || placeholder, x, 0.42, 0.16, 400, state.draft ? COLORS.ink : "#a49d92");
  c.fillStyle = "#efe9df";
  roundRect(c, width - 2.05, 0.17, 1.35, 0.36, 0.18);
  c.fill();
  drawText(c, "Auto · Everyday", width - 1.38, 0.4, 0.13, 500, COLORS.muted, "center");
  fillDot(c, width - 0.38, 0.35, 0.17, state.draft ? COLORS.ink : "#d8d0c3");
  c.strokeStyle = "#fff";
  c.lineWidth = 0.03;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(width - 0.38, 0.43);
  c.lineTo(width - 0.38, 0.27);
  c.moveTo(width - 0.45, 0.33);
  c.lineTo(width - 0.38, 0.26);
  c.lineTo(width - 0.31, 0.33);
  c.stroke();
};

const RUNS: Record<Topic, Span> = {
  trip: T.stream1,
  agent: T.agentRun,
  lease: T.stream2,
  web: T.webRun,
};

function topicAt(p: number): Topic {
  if (p >= T.webSearch[0]) return "web";
  if (p >= T.ask2) return "lease";
  if (p >= T.agentAsk) return "agent";
  return "trip";
}

const typedShare = (text: string, share: number) => text.slice(0, Math.round(share * text.length));

function composerAt(p: number): ComposerState {
  const attachment = p >= T.pdfSlot[1] && p < T.ask2;
  return {
    attachment,
    draft: attachment ? typedShare(CONVERSATIONS.lease.question, progress(p, T.pdfSlot[1], T.ask2)) : "",
  };
}

const PANEL_THICKNESS = 0.06;
type PanelSpec = [x: number, z: number, width: number, depth: number, lift: number];
const SIDEBAR: PanelSpec = [-3.05, 0.12, 1.95, 4.75, 0.02];
const HEADER: PanelSpec = [0.95, -2.12, 5.75, 0.55, 0.02];
const BUBBLE: PanelSpec = [2.15, -1.35, 3.4, 0.55, 0.2];
const REPLY: PanelSpec = [0.95, 0.28, 5.75, 2.6, 0.12];
const COMPOSER: PanelSpec = [0.95, 2.02, 5.75, 0.7, 0.28];
const PANEL_SPECS = [SIDEBAR, HEADER, BUBBLE, REPLY, COMPOSER];

export function surfaceHeightAt(x: number, z: number) {
  const onPlate = Math.abs(x) <= PLATE_WIDTH / 2 && Math.abs(z) <= PLATE_DEPTH / 2;
  return PANEL_SPECS.reduce(
    (top, [px, pz, width, depth, lift]) =>
      Math.abs(x - px) <= width / 2 && Math.abs(z - pz) <= depth / 2 ? Math.max(top, PLATE_HEIGHT + lift + PANEL_THICKNESS) : top,
    onPlate ? PLATE_HEIGHT : 0,
  );
}

export function createAppWindow(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  const plate = createSlab(PLATE_WIDTH, PLATE_DEPTH, PLATE_HEIGHT, 0.32, paintPlate, 200);
  group.add(plate.mesh);

  const panels: Panel<never>[] = [];
  function panel<S>(x: number, z: number, width: number, depth: number, lift: number, paint: Paint<S>, pixelsPerUnit?: number) {
    const slab = createSlab(width, depth, 0.06, 0.1, paint, pixelsPerUnit);
    const result: Panel<S> = Object.assign(slab, { x, z, lift });
    result.mesh.position.set(x, PLATE_HEIGHT + lift, z);
    group.add(result.mesh);
    panels.push(result as unknown as Panel<never>);
    return result;
  }
  const sidebar = panel(...SIDEBAR, paintSidebar);
  const header = panel(...HEADER, paintHeader);
  const bubble = panel(...BUBBLE, paintBubble);
  const reply = panel(...REPLY, paintReply, 240);
  const composer = panel(...COMPOSER, paintComposer);

  function drawHero(): SurfaceLayer[] {
    plate.draw({});
    sidebar.draw({ topic: "trip", online: true });
    header.draw({ topic: "trip", online: true, badgeShown: true });
    bubble.draw({ topic: "trip", shown: CONVERSATIONS.trip.question.length });
    reply.draw({ topic: "trip", shown: Math.round(CONVERSATIONS.trip.answer.length * HERO_ANSWER_SHOWN), writing: true });
    composer.draw({ attachment: false, draft: "" });
    const plateLayer = { canvas: plate.canvas, width: PLATE_WIDTH, depth: PLATE_DEPTH, x: 0, z: 0, top: PLATE_HEIGHT };
    return [
      plateLayer,
      ...panels.map((p) => ({ canvas: p.canvas, width: p.width, depth: p.depth, x: p.x, z: p.z, top: PLATE_HEIGHT + p.lift + 0.06 })),
    ];
  }

  function update(p: number) {
    const early = p < 0.1471;
    const plateOpacity = early ? 1 : progress(p, ...T.plateIn);
    const collapse = easeInOut(progress(p, ...T.collapse));
    const explode = easeInOut(progress(p, ...T.explode));
    const handedOff = 1 - progress(p, ...T.handoff);

    group.visible = (early ? p < T.dissolve[0] : plateOpacity > 0) && collapse < 1;
    setOpacity(plate.mesh.material, plateOpacity * handedOff);
    group.scale.setScalar(lerp(1, 0.22, collapse));
    group.position.y = early ? 0 : lerp(0, 2.2, collapse);
    group.rotation.y = collapse * 0.6;

    const topic = topicAt(p);
    const online = p < T.click || p >= T.agentAsk;
    const { question, answer } = CONVERSATIONS[topic];
    const run = progress(p, ...RUNS[topic]);
    sidebar.draw({ topic, online });
    header.draw({ topic, online, badgeShown: topic !== "web" || p >= T.sourcesSlot[0] });
    bubble.draw({ topic, shown: question.length });
    reply.draw({
      topic,
      shown: Math.round((early ? HERO_ANSWER_SHOWN : run) * answer.length),
      writing: early || (p >= RUNS[topic][0] && run < 1),
    });
    composer.draw(composerAt(p));

    panels.forEach((slab, k) => {
      const shown = early ? 1 : easeOut(progress(p, T.build[0] + k * 0.011, T.build[0] + k * 0.011 + 0.035));
      const drop = early ? 0 : (1 - shown) * (3.2 + k * 0.5);
      slab.mesh.position.set(slab.x, PLATE_HEIGHT + slab.lift + drop + explode * (k + 1) * 0.55, slab.z);
      slab.mesh.rotation.x = early ? 0 : (1 - shown) * -0.25;
      setOpacity(slab.mesh.material, shown * handedOff);
      slab.mesh.visible = shown > 0;
    });
    return { online };
  }

  return { drawHero, update };
}
