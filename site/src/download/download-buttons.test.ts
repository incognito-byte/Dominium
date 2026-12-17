// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { applyOffer } from "./download-buttons";
import { RELEASES_PAGE } from "./release";

function cta() {
  document.body.innerHTML = `
    <div data-download-cta>
      <a data-download-link href="${RELEASES_PAGE}">Download Dominium</a>
      <span data-download-note></span>
    </div>`;
  return document.querySelector<HTMLElement>("[data-download-cta]")!;
}

describe("applyOffer", () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = cta();
  });

  it("turns the button into a one-click download of the file", () => {
    applyOffer(root, {
      kind: "download",
      label: "Download for macOS",
      url: "https://github.com/incognito-byte/Dominium/releases/download/v0.1.3/Dominium-0.1.3-mac-arm64.dmg",
      fileName: "Dominium-0.1.3-mac-arm64.dmg",
      note: "Version 0.1.3 · Apple silicon",
    });
    const link = root.querySelector("a")!;
    expect(link.textContent).toBe("Download for macOS");
    expect(link.getAttribute("href")).toContain("Dominium-0.1.3-mac-arm64.dmg");
    expect(root.querySelector("[data-download-note]")!.textContent).toBe("Version 0.1.3 · Apple silicon");
    expect(root.dataset.state).toBe("download");
  });

  it("keeps the label but links to the releases page when no file is known", () => {
    applyOffer(root, { kind: "releases-page", label: "Download for Windows", url: RELEASES_PAGE });
    const link = root.querySelector("a")!;
    expect(link.textContent).toBe("Download for Windows");
    expect(link.getAttribute("href")).toBe(RELEASES_PAGE);
  });

  it("explains why there is no download on unsupported systems", () => {
    applyOffer(root, {
      kind: "unsupported",
      reason: "mobile",
      message: "Dominium is a desktop app. Open this page on your Mac or PC to download it.",
      url: RELEASES_PAGE,
    });
    expect(root.querySelector("a")!.textContent).toBe("See all downloads");
    expect(root.querySelector("[data-download-note]")!.textContent).toContain("desktop app");
    expect(root.dataset.state).toBe("unsupported");
  });
});
