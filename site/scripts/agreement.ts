import { createHash } from "node:crypto";

export const SITE_URL = "https://incognito-byte.github.io/Dominium/";
export const AGREEMENT_FILE = "agreement.json";
export const REVISIONS_FILE = "legal-revisions.json";
export const HISTORY_FILE = "agreement-history.json";
export const DOCUMENTS = ["terms", "privacy"] as const;

export type DocumentName = (typeof DOCUMENTS)[number];

export interface Revision {
  revision: number;
  effectiveDate: string;
  summary: string;
  fingerprints: Record<DocumentName, string>;
}

export interface AgreementRecord {
  revision: number;
  effectiveDate: string;
  summary: string;
  documents: Record<DocumentName, string>;
}

export interface PublishedRevision extends Revision {
  documents: Record<DocumentName, string>;
}

export interface SiteFiles {
  read(fileName: string): string | null;
  list(): readonly string[];
}

const NUMBERED_PAGE = /^(terms|privacy)-(\d+)\.html$/;

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export function currentPage(name: DocumentName): string {
  return `${name}.html`;
}

export function archivedPage(name: DocumentName, revision: number): string {
  return `${name}-${revision}.html`;
}

export function archivedCopy(name: DocumentName, text: string, revision: number): string {
  const linked = DOCUMENTS.reduce(
    (page, document) => page.replaceAll(`href="./${currentPage(document)}"`, `href="./${archivedPage(document, revision)}"`),
    text,
  );
  const note = `<p class="revision-note">This is revision ${revision}, kept as it was published. <a href="./${currentPage(name)}">Read the current version</a>.</p>`;
  return linked.replace(/(<p class="updated">Effective [^<]*<\/p>)/, `$1\n      ${note}`);
}

export function fingerprint(text: string): string {
  return `sha256-${createHash("sha256").update(text).digest("hex")}`;
}

export function effectiveLine(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return `<p class="updated">Effective ${MONTHS[month - 1]} ${day}, ${year}</p>`;
}

function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function checkRevisionShape(entry: Revision, index: number): string[] {
  const label = `Revision entry ${index + 1}`;
  const errors: string[] = [];
  if (entry.revision !== index + 1) errors.push(`${label} must be revision ${index + 1}, found ${String(entry.revision)}.`);
  if (!isIsoDate(entry.effectiveDate)) errors.push(`${label} needs an effectiveDate like 2026-12-17.`);
  if (typeof entry.summary !== "string" || entry.summary.trim() === "") errors.push(`${label} needs a summary of what changed.`);
  for (const name of DOCUMENTS) {
    if (typeof entry.fingerprints?.[name] !== "string") errors.push(`${label} needs a ${name} fingerprint.`);
  }
  return errors;
}

function checkNoUnrecordedCopies(revisions: readonly Revision[], files: readonly string[]): string[] {
  return files
    .map((file) => ({ file, match: NUMBERED_PAGE.exec(file) }))
    .filter(({ match }) => match !== null && Number(match[2]) > revisions.length)
    .map(
      ({ file }) =>
        `${file} has no entry in ${REVISIONS_FILE}. A published revision was removed from the history; restore its entry instead of reusing its number.`,
    );
}

export function todayUtc(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function checkRevisions(revisions: readonly Revision[], site: SiteFiles, today: string): string[] {
  const readPage = (fileName: string) => site.read(fileName);
  const unrecorded = checkNoUnrecordedCopies(revisions, site.list());
  if (revisions.length === 0) return ["There must be at least one agreement revision.", ...unrecorded];
  const errors = [...revisions.flatMap(checkRevisionShape), ...unrecorded];
  if (errors.length > 0) return errors;

  revisions.forEach((entry, index) => {
    const previous = revisions[index - 1];
    if (previous && entry.effectiveDate < previous.effectiveDate) {
      errors.push(`Revision ${entry.revision} cannot take effect before revision ${previous.revision}.`);
    }
    if (entry.effectiveDate > today) {
      errors.push(
        `Revision ${entry.revision} takes effect on ${entry.effectiveDate}, after today (${today}). Publish a revision on the day it takes effect.`,
      );
    }
    for (const name of DOCUMENTS) {
      const page = archivedPage(name, entry.revision);
      const text = readPage(page);
      if (text === null) errors.push(`${page} is missing. Each revision keeps a permanent copy of its documents.`);
      else if (fingerprint(text) !== entry.fingerprints[name]) {
        errors.push(`${page} no longer matches revision ${entry.revision}. Published revisions must not change.`);
      }
    }
  });

  const latest = revisions[revisions.length - 1];
  for (const name of DOCUMENTS) {
    const page = currentPage(name);
    const text = readPage(page);
    if (text === null) {
      errors.push(`${page} is missing.`);
      continue;
    }
    if (fingerprint(archivedCopy(name, text, latest.revision)) !== latest.fingerprints[name]) {
      errors.push(
        `${page} changed since revision ${latest.revision}. Run "pnpm agreement:revise" to publish it as revision ${latest.revision + 1}.`,
      );
    }
    if (!text.includes(effectiveLine(latest.effectiveDate))) {
      errors.push(`${page} must say "${effectiveLine(latest.effectiveDate)}".`);
    }
  }
  return errors;
}

function documentLinks(revision: number): Record<DocumentName, string> {
  return Object.fromEntries(
    DOCUMENTS.map((name) => [name, `${SITE_URL}${archivedPage(name, revision)}`]),
  ) as Record<DocumentName, string>;
}

export function agreementRecord(revisions: readonly Revision[]): AgreementRecord {
  const latest = revisions[revisions.length - 1];
  return {
    revision: latest.revision,
    effectiveDate: latest.effectiveDate,
    summary: latest.summary,
    documents: documentLinks(latest.revision),
  };
}

export function publishedHistory(revisions: readonly Revision[]): PublishedRevision[] {
  return revisions.map((entry) => ({ ...entry, documents: documentLinks(entry.revision) }));
}

function sameRevision(a: Revision, b: Revision): boolean {
  return (
    a.revision === b.revision &&
    a.effectiveDate === b.effectiveDate &&
    a.summary === b.summary &&
    DOCUMENTS.every((name) => a.fingerprints[name] === b.fingerprints[name])
  );
}

export function checkAgainstPublished(local: readonly Revision[], published: readonly Revision[]): string[] {
  return published.flatMap((live) => {
    const mine = local.find((entry) => entry.revision === live.revision);
    if (!mine) return [`Revision ${live.revision} is published but missing from ${REVISIONS_FILE}. Restore it.`];
    if (!sameRevision(mine, live)) {
      return [`Revision ${live.revision} in ${REVISIONS_FILE} differs from the published revision. Published revisions must not change.`];
    }
    return [];
  });
}

export type FetchText = (url: string) => Promise<{ status: number; text: string }>;

export async function fetchPublishedHistory(fetchText: FetchText): Promise<Revision[]> {
  const url = `${SITE_URL}${HISTORY_FILE}`;
  const response = await fetchText(url);
  if (response.status === 200) return JSON.parse(response.text) as Revision[];
  if (response.status === 404) {
    const record = await fetchText(`${SITE_URL}${AGREEMENT_FILE}`);
    if (record.status === 404) return [];
    throw new Error(`${url} is missing although ${AGREEMENT_FILE} is published. Cannot check the published revisions.`);
  }
  throw new Error(`Could not read the published history at ${url} (HTTP ${response.status}).`);
}

export const fetchFromNetwork: FetchText = async (url) => {
  const response = await fetch(url, { cache: "no-store" });
  return { status: response.status, text: await response.text() };
};

export function withEffectiveDate(text: string, isoDate: string): string {
  return text.replace(/<p class="updated">Effective [^<]*<\/p>/, effectiveLine(isoDate));
}

export function nextRevision(
  revisions: readonly Revision[],
  pages: Record<DocumentName, string>,
  effectiveDate: string,
  summary: string,
): Revision {
  const revision = revisions.length + 1;
  const fingerprints = Object.fromEntries(
    DOCUMENTS.map((name) => [name, fingerprint(archivedCopy(name, pages[name], revision))]),
  ) as Record<DocumentName, string>;
  return { revision, effectiveDate, summary, fingerprints };
}
