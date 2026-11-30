#!/usr/bin/env node
// Checks that code, comments and documentation are English: reports lines with German umlauts or
// common German words. Language data is exempt: profile files, braille tables, test data, the
// OpenSpec plans and lines marked with "lang-ok" (for example German keywords that are data).
//
//   node tools/check-language.mjs [--cwd <dir>]

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const EXEMPT = [
  /^app\/vendor\//, /^app\/profiles\/(room-types|abbreviations|classification)\//, /^app\/js\/core\/braille\/[a-z-]+\.js$/, /^app\/i18n\/(?!en\.json)/,
  /^fixtures\//, /^tests\//, /^openspec\//, /^tools\/licenses\//, /^tools\/check-language\.mjs$/, /^package-lock\.json$/,
];
const EXTENSIONS = /\.(js|mjs|md|json|yml|yaml|html|css)$/;

// frequent German function words and project terms of the predecessor
const WORDS = ["der", "die", "das", "und", "nicht", "für", "mit", "ist", "eine", "einer", "wird", "werden", "oder", "auch", "nur",
  "wenn", "dann", "sonst", "ohne", "beim", "zum", "zur", "aus", "bei", "noch", "schon", "alle", "jede", "jeder",
  "Geschoss", "Raum", "Räume", "Wand", "Wände", "Fliese", "Fliesen", "Leitweg", "Leitwege", "Platte", "Platten",
  "Nase", "Nasen", "Schnitt", "Treppe", "Fenster", "Tür", "Ergebnis", "Einstellungen", "Hinweis", "Warnung"];
const WORD_RE = new RegExp(`(?<![\\p{L}])(${WORDS.join("|")})(?![\\p{L}])`, "u");
const UMLAUT_RE = /[äöüÄÖÜß]/;

export function checkLanguage({ cwd = process.cwd() } = {}) {
  const files = execFileSync("git", ["ls-files", "-z"], { cwd, encoding: "utf8" }).split("\0").filter(Boolean);
  const findings = [];
  for (const f of files) {
    if (!EXTENSIONS.test(f) || EXEMPT.some((re) => re.test(f))) continue;
    let text;
    try { text = readFileSync(path.join(cwd, f), "utf8"); } catch { continue; }
    text.split(/\r?\n/).forEach((line, i) => {
      if (line.includes("lang-ok")) return;
      const m = UMLAUT_RE.exec(line) || WORD_RE.exec(line);
      if (m) findings.push({ file: f, line: i + 1, match: m[0], text: line.trim().slice(0, 120) });
    });
  }
  return findings;
}

function main() {
  const i = process.argv.indexOf("--cwd");
  const findings = checkLanguage({ cwd: i > 0 ? process.argv[i + 1] : process.cwd() });
  if (!findings.length) { console.log("check-language: OK"); return; }
  for (const f of findings) console.error(`${f.file}:${f.line}: "${f.match}"  ${f.text}`);
  console.error(`check-language: ${findings.length} line(s) look German (mark intended language data with "lang-ok")`);
  process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
