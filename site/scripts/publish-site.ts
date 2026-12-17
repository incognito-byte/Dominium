import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SITE_URL, checkAgainstPublished, fetchFromNetwork, fetchPublishedHistory } from "./agreement.ts";
import { readRevisions } from "./site-files.ts";

const PUBLISHED_BRANCH = "gh-pages";
const SOURCE_BRANCH = "main";

const siteRoot = join(import.meta.dirname, "..");
const dryRun = process.argv.includes("--dry-run");

function git(args: string[], env: NodeJS.ProcessEnv = process.env, cwd = siteRoot): string {
  return execFileSync("git", args, { cwd, env, encoding: "utf8" }).trim();
}

function run(command: string, args: string[]) {
  execFileSync(command, args, { cwd: siteRoot, stdio: "inherit" });
}

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

function requirePublishableCheckout() {
  git(["fetch", "--quiet", "origin", SOURCE_BRANCH, PUBLISHED_BRANCH]);
  if (git(["status", "--porcelain"]) !== "") fail("The checkout has uncommitted changes. Publish only a clean checkout.");
  const head = git(["rev-parse", "HEAD"]);
  const main = git(["rev-parse", `origin/${SOURCE_BRANCH}`]);
  if (head !== main) {
    fail(`HEAD is not origin/${SOURCE_BRANCH}. The site is published only from merged code: check out origin/${SOURCE_BRANCH} first.`);
  }
}

async function requireUnchangedPublishedRevisions() {
  const errors = checkAgainstPublished(readRevisions(siteRoot), await fetchPublishedHistory(fetchFromNetwork));
  if (errors.length > 0) fail(errors.join("\n"));
}

function commitBuild(): string {
  const dist = join(siteRoot, "dist");
  writeFileSync(join(dist, ".nojekyll"), "");
  const indexDirectory = mkdtempSync(join(tmpdir(), "dominium-publish-"));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: join(indexDirectory, "index") };
    git([`--work-tree=${dist}`, "add", "--all"], env, dist);
    const tree = git(["write-tree"], env);
    const source = git(["rev-parse", "--short", "HEAD"]);
    return git(["commit-tree", tree, "-p", `origin/${PUBLISHED_BRANCH}`, "-m", `Publish site from ${SOURCE_BRANCH} ${source}`]);
  } finally {
    rmSync(indexDirectory, { recursive: true, force: true });
  }
}

if (dryRun) git(["fetch", "--quiet", "origin", PUBLISHED_BRANCH]);
else requirePublishableCheckout();
await requireUnchangedPublishedRevisions();
run("pnpm", ["test"]);
run("pnpm", ["run", "build"]);
const commit = commitBuild();

if (dryRun) {
  console.log(`Dry run: built ${commit} on top of origin/${PUBLISHED_BRANCH}. Nothing was pushed.`);
} else {
  git(["push", "origin", `${commit}:refs/heads/${PUBLISHED_BRANCH}`]);
  console.log(`Published ${commit} to ${PUBLISHED_BRANCH}. ${SITE_URL} updates within a few minutes.`);
}
