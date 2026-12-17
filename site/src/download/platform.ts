export type OperatingSystem = "mac" | "windows" | "linux" | "ios" | "android" | "other";
export type Architecture = "arm64" | "x64" | "unknown";

export interface Platform {
  os: OperatingSystem;
  arch: Architecture;
}

export interface ArchitectureHints {
  userAgent: string;
  clientHintArchitecture?: string;
  gpuRenderer?: string;
}

export function detectOperatingSystem(userAgent: string, maxTouchPoints: number): OperatingSystem {
  if (/iPhone|iPad|iPod/.test(userAgent)) return "ios";
  if (/Android/.test(userAgent)) return "android";
  if (/Macintosh|Mac OS X/.test(userAgent)) return maxTouchPoints > 1 ? "ios" : "mac";
  if (/Windows/.test(userAgent)) return "windows";
  if (/Linux|X11|CrOS/.test(userAgent)) return "linux";
  return "other";
}

export function detectArchitecture(os: OperatingSystem, hints: ArchitectureHints): Architecture {
  if (hints.clientHintArchitecture === "arm") return "arm64";
  if (hints.clientHintArchitecture === "x86") return "x64";
  if (os === "windows") {
    if (/ARM64|aarch64/i.test(hints.userAgent)) return "arm64";
    if (/Win64|WOW64|x64/i.test(hints.userAgent)) return "x64";
    return "unknown";
  }
  if (os === "mac" && hints.gpuRenderer) {
    if (/Apple M\d/.test(hints.gpuRenderer)) return "arm64";
    if (/Intel|AMD|Radeon/i.test(hints.gpuRenderer)) return "x64";
  }
  return "unknown";
}

interface UserAgentDataWithHints {
  getHighEntropyValues(hints: string[]): Promise<{ architecture?: string }>;
}

async function readClientHintArchitecture(): Promise<string | undefined> {
  const data = (navigator as Navigator & { userAgentData?: UserAgentDataWithHints }).userAgentData;
  if (!data) return undefined;
  try {
    const values = await data.getHighEntropyValues(["architecture"]);
    return values.architecture;
  } catch {
    return undefined;
  }
}

function readGpuRenderer(): string | undefined {
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    if (!gl) return undefined;
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return typeof renderer === "string" ? renderer : undefined;
  } catch {
    return undefined;
  }
}

export async function detectPlatform(): Promise<Platform> {
  const os = detectOperatingSystem(navigator.userAgent, navigator.maxTouchPoints ?? 0);
  const needsArch = os === "mac" || os === "windows";
  const arch = needsArch
    ? detectArchitecture(os, {
        userAgent: navigator.userAgent,
        clientHintArchitecture: await readClientHintArchitecture(),
        gpuRenderer: os === "mac" ? readGpuRenderer() : undefined,
      })
    : "unknown";
  return { os, arch };
}
