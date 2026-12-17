import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  DOCUMENTS,
  REVISIONS_FILE,
  archivedPage,
  checkRevisions,
  currentPage,
  fingerprint,
  nextRevision,
  withEffectiveDate,
  type DocumentName,
  type Revision,
} from "./agreement.ts";

const siteRoot = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const effectiveFlag = args.indexOf("--effective");
const effectiveDate = effectiveFlag >= 0 ? args.splice(effectiveFlag, 2)[1] : new Date().toISOString().slice(0, 10);
const summary = args.join(" ").trim();

if (!summary || !effectiveDate) {
  console.error('Usage: pnpm agreement:revise "What changed, in one sentence" [--effective YYYY-MM-DD]');
  process.exit(1);
}

const revisionsPath = join(siteRoot, REVISIONS_FILE);
const revisions: Revision[] = existsSync(revisionsPath) ? JSON.parse(readFileSync(revisionsPath, "utf8")) : [];
const latest = revisions.at(-1);

const pages = Object.fromEntries(
  DOCUMENTS.map((name) => [name, withEffectiveDate(readFileSync(join(siteRoot, currentPage(name)), "utf8"), effectiveDate)]),
) as Record<DocumentName, string>;

const unchanged = latest && DOCUMENTS.every((name) => fingerprint(pages[name]) === latest.fingerprints[name]);
if (unchanged) {
  console.error(`Neither document changed since revision ${latest.revision}. Nothing to publish.`);
  process.exit(1);
}

const revision = nextRevision(revisions, pages, effectiveDate, summary);
const updated = [...revisions, revision];
const pendingFiles = new Map<string, string>(
  DOCUMENTS.flatMap((name) => [
    [currentPage(name), pages[name]],
    [archivedPage(name, revision.revision), pages[name]],
  ]),
);

const errors = checkRevisions(updated, (file) => {
  const pending = pendingFiles.get(file);
  if (pending !== undefined) return pending;
  const path = join(siteRoot, file);
  return existsSync(path) ? readFileSync(path, "utf8") : null;
});
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}

for (const [file, text] of pendingFiles) writeFileSync(join(siteRoot, file), text);
writeFileSync(revisionsPath, `${JSON.stringify(updated, null, 2)}\n`);
console.log(`Added agreement revision ${revision.revision}, effective ${effectiveDate}.`);
