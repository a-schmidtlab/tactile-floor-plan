#!/usr/bin/env node
// Downloads the public IFC test models listed in fixtures/public-models.json into
// fixtures/public/ (git-ignored) and verifies their SHA-256 checksums.
//
//   node tools/fetch-fixtures.mjs                  all models
//   node tools/fetch-fixtures.mjs duplex.ifc …     selected models
//   node tools/fetch-fixtures.mjs --from <dir>     copy from a local folder instead of downloading
//   node tools/fetch-fixtures.mjs --check          only verify what is present, download nothing
//
// Files that are already present with the right checksum are left alone, so a second run
// works offline.

import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const MANIFEST = path.join(ROOT, "fixtures", "public-models.json");
export const PUBLIC_DIR = path.join(ROOT, "fixtures", "public");

export function readManifest() {
  return JSON.parse(readFileSync(MANIFEST, "utf8"));
}

/** Absolute path of a public model, or null when it is missing or has a wrong checksum. */
export function publicModel(file) {
  const entry = readManifest().models.find((m) => m.file === file);
  if (!entry) throw new Error(`${file} is not listed in fixtures/public-models.json`);
  const p = path.join(PUBLIC_DIR, file);
  return existsSync(p) && sha256File(p) === entry.sha256 ? p : null;
}

export function sha256File(p) {
  return createHash("sha256").update(readFileSync(p)).digest("hex");
}

export function downloadUrl(manifest, model) {
  const src = manifest.sources[model.source];
  const repo = src.repository.replace("https://github.com/", "");
  const rel = [src.folder, model.path].filter(Boolean).join("/");
  return `https://raw.githubusercontent.com/${repo}/${src.commit}/${rel.split("/").map(encodeURIComponent).join("/")}`;
}

async function main() {
  const args = process.argv.slice(2);
  const fromIdx = args.indexOf("--from");
  const from = fromIdx >= 0 ? args.splice(fromIdx, 2)[1] : null;
  const checkOnly = args.includes("--check");
  const wanted = args.filter((a) => !a.startsWith("--"));
  const manifest = readManifest();
  const models = wanted.length ? manifest.models.filter((m) => wanted.includes(m.file)) : manifest.models;
  const unknown = wanted.filter((w) => !manifest.models.some((m) => m.file === w));
  if (unknown.length) throw new Error(`Not in manifest: ${unknown.join(", ")}`);
  mkdirSync(PUBLIC_DIR, { recursive: true });

  let failed = 0;
  for (const m of models) {
    const target = path.join(PUBLIC_DIR, m.file);
    if (existsSync(target) && sha256File(target) === m.sha256) {
      console.log(`ok        ${m.file}`);
      continue;
    }
    if (checkOnly) {
      console.log(`missing   ${m.file}`);
      failed++;
      continue;
    }
    const tmp = `${target}.part`;
    try {
      if (from) {
        copyFileSync(path.join(from, m.file), tmp);
      } else {
        const res = await fetch(downloadUrl(manifest, m));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
      }
      const sum = sha256File(tmp);
      if (sum !== m.sha256) throw new Error(`checksum mismatch (${sum.slice(0, 12)}…)`);
      renameSync(tmp, target);
      console.log(`${from ? "copied" : "fetched"}   ${m.file}`);
    } catch (e) {
      console.error(`FAILED    ${m.file}: ${e.message}`);
      failed++;
    }
  }
  if (failed) {
    console.error(`${failed} model(s) unavailable`);
    process.exit(1);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
