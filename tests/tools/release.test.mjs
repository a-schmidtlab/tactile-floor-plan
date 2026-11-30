// Tests of the release tooling and of the user documentation that every release needs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { changelogSection, releaseNotes } from "../../tools/release-notes.mjs";
import { MESSAGES } from "../../app/js/core/warnings.js";

const ROOT = new URL("../../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

test("release notes: the changelog section of the version, then download and checksum notes", () => {
  const log = "# Changelog\n\n## [Unreleased]\n\n## [1.2.0] – 2026-12-01\n\n### Added\n\n- A thing.\n\n## [1.1.0] – 2026-11-01\n\n- Old.\n";
  assert.equal(changelogSection(log, "1.2.0"), "### Added\n\n- A thing.");
  const notes = releaseNotes("1.2.0", log);
  assert.match(notes, /^### Added/);
  assert.match(notes, /tactile-floor-plan\.html\.sha256/);
  assert.match(notes, /never uploaded/);
  assert.throws(() => releaseNotes("9.9.9", log), /no section for 9\.9\.9/);
  assert.match(releaseNotes("1.2.0-rc.1", log), /A thing/, "pre-release uses the section of the version");
  assert.match(releaseNotes("2.0.0-rc.1", "## [Unreleased]\n\n- Next.\n"), /Next/, "or Unreleased");
});

test("troubleshooting: every warning code of the core has an entry", () => {
  const text = read("docs/troubleshooting.md");
  const missing = Object.keys(MESSAGES).filter((code) => !text.includes(`\`${code}\``));
  assert.deepEqual(missing, []);
});

test("README and step 1 state that files are processed locally and never uploaded", () => {
  assert.match(read("README.md"), /processed on your computer and never uploaded/);
  assert.match(read("app/index.html"), /data-i18n="step\.load\.privacy"/);
  assert.match(JSON.parse(read("app/i18n/en.json"))["step.load.privacy"], /never uploaded/);
});
