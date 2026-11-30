#!/usr/bin/env node
// Repository check: enforces what may be committed to this repository.
// See openspec specs `repository-hygiene` and `licensing`.
//
//   node tools/check-repo.mjs [--cwd <dir>] [--range <git revision range>]
//
// Environment:
//   TFP_PRIVATE_DENYLIST  optional path to a file with one term per line (# = comment).
//                         Tracked files, paths and commit messages must not contain
//                         any term. Matched terms are never printed, only their line number.
//                         Exception: a line of README.md that carries the marker
//                         "<!-- denylist-exception: acknowledgement -->" (deliberate public thanks).
//
// Exit code 0 = clean, 1 = violations found, 2 = the check itself failed.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COMPONENTS, sha256 } from "./vendor.mjs";

/** Top-level folders that may be tracked. */
export const ALLOWED_DIRS = ["app", "docs", "fixtures", "openspec", "tests", "tools"];

/** Files that may be tracked in the repository root. */
export const ALLOWED_ROOT_FILES = [
  "README.md", "LICENSE", "CHANGELOG.md", "CONTRIBUTING.md", "SECURITY.md",
  "CODE_OF_CONDUCT.md", "THIRD_PARTY_NOTICES.md", "package.json", "package-lock.json",
  ".gitignore", ".gitattributes", ".editorconfig",
];

/** Tracked paths whose name starts with a dot must match one of these. */
export const ALLOWED_DOT_PATHS = [
  /^\.gitignore$/, /^\.gitattributes$/, /^\.editorconfig$/,
  /^\.github\/workflows\/[^/]+\.ya?ml$/,
  /^\.github\/ISSUE_TEMPLATE\/[^/]+\.(md|ya?ml)$/,
  /^\.github\/pull_request_template\.md$/,
  /(^|\/)\.gitkeep$/,
  /^openspec\/changes\/(archive\/)?[^/]+\/\.openspec\.yaml$/,
];

/** Building models, drawings and print files. */
export const MODEL_EXTENSIONS = [".ifc", ".ifczip", ".ifcxml", ".pdf", ".3mf", ".stl", ".dxf"];
export const MODEL_FOLDERS = ["fixtures/synthetic/", "docs/images/"];

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const LARGE_FILE_ALLOWLIST = ["app/vendor/web-ifc-api.js"];

/** Commit authors allowed in this repository. */
export const ALLOWED_AUTHORS = ["a-schmidtlab"];

/** The only copyright holder of the project's own code. */
export const COPYRIGHT_HOLDER = "schmidtlab";

function git(cwd, args) {
  return execFileSync("git", args, { cwd, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

function trackedFiles(cwd) {
  return git(cwd, ["ls-files", "-z"]).split("\0").filter(Boolean);
}

function commits(cwd, range) {
  try {
    git(cwd, ["rev-parse", "--verify", "-q", "HEAD"]);
  } catch {
    return []; // no commits yet
  }
  const out = git(cwd, ["log", "--format=%H%x1f%an%x1f%B%x1e", range]);
  return out.split("\x1e").map((s) => s.trim()).filter(Boolean).map((s) => {
    const [hash, author, message] = s.split("\x1f");
    return { hash, author, message: message ?? "" };
  });
}

function isBinary(buffer) {
  return buffer.subarray(0, 8192).includes(0);
}

/** Marker for a README line that names a denylisted term on purpose (acknowledgements). */
export const DENYLIST_EXCEPTION = "<!-- denylist-exception: acknowledgement -->";

/** Terms from the private denylist as case-insensitive whole-word patterns. */
export function loadDenylist(file) {
  return readFileSync(file, "utf8").split(/\r?\n/)
    .map((line, i) => ({ line: i + 1, term: line.trim() }))
    .filter((e) => e.term && !e.term.startsWith("#"))
    .map((e) => ({
      line: e.line,
      re: new RegExp(`(?<![\\p{L}\\p{N}])${e.term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu"),
    }));
}

/** Parses the component table in THIRD_PARTY_NOTICES.md: package -> { version, license }. */
export function parseNotices(text) {
  const rows = new Map();
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cells.length >= 4 && /^\d+\.\d+/.test(cells[2])) rows.set(cells[1], { version: cells[2], license: cells[3] });
  }
  return rows;
}

/**
 * Runs all checks. Returns a list of findings { rule, where, message }.
 * @param {{cwd?: string, range?: string, denylist?: string}} options
 */
export function checkRepo({ cwd = process.cwd(), range = "HEAD", denylist = process.env.TFP_PRIVATE_DENYLIST } = {}) {
  const findings = [];
  const add = (rule, where, message) => findings.push({ rule, where, message });
  const files = trackedFiles(cwd);
  const read = (f) => readFileSync(path.join(cwd, f));
  const present = (f) => existsSync(path.join(cwd, f));

  // --- Layout allowlists -------------------------------------------------------------
  for (const f of files) {
    const parts = f.split("/");
    if (parts.length === 1) {
      if (!ALLOWED_ROOT_FILES.includes(f)) add("layout", f, "file is not on the root allowlist");
    } else if (!ALLOWED_DIRS.includes(parts[0]) && parts[0] !== ".github") {
      add("layout", f, `top-level folder "${parts[0]}" is not on the allowlist`);
    }
    if (parts.some((p) => p.startsWith(".")) && !ALLOWED_DOT_PATHS.some((re) => re.test(f))) {
      add("layout", f, "dot-path is not on the allowlist");
    }
  }

  // --- Model files and sizes ----------------------------------------------------------
  for (const f of files) {
    const ext = path.extname(f).toLowerCase();
    if (MODEL_EXTENSIONS.includes(ext) && !MODEL_FOLDERS.some((d) => f.startsWith(d))) {
      add("model-file", f, `${ext} files are only allowed in ${MODEL_FOLDERS.join(", ")}`);
    }
    if (present(f)) {
      const size = statSync(path.join(cwd, f)).size;
      if (size > MAX_FILE_BYTES && !LARGE_FILE_ALLOWLIST.includes(f)) {
        add("size", f, `${(size / 1024 / 1024).toFixed(1)} MB exceeds ${MAX_FILE_BYTES / 1024 / 1024} MB`);
      }
    }
  }

  // --- Authorship ---------------------------------------------------------------------
  const log = commits(cwd, range);
  for (const c of log) {
    if (/^co-authored-by:/im.test(c.message)) add("co-author", c.hash.slice(0, 10), "commit contains a Co-authored-by trailer");
    if (!ALLOWED_AUTHORS.includes(c.author)) add("author", c.hash.slice(0, 10), `author "${c.author}" is not allowed`);
  }

  // --- License ------------------------------------------------------------------------
  if (!files.includes("LICENSE")) {
    add("license", "LICENSE", "missing");
  } else {
    const text = read("LICENSE").toString("utf8");
    const holders = [...text.matchAll(/^Copyright \(c\) [\d\s,-]+ (.+)$/gim)].map((m) => m[1].trim());
    if (!text.startsWith("MIT License")) add("license", "LICENSE", "is not the MIT license");
    if (holders.length !== 1 || holders[0] !== COPYRIGHT_HOLDER) {
      add("license", "LICENSE", `copyright holder must be exactly "${COPYRIGHT_HOLDER}"`);
    }
  }
  let pkg = null;
  if (files.includes("package.json")) {
    pkg = JSON.parse(read("package.json").toString("utf8"));
    if (pkg.license !== "MIT") add("license", "package.json", 'license must be "MIT"');
    if (pkg.author !== COPYRIGHT_HOLDER) add("license", "package.json", `author must be "${COPYRIGHT_HOLDER}"`);
  }

  // --- Vendored libraries and notices -------------------------------------------------
  const vendorFiles = files.filter((f) => f.startsWith("app/vendor/"));
  if (vendorFiles.length) {
    const sums = new Map();
    if (vendorFiles.includes("app/vendor/CHECKSUMS")) {
      for (const line of read("app/vendor/CHECKSUMS").toString("utf8").split("\n").filter(Boolean)) {
        const [hash, name] = line.split(/\s+/);
        sums.set(name, hash);
      }
    } else {
      add("vendor", "app/vendor/CHECKSUMS", "missing");
    }
    const known = new Set(COMPONENTS.flatMap((c) => Object.keys(c.files)));
    for (const f of vendorFiles) {
      const name = f.slice("app/vendor/".length);
      if (name === "CHECKSUMS") continue;
      if (!known.has(name)) add("vendor", f, "file does not belong to a vendored component (tools/vendor.mjs)");
      if (!sums.has(name)) add("vendor", f, "no checksum recorded");
      else if (present(f) && sha256(read(f)) !== sums.get(name)) add("vendor", f, "checksum differs from app/vendor/CHECKSUMS (file was modified)");
    }
    const notices = files.includes("THIRD_PARTY_NOTICES.md")
      ? parseNotices(read("THIRD_PARTY_NOTICES.md").toString("utf8")) : null;
    if (!notices) add("notices", "THIRD_PARTY_NOTICES.md", "missing");
    for (const c of COMPONENTS) {
      for (const name of Object.keys(c.files)) {
        if (!vendorFiles.includes(`app/vendor/${name}`)) add("vendor", `app/vendor/${name}`, `missing file of ${c.name}`);
      }
      const pinned = pkg?.devDependencies?.[c.package];
      if (!pinned || !/^\d+\.\d+\.\d+$/.test(pinned)) add("notices", "package.json", `${c.package} must be pinned to an exact version`);
      if (notices) {
        const row = notices.get(c.package);
        if (!row) add("notices", "THIRD_PARTY_NOTICES.md", `${c.name} (${c.package}) is not listed`);
        else {
          if (pinned && row.version !== pinned) add("notices", "THIRD_PARTY_NOTICES.md", `${c.name}: version ${row.version} differs from package.json ${pinned}`);
          if (!row.license.startsWith(c.license)) add("notices", "THIRD_PARTY_NOTICES.md", `${c.name}: license must be stated as ${c.license}`);
        }
      }
    }
  }

  // --- Private denylist ---------------------------------------------------------------
  if (denylist) {
    if (!existsSync(denylist)) {
      add("denylist", "TFP_PRIVATE_DENYLIST", "file not found");
    } else {
      const terms = loadDenylist(denylist);
      const hit = (text) => terms.find((t) => t.re.test(text));
      for (const f of files) {
        let t = hit(f);
        if (t) { add("private-term", f, `path matches denylist entry on line ${t.line}`); continue; }
        if (f.startsWith("app/vendor/") || !present(f)) continue; // third-party, checksum-verified
        const buf = read(f);
        if (isBinary(buf)) continue;
        let text = buf.toString("utf8");
        if (f === "README.md") text = text.split("\n").filter((l) => !l.includes(DENYLIST_EXCEPTION)).join("\n");
        t = hit(text);
        if (t) add("private-term", f, `content matches denylist entry on line ${t.line}`);
      }
      for (const c of log) {
        const t = hit(c.message);
        if (t) add("private-term", c.hash.slice(0, 10), `commit message matches denylist entry on line ${t.line}`);
      }
    }
  }

  return findings;
}

function main() {
  const args = process.argv.slice(2);
  const opt = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
  let findings;
  try {
    findings = checkRepo({ cwd: opt("--cwd") ?? process.cwd(), range: opt("--range") ?? "HEAD" });
  } catch (e) {
    console.error(`check-repo: ${e.message}`);
    process.exit(2);
  }
  if (!findings.length) {
    console.log("check-repo: OK");
    return;
  }
  for (const f of findings) console.error(`[${f.rule}] ${f.where}: ${f.message}`);
  console.error(`check-repo: ${findings.length} violation(s)`);
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
