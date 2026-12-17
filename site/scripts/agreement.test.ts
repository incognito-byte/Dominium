import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  agreementRecord,
  archivedCopy,
  checkAgainstPublished,
  checkRevisions,
  fetchPublishedHistory,
  publishedHistory,
  todayUtc,
  effectiveLine,
  fingerprint,
  nextRevision,
  withEffectiveDate,
  type Revision,
} from "./agreement.ts";
import { readRevisions, siteFiles } from "./site-files.ts";

const TODAY = "2026-12-20";

const page = (body: string, date = "2026-12-17") => `<main>${effectiveLine(date)}${body}</main>`;

function siteWith(files: Record<string, string>) {
  return { read: (fileName: string) => files[fileName] ?? null, list: () => Object.keys(files) };
}

function revisionFor(revision: number, terms: string, privacy: string, effectiveDate = "2026-12-17"): Revision {
  return {
    revision,
    effectiveDate,
    summary: `Revision ${revision}.`,
    fingerprints: {
      terms: fingerprint(archivedCopy("terms", terms, revision)),
      privacy: fingerprint(archivedCopy("privacy", privacy, revision)),
    },
  };
}

describe("checkRevisions", () => {
  const terms = page("terms one");
  const privacy = page("privacy one");
  const published = {
    "terms.html": terms,
    "privacy.html": privacy,
    "terms-1.html": archivedCopy("terms", terms, 1),
    "privacy-1.html": archivedCopy("privacy", privacy, 1),
  };

  it("accepts documents that match the latest revision", () => {
    expect(checkRevisions([revisionFor(1, terms, privacy)], siteWith(published), TODAY)).toEqual([]);
  });

  it("fails when a document changes without a new revision", () => {
    const errors = checkRevisions([revisionFor(1, terms, privacy)], siteWith({ ...published, "terms.html": page("terms two") }), TODAY);
    expect(errors).toEqual([expect.stringContaining("terms.html changed since revision 1")]);
  });

  it("fails when a published revision's copy is edited", () => {
    const errors = checkRevisions([revisionFor(1, terms, privacy)], siteWith({ ...published, "privacy-1.html": page("edited") }), TODAY);
    expect(errors).toEqual([expect.stringContaining("privacy-1.html no longer matches revision 1")]);
  });

  it("fails when a revision's permanent copy is missing", () => {
    const { "terms-1.html": _, ...withoutCopy } = published;
    expect(checkRevisions([revisionFor(1, terms, privacy)], siteWith(withoutCopy), TODAY)).toEqual([
      expect.stringContaining("terms-1.html is missing"),
    ]);
  });

  it("fails when the page's effective date differs from the revision", () => {
    const errors = checkRevisions([revisionFor(1, terms, privacy, "2026-12-18")], siteWith(published), TODAY);
    expect(errors.some((error) => error.includes("must say"))).toBe(true);
  });

  it("requires revision numbers to count up from 1 and dates not to go back", () => {
    const later = page("terms two", "2026-12-10");
    const laterPrivacy = withEffectiveDate(privacy, "2026-12-10");
    const site = siteWith({
      ...published,
      "terms.html": later,
      "privacy.html": laterPrivacy,
      "terms-2.html": archivedCopy("terms", later, 2),
      "privacy-2.html": archivedCopy("privacy", laterPrivacy, 2),
    });
    const second = revisionFor(2, later, laterPrivacy, "2026-12-10");
    expect(checkRevisions([revisionFor(1, terms, privacy), second], site, TODAY)).toEqual([
      "Revision 2 cannot take effect before revision 1.",
    ]);
    expect(checkRevisions([{ ...second, revision: 3 }], site, TODAY)).toEqual(
      expect.arrayContaining([expect.stringContaining("must be revision 1")]),
    );
  });

  it("rejects a revision that takes effect after today", () => {
    const future = revisionFor(1, terms, privacy, "2026-12-21");
    const site = siteWith({
      ...published,
      "terms.html": withEffectiveDate(terms, "2026-12-21"),
      "privacy.html": withEffectiveDate(privacy, "2026-12-21"),
    });
    expect(checkRevisions([future], site, TODAY)).toEqual(
      expect.arrayContaining([expect.stringContaining("takes effect on 2026-12-21, after today (2026-12-20)")]),
    );
  });

  it("accepts a revision that takes effect today", () => {
    expect(checkRevisions([revisionFor(1, terms, privacy)], siteWith(published), "2026-12-17")).toEqual([]);
  });

  it("needs at least one revision", () => {
    expect(checkRevisions([], siteWith({}), TODAY)).toEqual(["There must be at least one agreement revision."]);
  });

  it("fails when the history is shorter than the revisions already copied", () => {
    const site = siteWith({ ...published, "terms-2.html": page("terms two"), "privacy-2.html": privacy });
    expect(checkRevisions([revisionFor(1, terms, privacy)], site, TODAY)).toEqual([
      expect.stringContaining("terms-2.html has no entry"),
      expect.stringContaining("privacy-2.html has no entry"),
    ]);
  });

  it("fails when the history is empty but revision copies exist", () => {
    expect(checkRevisions([], siteWith(published), TODAY)).toEqual([
      "There must be at least one agreement revision.",
      expect.stringContaining("terms-1.html has no entry"),
      expect.stringContaining("privacy-1.html has no entry"),
    ]);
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

describe("archivedCopy", () => {
  const terms = page('<a href="./privacy.html">Privacy Policy</a><footer><a href="./privacy.html">Privacy</a><a href="./terms.html">Terms</a><a href="./licenses.html">Licenses</a></footer>');

  it("links each permanent copy to the matching copy of the other document", () => {
    const copy = archivedCopy("terms", terms, 2);
    expect(copy).not.toContain('href="./privacy.html"');
    expect(copy.match(/href="\.\/privacy-2\.html"/g)).toHaveLength(2);
    expect(copy).toContain('<a href="./terms-2.html">Terms</a>');
    expect(copy).toContain('href="./licenses.html"');
  });

  it("says which revision it is and links to the current version", () => {
    expect(archivedCopy("terms", terms, 2)).toContain(
      '<p class="revision-note">This is revision 2, kept as it was published. <a href="./terms.html">Read the current version</a>.</p>',
    );
    expect(archivedCopy("privacy", page(""), 1)).toContain('<a href="./privacy.html">Read the current version</a>');
  });
});

describe("publishedHistory", () => {
  it("lists every revision with its permanent links", () => {
    const first = revisionFor(1, "a", "b");
    expect(publishedHistory([first])).toEqual([
      {
        ...first,
        documents: {
          terms: "https://incognito-byte.github.io/Dominium/terms-1.html",
          privacy: "https://incognito-byte.github.io/Dominium/privacy-1.html",
        },
      },
    ]);
  });
});

describe("checkAgainstPublished", () => {
  const first = revisionFor(1, "a", "b");
  const second = revisionFor(2, "c", "b");

  it("accepts a local history that extends the published one", () => {
    expect(checkAgainstPublished([first, second], [first])).toEqual([]);
  });

  it("fails when a published revision was removed", () => {
    expect(checkAgainstPublished([first], [first, second])).toEqual([
      expect.stringContaining("Revision 2 is published but missing"),
    ]);
  });

  it("fails when a published revision was given different text", () => {
    const reused = revisionFor(2, "different", "b");
    expect(checkAgainstPublished([first, reused], [first, second])).toEqual([
      expect.stringContaining("Revision 2 in legal-revisions.json differs"),
    ]);
  });
});

describe("fetchPublishedHistory", () => {
  const responses = (map: Record<string, { status: number; text: string }>) => async (url: string) =>
    map[url.split("/").pop()!] ?? { status: 404, text: "" };

  it("reads the published history", async () => {
    const history = [revisionFor(1, "a", "b")];
    const fetchText = responses({ "agreement-history.json": { status: 200, text: JSON.stringify(history) } });
    await expect(fetchPublishedHistory(fetchText)).resolves.toEqual(history);
  });

  it("treats a site with no agreement yet as having no history", async () => {
    await expect(fetchPublishedHistory(responses({}))).resolves.toEqual([]);
  });

  it("refuses to continue when the record is published but the history is not", async () => {
    const fetchText = responses({ "agreement.json": { status: 200, text: "{}" } });
    await expect(fetchPublishedHistory(fetchText)).rejects.toThrow("Cannot check the published revisions");
  });

  it("refuses to continue when the history cannot be read", async () => {
    const fetchText = responses({ "agreement-history.json": { status: 503, text: "" } });
    await expect(fetchPublishedHistory(fetchText)).rejects.toThrow("HTTP 503");
  });
});

describe("todayUtc", () => {
  it("gives the UTC calendar date", () => {
    expect(todayUtc(new Date("2026-12-17T23:30:00-08:00"))).toBe("2026-12-18");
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
    expect(checkRevisions(readRevisions(siteRoot), siteFiles(siteRoot), todayUtc())).toEqual([]);
  });

  it("refuses to start a new history when the history file is missing", () => {
    expect(() => readRevisions(join(import.meta.dirname, "missing-site"))).toThrow("restore it from git");
  });
});
