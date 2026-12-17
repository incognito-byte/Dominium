import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { flattenReport, formatNotices, isLicenseFile, type NoticeEntry, type PnpmLicenseReport } from "./notices.ts";

const [reportPath, outputPath, ...rest] = process.argv.slice(2);
if (!reportPath || !outputPath || rest.length > 0) {
  console.error("Usage: node scripts/build-notices.ts <pnpm-licenses.json> <output.txt>");
  console.error("Make the report in the app folder with: pnpm licenses list --json > pnpm-licenses.json");
  process.exit(1);
}

function readLicenseTexts(packagePath: string): string[] {
  try {
    return readdirSync(packagePath)
      .filter(isLicenseFile)
      .sort()
      .map((file) => readFileSync(join(packagePath, file), "utf8"));
  } catch {
    return [];
  }
}

const report = JSON.parse(readFileSync(reportPath, "utf8")) as PnpmLicenseReport;
const entries: NoticeEntry[] = flattenReport(report).map((pkg) => ({
  name: pkg.name,
  versions: pkg.versions,
  license: pkg.license,
  homepage: pkg.homepage,
  texts: pkg.paths.length > 0 ? readLicenseTexts(pkg.paths[0]) : [],
}));

const title = [
  "Dominium third-party notices",
  "",
  "Dominium includes the open-source software listed below.",
  "Each package is used under the license shown with it.",
].join("\n");
writeFileSync(outputPath, formatNotices(title, entries));
console.log(`Wrote ${entries.length} packages to ${outputPath}`);
