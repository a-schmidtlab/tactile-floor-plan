#!/usr/bin/env node
// Release notes for a version from CHANGELOG.md (the section "## [x.y.z] – date" up to the next
// section; for a pre-release also the section of x.y.z or "Unreleased"), followed by download and
// checksum instructions.
//
//   node tools/release-notes.mjs <version> [--out file]
//
// Exits with an error when the changelog has no section for the version, so that a release cannot
// be made without one.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HOSTED_URL = "https://a-schmidtlab.github.io/tactile-floor-plan/";

/** The changelog section of a version (without its heading), or null. */
export function changelogSection(text, version) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => new RegExp(`^## \\[${version.replace(/[.+-]/g, "\\$&")}\\]`).test(l));
  if (start < 0) return null;
  let end = lines.findIndex((l, i) => i > start && /^## /.test(l));
  if (end < 0) end = lines.length;
  return lines.slice(start + 1, end).join("\n").replace(/\n\[[^\]]+\]: \S+\s*$/gm, "").trim();
}

export function releaseNotes(version, changelog) {
  // a pre-release (1.0.0-rc.1) uses its own section, else that of 1.0.0, else "Unreleased"
  const pre = version.includes("-");
  const section = changelogSection(changelog, version)
    ?? (pre ? changelogSection(changelog, version.split("-")[0]) ?? changelogSection(changelog, "Unreleased") : null);
  if (section == null) throw new Error(`CHANGELOG.md has no section for ${version}`);
  return `${section}

## Download

- **tactile-floor-plan.html** – the whole app in one file. Save it and open it in a current Chrome, Edge, Firefox or Safari; it works offline. Your files are processed on your computer and never uploaded.
- Or use the hosted version: ${HOSTED_URL} (the same file).
- Check the download: the SHA-256 checksum of the file must equal the one in **tactile-floor-plan.html.sha256** (\`sha256sum tactile-floor-plan.html\` on Linux, \`shasum -a 256 tactile-floor-plan.html\` on macOS, \`Get-FileHash tactile-floor-plan.html\` in PowerShell).

Braille must be proof-read by a braille reader before a model is used.
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const version = process.argv[2];
  if (!version) { console.error("usage: node tools/release-notes.mjs <version> [--out file]"); process.exit(2); }
  const i = process.argv.indexOf("--out");
  const notes = releaseNotes(version, readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8"));
  if (i > 0) writeFileSync(process.argv[i + 1], notes);
  else process.stdout.write(notes);
}
