import { easeOut, progress } from "./timeline";

interface Section {
  element: HTMLElement;
  start: number;
  end: number;
  words: HTMLElement[];
  body: HTMLElement | null;
  extras: HTMLElement[];
  bar: HTMLElement;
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

export function createStoryText(progressBar: HTMLElement) {
  const sections: Section[] = [...document.querySelectorAll<HTMLElement>("[data-range]")].map((element) => {
    element.querySelectorAll<HTMLElement>("h1, h2").forEach(splitIntoWords);
    const [start, end] = (element.dataset.range ?? "0,1").split(",").map(Number);
    const step = document.createElement("span");
    const bar = document.createElement("b");
    step.append(bar);
    progressBar.append(step);
    return {
      element,
      start,
      end,
      words: [...element.querySelectorAll<HTMLElement>(".w")],
      body: element.querySelector("p"),
      extras: [...element.querySelectorAll<HTMLElement>("[data-reveal]")],
      bar,
    };
  });

  function update(p: number) {
    for (const section of sections) {
      const length = section.end - section.start;
      const entering = section.start === 0 ? 1 : progress(p, section.start - 0.012, section.start + length * 0.32);
      const leaving = section.end > 1 ? 0 : progress(p, section.end - 0.025, section.end);
      const visible = entering > 0 && leaving < 1;
      const style = section.element.style;
      style.opacity = visible ? String(1 - leaving) : "0";
      style.visibility = visible ? "visible" : "hidden";
      style.pointerEvents = visible && leaving < 0.5 ? "auto" : "none";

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
