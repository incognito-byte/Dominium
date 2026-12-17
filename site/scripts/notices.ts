export interface PackageLicense {
  name: string;
  versions: string[];
  license: string;
  homepage?: string;
  author?: string;
  paths: string[];
}

export interface NoticeEntry {
  name: string;
  versions: string[];
  license: string;
  homepage?: string;
  texts: string[];
}

export type PnpmLicenseReport = Record<string, PackageLicense[]>;

const LICENSE_FILE = /^(licen[cs]e|copying|notice)(\.|-|$)/i;

export function isLicenseFile(fileName: string): boolean {
  return LICENSE_FILE.test(fileName);
}

export function flattenReport(report: PnpmLicenseReport): PackageLicense[] {
  return Object.values(report)
    .flat()
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function formatNotices(title: string, entries: NoticeEntry[]): string {
  const rule = "=".repeat(78);
  const sections = entries.map((entry) => {
    const heading = [`${entry.name} ${entry.versions.join(", ")}`, `License: ${entry.license}`];
    if (entry.homepage) heading.push(`Homepage: ${entry.homepage}`);
    const body = entry.texts.length > 0 ? entry.texts.join("\n\n---\n\n") : "No license file was included in this package.";
    return `${rule}\n${heading.join("\n")}\n${rule}\n\n${body.trim()}\n`;
  });
  return `${title}\n\n${sections.join("\n")}`;
}
