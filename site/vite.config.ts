import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import {
  AGREEMENT_FILE,
  DOCUMENTS,
  REVISIONS_FILE,
  agreementRecord,
  archivedPage,
  checkRevisions,
  type Revision,
} from "./scripts/agreement.ts";

const page = (name: string) => resolve(import.meta.dirname, name);

function readPage(fileName: string): string | null {
  const path = page(fileName);
  return existsSync(path) ? readFileSync(path, "utf8") : null;
}

const revisions: Revision[] = JSON.parse(readFileSync(page(REVISIONS_FILE), "utf8"));

const archivedInputs = Object.fromEntries(
  revisions.flatMap(({ revision }) =>
    DOCUMENTS.map((name) => [`${name}-${revision}`, page(archivedPage(name, revision))]),
  ),
);

function agreementRecordPlugin(): Plugin {
  return {
    name: "dominium-agreement-record",
    apply: "build",
    buildStart() {
      const errors = checkRevisions(revisions, readPage);
      if (errors.length > 0) this.error(`The legal documents and ${REVISIONS_FILE} do not match:\n${errors.join("\n")}`);
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: AGREEMENT_FILE,
        source: `${JSON.stringify(agreementRecord(revisions), null, 2)}\n`,
      });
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
