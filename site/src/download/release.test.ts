import { describe, expect, it } from "vitest";
import { chooseOffer, type Release } from "./release";

const asset = (name: string) => ({
  name,
  browser_download_url: `https://github.com/incognito-byte/Dominium/releases/download/x/${name}`,
});

function release(tag: string, publishedAt: string, names: string[], extra: Partial<Release> = {}): Release {
  return { tag_name: tag, draft: false, prerelease: true, published_at: publishedAt, assets: names.map(asset), ...extra };
}

const v013 = release("v0.1.3", "2026-12-17T11:15:29Z", [
  "Dominium-0.1.3-mac-arm64.dmg",
  "Dominium-0.1.3-mac-arm64.zip",
  "Dominium-0.1.3-mac-arm64.zip.blockmap",
  "Dominium-0.1.3-windows-arm64.exe",
  "Dominium-0.1.3-windows-x64.exe",
  "latest.yml",
]);
const v012 = release("v0.1.2", "2026-12-17T09:27:48Z", [
  "Dominium-0.1.2-mac-arm64.dmg",
  "Dominium-0.1.2-windows-x64.exe",
]);

describe("chooseOffer", () => {
  it("gives a Mac the newest disk image", () => {
    const offer = chooseOffer([v012, v013], { os: "mac", arch: "arm64" });
    expect(offer).toMatchObject({
      kind: "download",
      label: "Download for macOS",
      fileName: "Dominium-0.1.3-mac-arm64.dmg",
      note: "Version 0.1.3 · Apple silicon",
    });
  });

  it("assumes Apple silicon when the Mac chip is unknown", () => {
    const offer = chooseOffer([v013], { os: "mac", arch: "unknown" });
    expect(offer).toMatchObject({ kind: "download", fileName: "Dominium-0.1.3-mac-arm64.dmg" });
  });

  it("gives 64-bit Windows the x64 installer", () => {
    const offer = chooseOffer([v013], { os: "windows", arch: "x64" });
    expect(offer).toMatchObject({ kind: "download", label: "Download for Windows", fileName: "Dominium-0.1.3-windows-x64.exe" });
  });

  it("gives Windows on ARM the ARM installer", () => {
    const offer = chooseOffer([v013], { os: "windows", arch: "arm64" });
    expect(offer).toMatchObject({ fileName: "Dominium-0.1.3-windows-arm64.exe", note: "Version 0.1.3 · Windows on ARM" });
  });

  it("falls back to the x64 installer when a release has no ARM build", () => {
    const offer = chooseOffer([v012], { os: "windows", arch: "arm64" });
    expect(offer).toMatchObject({ fileName: "Dominium-0.1.2-windows-x64.exe" });
  });

  it("skips drafts and releases without a matching file", () => {
    const draft = release("v0.2.0", "2026-12-18T00:00:00Z", ["Dominium-0.2.0-mac-arm64.dmg"], { draft: true });
    const windowsOnly = release("v0.1.4", "2026-12-17T12:00:00Z", ["Dominium-0.1.4-windows-x64.exe"]);
    const offer = chooseOffer([draft, windowsOnly, v013], { os: "mac", arch: "arm64" });
    expect(offer).toMatchObject({ fileName: "Dominium-0.1.3-mac-arm64.dmg" });
  });

  it("prefers a stable release over a newer test build", () => {
    const stable = release("v0.1.2", "2026-12-17T09:27:48Z", ["Dominium-0.1.2-mac-arm64.dmg"], { prerelease: false });
    const offer = chooseOffer([v013, stable], { os: "mac", arch: "arm64" });
    expect(offer).toMatchObject({ fileName: "Dominium-0.1.2-mac-arm64.dmg" });
  });

  it("links to the releases page when no file matches", () => {
    expect(chooseOffer([], { os: "windows", arch: "x64" })).toMatchObject({
      kind: "releases-page",
      label: "Download for Windows",
    });
  });

  it("tells Intel Mac users the app needs Apple silicon", () => {
    expect(chooseOffer([v013], { os: "mac", arch: "x64" })).toMatchObject({ kind: "unsupported", reason: "intel-mac" });
  });

  it("tells phone users to open the page on a computer", () => {
    expect(chooseOffer([v013], { os: "ios", arch: "arm64" })).toMatchObject({ kind: "unsupported", reason: "mobile" });
    expect(chooseOffer([v013], { os: "android", arch: "arm64" })).toMatchObject({ kind: "unsupported", reason: "mobile" });
  });

  it("tells Linux users which systems are supported", () => {
    expect(chooseOffer([v013], { os: "linux", arch: "x64" })).toMatchObject({ kind: "unsupported", reason: "other-os" });
  });
});
