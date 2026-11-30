#!/usr/bin/env node
// Checks that relative links in tracked Markdown files point to existing files or folders.
// External links (http, https, mailto) are not fetched: the check must work offline.
//
//   node tools/check-links.mjs [--cwd <dir>]

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const INLINE = /!?\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g;
const REFERENCE = /^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+.*)?$/gm;

/** Link targets in a Markdown text, without code blocks and inline code. */
export function linkTargets(markdown) {
  const text = markdown.replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  return [...text.matchAll(INLINE), ...text.matchAll(REFERENCE)].map((m) => m[1]);
}

/** Returns broken relative links as { file, target }. */
export function checkLinks({ cwd = process.cwd() } = {}) {
  const files = execFileSync("git", ["ls-files", "-z", "*.md"], { cwd, encoding: "utf8" }).split("\0").filter(Boolean);
  const broken = [];
  for (const file of files) {
    if (!existsSync(path.join(cwd, file))) continue;
    for (const target of linkTargets(readFileSync(path.join(cwd, file), "utf8"))) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("#")) continue; // external or same-page anchor
      const clean = decodeURIComponent(target.split("#")[0].split("?")[0]);
      const resolved = clean.startsWith("/") ? path.join(cwd, clean) : path.join(cwd, path.dirname(file), clean);
      if (!existsSync(resolved)) broken.push({ file, target });
    }
  }
  return broken;
}

function main() {
  const i = process.argv.indexOf("--cwd");
  const broken = checkLinks({ cwd: i > 0 ? process.argv[i + 1] : process.cwd() });
  if (!broken.length) {
    console.log("check-links: OK");
    return;
  }
  for (const b of broken) console.error(`${b.file}: broken link ${b.target}`);
  console.error(`check-links: ${broken.length} broken link(s)`);
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
