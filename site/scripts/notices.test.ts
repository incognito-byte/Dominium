import { describe, expect, it } from "vitest";
import { flattenReport, formatNotices, isLicenseFile } from "./notices";

describe("isLicenseFile", () => {
  it.each(["LICENSE", "LICENSE.md", "license.txt", "LICENCE", "COPYING", "NOTICE", "LICENSE-MIT"])("accepts %s", (name) => {
    expect(isLicenseFile(name)).toBe(true);
  });

  it.each(["README.md", "package.json", "licenses.js", "src"])("rejects %s", (name) => {
    expect(isLicenseFile(name)).toBe(false);
  });
});

describe("flattenReport", () => {
  it("merges every license group and sorts by package name", () => {
    const pkg = (name: string, license: string) => ({ name, license, versions: ["1.0.0"], paths: [] });
    const report = { MIT: [pkg("zod", "MIT"), pkg("react", "MIT")], "Apache-2.0": [pkg("onnxruntime-node", "Apache-2.0")] };
    expect(flattenReport(report).map((p) => p.name)).toEqual(["onnxruntime-node", "react", "zod"]);
  });
});

describe("formatNotices", () => {
  it("lists each package with its license text", () => {
    const text = formatNotices("Notices", [
      { name: "react", versions: ["19.2.0"], license: "MIT", homepage: "https://react.dev", texts: ["MIT License\nCopyright (c) Meta"] },
      { name: "mystery", versions: ["1.0.0"], license: "Unknown", texts: [] },
    ]);
    expect(text).toContain("react 19.2.0\nLicense: MIT\nHomepage: https://react.dev");
    expect(text).toContain("Copyright (c) Meta");
    expect(text).toContain("mystery 1.0.0\nLicense: Unknown");
    expect(text).toContain("No license file was included in this package.");
  });
});
