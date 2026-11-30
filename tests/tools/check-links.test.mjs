import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { checkLinks, linkTargets } from "../../tools/check-links.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const temps = [];
after(() => temps.forEach((d) => rmSync(d, { recursive: true, force: true })));

test("linkTargets finds inline and reference links but ignores code", () => {
  const md = "See [a](docs/a.md#x) and ![img](img.png \"t\").\n\n`[no](code.md)`\n\n```\n[no](block.md)\n```\n\n[ref]: ../LICENSE\n";
  assert.deepEqual(linkTargets(md), ["docs/a.md#x", "img.png", "../LICENSE"]);
});

test("broken relative links are reported, external and anchors are skipped", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "tfp-links-"));
  temps.push(dir);
  execFileSync("git", ["init", "-q"], { cwd: dir });
  mkdirSync(path.join(dir, "docs"));
  writeFileSync(path.join(dir, "docs", "a.md"), "[ok](../README.md) [bad](missing.md) [web](https://example.org) [top](#top) [mail](mailto:x@example.org)\n");
  writeFileSync(path.join(dir, "README.md"), "[folder](docs/) [file](docs/a.md#section)\n");
  execFileSync("git", ["add", "-A"], { cwd: dir });
  assert.deepEqual(checkLinks({ cwd: dir }), [{ file: "docs/a.md", target: "missing.md" }]);
});

test("this repository has no broken relative links", () => {
  assert.deepEqual(checkLinks({ cwd: ROOT }), []);
});
