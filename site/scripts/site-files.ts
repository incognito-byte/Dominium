import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { REVISIONS_FILE, type Revision, type SiteFiles } from "./agreement.ts";

export function siteFiles(siteRoot: string): SiteFiles {
  return {
    read(fileName) {
      const path = join(siteRoot, fileName);
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    },
    list: () => readdirSync(siteRoot),
  };
}

export function readRevisions(siteRoot: string): Revision[] {
  const path = join(siteRoot, REVISIONS_FILE);
  if (!existsSync(path)) {
    throw new Error(`${REVISIONS_FILE} is missing. It is the agreement history; restore it from git instead of starting a new one.`);
  }
  return JSON.parse(readFileSync(path, "utf8")) as Revision[];
}
