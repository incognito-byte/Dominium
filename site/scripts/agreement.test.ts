import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  REVISIONS_FILE,
  agreementRecord,
  checkRevisions,
  effectiveLine,
  fingerprint,
  nextRevision,
  withEffectiveDate,
  type Revision,
} from "./agreement.ts";

const page = (body: string, date = "2026-12-17") => `<main>${effectiveLine(date)}${body}</main>`;

function siteWith(files: Record<string, string>) {
  return (fileName: string) => files[fileName] ?? null;
}

function revisionFor(revision: number, terms: string, privacy: string, effectiveDate = "2026-12-17"): Revision {
  return {
    revision,
    effectiveDate,
    summary: `Revision ${revision}.`,
    fingerprints: { terms: fingerprint(terms), privacy: fingerprint(privacy) },
  };
}

describe("checkRevisions", () => {
  const terms = page("terms one");
  const privacy = page("privacy one");
  const published = {
    "terms.html": terms,
    "privacy.html": privacy,
    "terms-1.html": terms,
    "privacy-1.html": privacy,
  };

  it("accepts documents that match the latest revision", () => {
    expect(checkRevisions([revisionFor(1, terms, privacy)], siteWith(published))).toEqual([]);
  });

  it("fails when a document changes without a new revision", () => {
    const errors = checkRevisions([revisionFor(1, terms, privacy)], siteWith({ ...published, "terms.html": page("terms two") }));
    expect(errors).toEqual([expect.stringContaining("terms.html changed since revision 1")]);
  });

  it("fails when a published revision's copy is edited", () => {
    const errors = checkRevisions([revisionFor(1, terms, privacy)], siteWith({ ...published, "privacy-1.html": page("edited") }));
    expect(errors).toEqual([expect.stringContaining("privacy-1.html no longer matches revision 1")]);
  });

  it("fails when a revision's permanent copy is missing", () => {
    const { "terms-1.html": _, ...withoutCopy } = published;
    expect(checkRevisions([revisionFor(1, terms, privacy)], siteWith(withoutCopy))).toEqual([
      expect.stringContaining("terms-1.html is missing"),
    ]);
  });

  it("fails when the page's effective date differs from the revision", () => {
    const errors = checkRevisions([revisionFor(1, terms, privacy, "2026-12-18")], siteWith(published));
    expect(errors.some((error) => error.includes("must say"))).toBe(true);
  });

  it("requires revision numbers to count up from 1 and dates not to go back", () => {
    const later = page("terms two", "2026-12-10");
    const site = siteWith({ ...published, "terms.html": later, "privacy.html": withEffectiveDate(privacy, "2026-12-10"), "terms-2.html": later, "privacy-2.html": withEffectiveDate(privacy, "2026-12-10") });
    const second = revisionFor(2, later, withEffectiveDate(privacy, "2026-12-10"), "2026-12-10");
    expect(checkRevisions([revisionFor(1, terms, privacy), second], site)).toEqual([
      "Revision 2 cannot take effect before revision 1.",
    ]);
    expect(checkRevisions([{ ...second, revision: 3 }], site)).toEqual([expect.stringContaining("must be revision 1")]);
  });

  it("needs at least one revision", () => {
    expect(checkRevisions([], siteWith(published))).toEqual(["There must be at least one agreement revision."]);
  });
});

describe("agreementRecord", () => {
  it("publishes the latest revision with permanent links to its documents", () => {
    const first = revisionFor(1, "a", "b");
    const second = revisionFor(2, "c", "d", "2027-01-15");
    expect(agreementRecord([first, second])).toEqual({
      revision: 2,
      effectiveDate: "2027-01-15",
      summary: "Revision 2.",
      documents: {
        terms: "https://incognito-byte.github.io/Dominium/terms-2.html",
        privacy: "https://incognito-byte.github.io/Dominium/privacy-2.html",
      },
    });
  });
});

describe("nextRevision", () => {
  it("numbers the next revision and fingerprints the documents as given", () => {
    const revision = nextRevision([revisionFor(1, "a", "b")], { terms: "c", privacy: "b" }, "2027-01-15", "Clearer refunds.");
    expect(revision).toEqual({
      revision: 2,
      effectiveDate: "2027-01-15",
      summary: "Clearer refunds.",
      fingerprints: { terms: fingerprint("c"), privacy: fingerprint("b") },
    });
  });
});

describe("withEffectiveDate", () => {
  it("rewrites the effective date line", () => {
    expect(withEffectiveDate(page("x"), "2027-01-05")).toContain("Effective January 5, 2027");
  });
});

describe("the published site", () => {
  it("keeps its legal documents in step with the agreement revisions", () => {
    const siteRoot = join(import.meta.dirname, "..");
    const revisions: Revision[] = JSON.parse(readFileSync(join(siteRoot, REVISIONS_FILE), "utf8"));
    const errors = checkRevisions(revisions, (file) => {
      const path = join(siteRoot, file);
      return existsSync(path) ? readFileSync(path, "utf8") : null;
    });
    expect(errors).toEqual([]);
  });
});
