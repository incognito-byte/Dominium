import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

const page = (name: string) => resolve(import.meta.dirname, name);

export default defineConfig({
  base: "./",
  build: {
    rolldownOptions: {
      input: {
        main: page("index.html"),
        privacy: page("privacy.html"),
        terms: page("terms.html"),
        licenses: page("licenses.html"),
        conditions: page("conditions.html"),
        confidentialite: page("confidentialite.html"),
      },
    },
  },
  test: {
    environment: "node",
  },
});
