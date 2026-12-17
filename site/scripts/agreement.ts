import { createHash } from "node:crypto";

export const SITE_URL = "https://incognito-byte.github.io/Dominium/";
export const AGREEMENT_FILE = "agreement.json";
export const REVISIONS_FILE = "legal-revisions.json";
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

export type ReadPage = (fileName: string) => string | null;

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

export function checkRevisions(revisions: readonly Revision[], readPage: ReadPage): string[] {
  if (revisions.length === 0) return ["There must be at least one agreement revision."];
  const errors = revisions.flatMap(checkRevisionShape);
  if (errors.length > 0) return errors;

  revisions.forEach((entry, index) => {
    const previous = revisions[index - 1];
    if (previous && entry.effectiveDate < previous.effectiveDate) {
      errors.push(`Revision ${entry.revision} cannot take effect before revision ${previous.revision}.`);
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
    if (fingerprint(text) !== latest.fingerprints[name]) {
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

export function agreementRecord(revisions: readonly Revision[]): AgreementRecord {
  const latest = revisions[revisions.length - 1];
  const documents = Object.fromEntries(
    DOCUMENTS.map((name) => [name, `${SITE_URL}${archivedPage(name, latest.revision)}`]),
  ) as Record<DocumentName, string>;
  return {
    revision: latest.revision,
    effectiveDate: latest.effectiveDate,
    summary: latest.summary,
    documents,
  };
}

export function withEffectiveDate(text: string, isoDate: string): string {
  return text.replace(/<p class="updated">Effective [^<]*<\/p>/, effectiveLine(isoDate));
}

export function nextRevision(
  revisions: readonly Revision[],
  pages: Record<DocumentName, string>,
  effectiveDate: string,
  summary: string,
): Revision {
  const fingerprints = Object.fromEntries(DOCUMENTS.map((name) => [name, fingerprint(pages[name])])) as Record<DocumentName, string>;
  return { revision: revisions.length + 1, effectiveDate, summary, fingerprints };
}
