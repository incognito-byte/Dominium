import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  DOCUMENTS,
  REVISIONS_FILE,
  archivedCopy,
  archivedPage,
  checkAgainstPublished,
  checkRevisions,
  currentPage,
  fetchFromNetwork,
  fetchPublishedHistory,
  fingerprint,
  nextRevision,
  withEffectiveDate,
  type DocumentName,
  type Revision,
} from "./agreement.ts";
import { readRevisions, siteFiles } from "./site-files.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const siteRoot = join(import.meta.dirname, "..");
const args = process.argv.slice(2);
const firstRevision = args.includes("--first");
const effectiveFlag = args.indexOf("--effective");
const effectiveDate = effectiveFlag >= 0 ? args.splice(effectiveFlag, 2)[1] : new Date().toISOString().slice(0, 10);
const summary = args.filter((arg) => arg !== "--first").join(" ").trim();

if (!summary || !effectiveDate) {
  fail('Usage: pnpm agreement:revise "What changed, in one sentence" [--effective YYYY-MM-DD]');
}

const revisionsPath = join(siteRoot, REVISIONS_FILE);
const revisions: Revision[] = firstRevision && !existsSync(revisionsPath) ? [] : readRevisions(siteRoot);

const published = await fetchPublishedHistory(fetchFromNetwork);
const publishedErrors = checkAgainstPublished(revisions, published);
if (publishedErrors.length > 0) fail(publishedErrors.join("\n"));

const latest = revisions.at(-1);
const pages = Object.fromEntries(
  DOCUMENTS.map((name) => [name, withEffectiveDate(readFileSync(join(siteRoot, currentPage(name)), "utf8"), effectiveDate)]),
) as Record<DocumentName, string>;

if (latest && DOCUMENTS.every((name) => fingerprint(archivedCopy(name, pages[name], latest.revision)) === latest.fingerprints[name])) {
  fail(`Neither document changed since revision ${latest.revision}. Nothing to publish.`);
}

const revision = nextRevision(revisions, pages, effectiveDate, summary);
const existingCopies = DOCUMENTS.map((name) => archivedPage(name, revision.revision)).filter((file) =>
  existsSync(join(siteRoot, file)),
);
if (existingCopies.length > 0) {
  fail(`${existingCopies.join(" and ")} already exist. Revision ${revision.revision} was used before; it cannot be written again.`);
}

const updated = [...revisions, revision];
const pendingFiles = new Map<string, string>(
  DOCUMENTS.flatMap((name) => [
    [currentPage(name), pages[name]],
    [archivedPage(name, revision.revision), archivedCopy(name, pages[name], revision.revision)],
  ]),
);
const onDisk = siteFiles(siteRoot);
const errors = checkRevisions(updated, {
  read: (file) => pendingFiles.get(file) ?? onDisk.read(file),
  list: () => [...new Set([...onDisk.list(), ...pendingFiles.keys()])],
});
if (errors.length > 0) fail(errors.join("\n"));

for (const [file, text] of pendingFiles) writeFileSync(join(siteRoot, file), text);
writeFileSync(revisionsPath, `${JSON.stringify(updated, null, 2)}\n`);
console.log(`Added agreement revision ${revision.revision}, effective ${effectiveDate}.`);
