import { easeOut, progress } from "./timeline";

interface Section {
  element: HTMLElement;
  start: number;
  end: number;
  words: HTMLElement[];
  body: HTMLElement | null;
  extras: HTMLElement[];
  links: HTMLElement[];
  step: HTMLButtonElement;
  bar: HTMLElement;
}

const SETTLED_SHARE = 0.32;
const ENTER_LEAD = 0.0085;
const LEAVE_FADE = 0.018;

function chapterName(element: HTMLElement) {
  return element.querySelector("h1, h2")?.textContent?.trim() ?? "";
}

function stepTarget(start: number, end: number) {
  return start === 0 ? 0 : start + (Math.min(end, 1) - start) * SETTLED_SHARE;
}

function createStep(name: string, start: number, end: number) {
  const step = document.createElement("button");
  step.type = "button";
  step.setAttribute("aria-label", name);
  step.dataset.go = String(stepTarget(start, end));
  const track = document.createElement("span");
  const bar = document.createElement("b");
  track.append(bar);
  step.append(track);
  return { step, bar };
}

function splitIntoWords(heading: HTMLElement) {
  const words = (heading.textContent ?? "").trim().split(/\s+/);
  heading.replaceChildren();
  words.forEach((word, i) => {
    const span = document.createElement("span");
    span.className = "w";
    span.textContent = word;
    heading.append(span);
    if (i < words.length - 1) heading.append(" ");
  });
}

export function createStoryText(progressBar: HTMLElement, footer: HTMLElement | null) {
  const sections: Section[] = [...document.querySelectorAll<HTMLElement>("[data-range]")].map((element) => {
    const [start, end] = (element.dataset.range ?? "0,1").split(",").map(Number);
    const { step, bar } = createStep(chapterName(element), start, end);
    progressBar.append(step);
    element.querySelectorAll<HTMLElement>("h1, h2").forEach(splitIntoWords);
    return {
      element,
      start,
      end,
      words: [...element.querySelectorAll<HTMLElement>(".w")],
      body: element.querySelector("p"),
      extras: [...element.querySelectorAll<HTMLElement>("[data-reveal]")],
      links: [...element.querySelectorAll<HTMLElement>("a, button")],
      step,
      bar,
    };
  });

  const chapterLinks = [...document.querySelectorAll<HTMLAnchorElement>("header nav a[href^='#']:not(.dl)")].flatMap((link) => {
    const section = sections.find((candidate) => `#${candidate.element.id}` === link.hash);
    return section ? [{ link, section }] : [];
  });

  function markCurrentChapter(p: number) {
    chapterLinks.forEach(({ link, section }) => {
      const current = p >= section.start && p < section.end;
      if (current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  }

  const last = sections[sections.length - 1];
  const endReached = last ? stepTarget(last.start, last.end) : 1;

  function update(p: number) {
    markCurrentChapter(p);
    footer?.classList.toggle("before-end", p < endReached);
    for (const section of sections) {
      const length = section.end - section.start;
      const entering = section.start === 0 ? 1 : progress(p, section.start - ENTER_LEAD, section.start + length * SETTLED_SHARE);
      const leaving = section.end > 1 ? 0 : progress(p, section.end - LEAVE_FADE, section.end);
      const visible = entering > 0 && leaving < 1;
      const style = section.element.style;
      const usable = visible && leaving < 0.5;
      style.opacity = visible ? String(1 - leaving) : "0";
      style.pointerEvents = usable ? "auto" : "none";
      section.links.forEach((link) => (link.tabIndex = usable ? 0 : -1));
      if (p >= section.start && p < section.end) section.step.setAttribute("aria-current", "step");
      else section.step.removeAttribute("aria-current");

      const count = section.words.length;
      section.words.forEach((word, i) => {
        const shown = easeOut(progress(entering, i / (count + 2), (i + 3) / (count + 2)));
        word.style.opacity = String(0.08 + 0.92 * shown);
        word.style.transform = `translateY(${(1 - shown) * 0.35}em)`;
      });
      if (section.body) {
        const shown = easeOut(progress(entering, 0.55, 1));
        section.body.style.opacity = String(shown);
        section.body.style.transform = `translateY(${(1 - shown) * 14}px)`;
      }
      section.extras.forEach((extra) => {
        extra.style.opacity = String(easeOut(progress(entering, 0.7, 1)));
      });
      section.bar.style.width = `${progress(p, section.start, Math.min(section.end, 1)) * 100}%`;
    }
  }

  return { update };
}
