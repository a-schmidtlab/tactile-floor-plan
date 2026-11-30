// Tests for tools/check-repo.mjs: each test builds a small temporary git repository
// and introduces exactly one kind of violation.

import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { checkRepo, parseNotices } from "../../tools/check-repo.mjs";
import { sha256 } from "../../tools/vendor.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const temps = [];
after(() => temps.forEach((d) => rmSync(d, { recursive: true, force: true })));

function git(cwd, args, author = "a-schmidtlab") {
  return execFileSync("git", [
    "-c", `user.name=${author}`, "-c", "user.email=test@example.org",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args,
  ], { cwd, encoding: "utf8" });
}

/** A minimal valid repository with one commit. */
function makeRepo() {
  const dir = mkdtempSync(path.join(tmpdir(), "tfp-check-"));
  temps.push(dir);
  git(dir, ["init", "-q", "-b", "main"]);
  copyFileSync(path.join(ROOT, "LICENSE"), path.join(dir, "LICENSE"));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: "x", license: "MIT", author: "schmidtlab" }));
  writeFileSync(path.join(dir, "README.md"), "# Test\n");
  mkdirSync(path.join(dir, "docs"));
  writeFileSync(path.join(dir, "docs", "index.md"), "Docs\n");
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-q", "-m", "Initial commit"]);
  return dir;
}

function put(dir, file, content = "x\n") {
  mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
  writeFileSync(path.join(dir, file), content);
  git(dir, ["add", "-f", file]);
}

const rules = (findings) => findings.map((f) => f.rule);
const run = (dir, extra = {}) => checkRepo({ cwd: dir, denylist: undefined, ...extra });

test("clean repository passes", () => {
  assert.deepEqual(run(makeRepo()), []);
});

test("repository without commits is checked by its index", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "tfp-check-"));
  temps.push(dir);
  git(dir, ["init", "-q"]);
  put(dir, "NOTES.md");
  assert.deepEqual(rules(run(dir)).sort(), ["layout", "license"]); // unlisted file, LICENSE missing
});

test("unlisted dot-folder fails", () => {
  const dir = makeRepo();
  put(dir, ".vscode/settings.json", "{}");
  const f = run(dir);
  assert.ok(f.some((x) => x.rule === "layout" && x.where === ".vscode/settings.json"));
});

test("dot-folder below an allowed folder fails", () => {
  const dir = makeRepo();
  put(dir, "tools/.secret/config.json", "{}");
  assert.deepEqual(rules(run(dir)), ["layout"]);
});

test("unlisted root file fails", () => {
  const dir = makeRepo();
  put(dir, "NOTES.md");
  assert.deepEqual(rules(run(dir)), ["layout"]);
});

test("unlisted top-level folder fails", () => {
  const dir = makeRepo();
  put(dir, "misc/a.txt");
  assert.deepEqual(rules(run(dir)), ["layout"]);
});

test("allowed dot-paths pass (.github, OpenSpec metadata, .gitkeep)", () => {
  const dir = makeRepo();
  put(dir, ".github/workflows/ci.yml", "name: ci\n");
  put(dir, ".github/ISSUE_TEMPLATE/bug_report.yml", "name: bug\n");
  put(dir, ".github/pull_request_template.md");
  put(dir, "openspec/changes/some-change/.openspec.yaml", "schema: spec-driven\n");
  put(dir, "openspec/specs/.gitkeep", "");
  assert.deepEqual(run(dir), []);
});

test("model files outside fixtures/synthetic fail", () => {
  const dir = makeRepo();
  put(dir, "docs/plan.IFC");
  put(dir, "tests/drawing.pdf");
  put(dir, "fixtures/synthetic/apartment.ifc");
  const f = run(dir);
  assert.deepEqual(f.map((x) => x.where).sort(), ["docs/plan.IFC", "tests/drawing.pdf"]);
  assert.ok(f.every((x) => x.rule === "model-file"));
});

test("files over 5 MB fail unless allowlisted", () => {
  const dir = makeRepo();
  put(dir, "tools/big.bin", Buffer.alloc(5 * 1024 * 1024 + 1));
  const f = run(dir);
  assert.deepEqual(rules(f), ["size"]);
  assert.match(f[0].message, /MB/);
});

test("co-author trailer fails", () => {
  const dir = makeRepo();
  put(dir, "docs/a.md");
  git(dir, ["commit", "-q", "-m", "Add a\n\nCo-Authored-By: Someone <s@example.org>"]);
  const f = run(dir);
  assert.deepEqual(rules(f), ["co-author"]);
});

test("foreign author fails", () => {
  const dir = makeRepo();
  put(dir, "docs/a.md");
  git(dir, ["commit", "-q", "-m", "Add a"], "someone-else");
  assert.deepEqual(rules(run(dir)), ["author"]);
});

test("wrong copyright holder fails", () => {
  const dir = makeRepo();
  put(dir, "LICENSE", "MIT License\n\nCopyright (c) 2026 Someone Else\n");
  assert.deepEqual(rules(run(dir)), ["license"]);
});

test("second copyright holder fails", () => {
  const dir = makeRepo();
  put(dir, "LICENSE", "MIT License\n\nCopyright (c) 2026 schmidtlab\nCopyright (c) 2026 Someone Else\n");
  assert.deepEqual(rules(run(dir)), ["license"]);
});

test("package.json must declare MIT and schmidtlab", () => {
  const dir = makeRepo();
  put(dir, "package.json", JSON.stringify({ license: "ISC", author: "schmidtlab" }));
  assert.deepEqual(rules(run(dir)), ["license"]);
});

test("modified vendored file fails the checksum", () => {
  const dir = makeRepo();
  put(dir, "app/vendor/earcut.mjs", "export default 1;\n");
  put(dir, "app/vendor/CHECKSUMS", `${sha256(Buffer.from("something else"))}  earcut.mjs\n`);
  const f = run(dir);
  assert.ok(f.some((x) => x.rule === "vendor" && /checksum differs/.test(x.message)));
});

test("unknown file in app/vendor fails", () => {
  const dir = makeRepo();
  put(dir, "app/vendor/extra.js");
  assert.ok(run(dir).some((x) => x.rule === "vendor" && x.where === "app/vendor/extra.js" && /does not belong/.test(x.message)));
});

test("notice version drift fails and names the component", () => {
  const dir = makeRepo();
  put(dir, "app/vendor/earcut.mjs");
  put(dir, "package.json", JSON.stringify({ license: "MIT", author: "schmidtlab", devDependencies: { earcut: "3.2.4" } }));
  put(dir, "THIRD_PARTY_NOTICES.md",
    "| Component | npm package | Version | License |\n|---|---|---|---|\n| earcut | earcut | 3.0.0 | ISC |\n");
  const f = run(dir).filter((x) => x.rule === "notices");
  assert.ok(f.some((x) => /earcut: version 3\.0\.0 differs from package\.json 3\.2\.4/.test(x.message)));
});

test("parseNotices reads package, version and license", () => {
  const rows = parseNotices("| A | pkg-a | 1.2.3 | MIT | src |\n| B | pkg-b | 0.0.78 | MPL-2.0 | src |\n| x | y | z | w |\n");
  assert.deepEqual(rows.get("pkg-a"), { version: "1.2.3", license: "MIT" });
  assert.equal(rows.get("pkg-b").version, "0.0.78");
  assert.equal(rows.has("y"), false);
});

test("private denylist: files, paths and commit messages, without printing the term", () => {
  const dir = makeRepo();
  const list = path.join(dir, "..", `denylist-${path.basename(dir)}.txt`);
  temps.push(list);
  writeFileSync(list, "# comment\nAcmeTower\nZX9\n");
  put(dir, "docs/a.md", "Modelled after the acmetower project.\n");
  put(dir, "docs/ok.md", "Hash 1ZX9a and xZX9 are not whole words.\n");
  git(dir, ["commit", "-q", "-m", "Notes for ZX9"]);
  const f = run(dir, { denylist: list });
  assert.deepEqual(f.map((x) => `${x.rule}:${x.where.length === 10 ? "commit" : x.where}`).sort(),
    ["private-term:commit", "private-term:docs/a.md"]);
  for (const x of f) assert.doesNotMatch(x.message, /acmetower|zx9/i);
});

test("private denylist: a marked acknowledgement line in README.md is the only exception", () => {
  const dir = makeRepo();
  const list = path.join(dir, "..", `denylist-${path.basename(dir)}.txt`);
  temps.push(list);
  writeFileSync(list, "AcmeTower\n");
  put(dir, "README.md", "# Test\n\nThanks to AcmeTower for the idea. <!-- denylist-exception: acknowledgement -->\n");
  put(dir, "docs/a.md", "Thanks to AcmeTower. <!-- denylist-exception: acknowledgement -->\n");
  git(dir, ["commit", "-q", "-m", "Add thanks"]);
  assert.deepEqual(run(dir, { denylist: list }).map((x) => `${x.rule}:${x.where}`), ["private-term:docs/a.md"]);
  put(dir, "README.md", "# Test\n\nThanks to AcmeTower for the idea.\n");
  git(dir, ["commit", "-q", "-m", "Remove marker"]);
  assert.ok(run(dir, { denylist: list }).some((x) => x.where === "README.md"), "without the marker the line is found");
});

test("missing denylist file is reported", () => {
  const dir = makeRepo();
  assert.deepEqual(rules(run(dir, { denylist: path.join(dir, "nope.txt") })), ["denylist"]);
});

test("this repository passes", () => {
  assert.deepEqual(checkRepo({ cwd: ROOT, denylist: undefined }), []);
});
