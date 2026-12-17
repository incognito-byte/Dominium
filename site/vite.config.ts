import { resolve } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import {
  AGREEMENT_FILE,
  DOCUMENTS,
  HISTORY_FILE,
  REVISIONS_FILE,
  agreementRecord,
  archivedPage,
  checkRevisions,
  publishedHistory,
  todayUtc,
} from "./scripts/agreement.ts";
import { readRevisions, siteFiles } from "./scripts/site-files.ts";

const siteRoot = import.meta.dirname;
const page = (name: string) => resolve(siteRoot, name);
const revisions = readRevisions(siteRoot);

const archivedInputs = Object.fromEntries(
  revisions.flatMap(({ revision }) =>
    DOCUMENTS.map((name) => [`${name}-${revision}`, page(archivedPage(name, revision))]),
  ),
);

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

function agreementRecordPlugin(): Plugin {
  return {
    name: "dominium-agreement-record",
    apply: "build",
    buildStart() {
      const errors = checkRevisions(revisions, siteFiles(siteRoot), todayUtc());
      if (errors.length > 0) this.error(`The legal documents and ${REVISIONS_FILE} do not match:\n${errors.join("\n")}`);
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: AGREEMENT_FILE, source: json(agreementRecord(revisions)) });
      this.emitFile({ type: "asset", fileName: HISTORY_FILE, source: json(publishedHistory(revisions)) });
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [agreementRecordPlugin()],
  build: {
    rolldownOptions: {
      input: {
        main: page("index.html"),
        privacy: page("privacy.html"),
        terms: page("terms.html"),
        licenses: page("licenses.html"),
        ...archivedInputs,
      },
    },
  },
  test: {
    environment: "node",
  },
});
