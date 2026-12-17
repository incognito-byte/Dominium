import type { Platform } from "./platform";

export const RELEASES_PAGE = "https://github.com/incognito-byte/Dominium/releases";
export const RELEASES_API = "https://api.github.com/repos/incognito-byte/Dominium/releases?per_page=20";

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
}

export interface Release {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  published_at: string | null;
  assets: ReleaseAsset[];
}

export type Offer =
  | { kind: "download"; label: string; url: string; fileName: string }
  | { kind: "releases-page"; label: string; url: string }
  | { kind: "unsupported"; reason: "intel-mac" | "mobile" | "other-os"; message: string; url: string };

interface Target {
  label: string;
  files: RegExp[];
}

function targetFor(platform: Platform): Target | Offer {
  switch (platform.os) {
    case "mac":
      if (platform.arch === "x64") {
        return {
          kind: "unsupported",
          reason: "intel-mac",
          message: "Dominium needs a Mac with Apple silicon (M1 or newer).",
          url: RELEASES_PAGE,
        };
      }
      return { label: "Download for macOS", files: [/-mac-arm64\.dmg$/] };
    case "windows": {
      const x64 = /-windows-x64\.exe$/;
      const arm = /-windows-arm64\.exe$/;
      return { label: "Download for Windows", files: platform.arch === "arm64" ? [arm, x64] : [x64] };
    }
    case "ios":
    case "android":
      return {
        kind: "unsupported",
        reason: "mobile",
        message: "Dominium runs on Mac and Windows. Send yourself the link and download it there.",
        url: RELEASES_PAGE,
      };
    default:
      return {
        kind: "unsupported",
        reason: "other-os",
        message: "Dominium is available for macOS and Windows.",
        url: RELEASES_PAGE,
      };
  }
}

function newestFirst(releases: Release[]): Release[] {
  return releases
    .filter((release) => !release.draft && release.published_at)
    .sort((a, b) => Date.parse(b.published_at ?? "") - Date.parse(a.published_at ?? ""));
}

function findFile(release: Release, target: Target) {
  for (const pattern of target.files) {
    const asset = release.assets.find((candidate) => pattern.test(candidate.name));
    if (asset) return asset;
  }
  return undefined;
}

export function chooseOffer(releases: Release[], platform: Platform): Offer {
  const target = targetFor(platform);
  if ("kind" in target) return target;

  const ordered = newestFirst(releases);
  const candidates = [...ordered.filter((release) => !release.prerelease), ...ordered.filter((release) => release.prerelease)];
  for (const release of candidates) {
    const asset = findFile(release, target);
    if (!asset) continue;
    return { kind: "download", label: target.label, url: asset.browser_download_url, fileName: asset.name };
  }
  return { kind: "releases-page", label: target.label, url: RELEASES_PAGE };
}

export async function fetchReleases(timeoutMs = 6000): Promise<Release[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(RELEASES_API, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    });
    if (!response.ok) return [];
    const body: unknown = await response.json();
    return Array.isArray(body) ? (body as Release[]) : [];
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}
