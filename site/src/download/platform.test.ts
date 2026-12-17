import { describe, expect, it } from "vitest";
import { detectArchitecture, detectOperatingSystem } from "./platform";

const UA = {
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
  windowsX64:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  windowsArmFirefox: "Mozilla/5.0 (Windows NT 10.0; ARM64; rv:133.0) Gecko/20100101 Firefox/133.0",
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  android:
    "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
  linux: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  chromeOs:
    "Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectOperatingSystem", () => {
  it.each([
    [UA.macChrome, 0, "mac"],
    [UA.macSafari, 0, "mac"],
    [UA.windowsX64, 0, "windows"],
    [UA.windowsArmFirefox, 0, "windows"],
    [UA.iphone, 5, "ios"],
    [UA.android, 5, "android"],
    [UA.linux, 0, "linux"],
    [UA.chromeOs, 0, "linux"],
    ["", 0, "other"],
  ])("reads %s as %s", (userAgent, maxTouchPoints, expected) => {
    expect(detectOperatingSystem(userAgent, maxTouchPoints)).toBe(expected);
  });

  it("treats an iPad that reports a Mac user agent as iOS", () => {
    expect(detectOperatingSystem(UA.macSafari, 5)).toBe("ios");
  });
});

describe("detectArchitecture", () => {
  it("prefers client hints when the browser gives them", () => {
    expect(detectArchitecture("windows", { userAgent: UA.windowsX64, clientHintArchitecture: "arm" })).toBe("arm64");
    expect(detectArchitecture("mac", { userAgent: UA.macChrome, clientHintArchitecture: "x86" })).toBe("x64");
  });

  it("reads Windows on ARM from the user agent", () => {
    expect(detectArchitecture("windows", { userAgent: UA.windowsArmFirefox })).toBe("arm64");
  });

  it("reads 64-bit Windows from the user agent", () => {
    expect(detectArchitecture("windows", { userAgent: UA.windowsX64 })).toBe("x64");
  });

  it("reads Apple silicon from the graphics renderer", () => {
    const gpuRenderer = "ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Pro, Unspecified Version)";
    expect(detectArchitecture("mac", { userAgent: UA.macChrome, gpuRenderer })).toBe("arm64");
  });

  it("reads an Intel Mac from the graphics renderer", () => {
    const gpuRenderer = "ANGLE (Intel Inc., Intel(R) Iris(TM) Plus Graphics 655, OpenGL 4.1)";
    expect(detectArchitecture("mac", { userAgent: UA.macChrome, gpuRenderer })).toBe("x64");
  });

  it("returns unknown when a Mac hides its graphics renderer", () => {
    expect(detectArchitecture("mac", { userAgent: UA.macSafari, gpuRenderer: "Apple GPU" })).toBe("unknown");
  });
});
