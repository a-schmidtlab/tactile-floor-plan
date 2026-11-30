#!/usr/bin/env node
// Checks the interface language files (app/i18n/*.json):
//  - every key used in code or HTML exists in en.json (English is the source of truth)
//  - every dynamic key family is complete (warning codes of the core, progress keys, error codes,
//    steps, room types, textures, dimensions, joint directions, tools, themes)
//  - the English text written inline in index.html equals en.json
//  - placeholders are the same in every language
//  - keys missing in other languages are listed (German must be complete; --require <code> fails on gaps)
//
//   node tools/i18n-check.mjs [--require de]

import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "app");

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "vendor") continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith(".js")) out.push(p);
  }
  return out;
}

const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

export async function checkI18n({ require = [] } = {}) {
  const problems = [];
  const catalogues = Object.fromEntries(readdirSync(path.join(APP, "i18n")).filter((f) => f.endsWith(".json"))
    .map((f) => [f.replace(".json", ""), JSON.parse(readFileSync(path.join(APP, "i18n", f), "utf8"))]));
  const en = catalogues.en;
  const exists = (k) => k in en || `${k}.other` in en;

  // static keys in code and HTML
  const ui = walk(path.join(APP, "js")).filter((f) => !f.includes(`${path.sep}core${path.sep}`));
  const used = new Set();
  for (const f of ui) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/\b(?:t|raw|has)\(\s*"([^"]+)"/g)) used.add(m[1]);
    for (const m of s.matchAll(/M\.add\(\s*"([^"]+)"/g)) used.add(m[1]);
    for (const m of s.matchAll(/\bkey: "([^"]+)"/g)) used.add(m[1]);
  }
  const html = readFileSync(path.join(APP, "index.html"), "utf8");
  for (const m of html.matchAll(/data-i18n(?:-html)?="([^"]+)"/g)) used.add(m[1]);
  for (const m of html.matchAll(/data-i18n-attr="([^"]+)"/g)) for (const pair of m[1].split(";")) used.add(pair.split(":")[1]);
  for (const k of used) if (!exists(k)) problems.push(`missing in en.json: ${k}`);

  // dynamic families
  const core = path.join(APP, "js", "core");
  const { MESSAGES } = await import(path.join(core, "warnings.js"));
  const { STEPS, DIMENSIONS, ROOM_TYPES } = await import(path.join(APP, "js", "ui", "state.js"));
  const coreText = walk(core).map((f) => readFileSync(f, "utf8")).join("\n");
  const family = [
    ...Object.keys(MESSAGES).map((c) => `warning.${c}`),
    ...[...coreText.matchAll(/["'](progress\.[\w.]+)["']/g)].map((m) => m[1]),
    ...[...coreText.matchAll(/codedError\("([\w.]+)"/g)].map((m) => `error.${m[1]}`),
    ...[...coreText.matchAll(/this\.code = "([\w.]+)"/g)].map((m) => `error.${m[1]}`),
    ...[...coreText.matchAll(/ProjectFileError\("([\w.]+)"/g)].map((m) => `error.${m[1]}`),
    ...STEPS.flatMap((s) => [`step.${s.id}.name`, `step.${s.id}.short`]),
    ...ROOM_TYPES.map((x) => `type.${x}`),
    ...["dots", "diagonal", "longitudinal", "smooth"].map((x) => `texture.${x}`),
    ...DIMENSIONS.map((x) => `dim.${x}`),
    ...["right", "left", "up", "down"].map((x) => `dir.${x}`),
    ...["crop", "area", "floor", "room", "guide"].flatMap((x) => [`tool.${x}`, `tool.${x}.hint`]),
    ...["auto", "light", "dark"].flatMap((x) => [`theme.${x}`, `theme.${x}.short`]),
    ...["info", "warn", "error"].map((x) => `messages.kind.${x}`),
  ];
  for (const k of new Set(family)) if (!exists(k)) problems.push(`missing in en.json (dynamic family): ${k}`);

  // inline English text in the HTML equals en.json
  for (const m of html.matchAll(/<(\w+)\b[^>]*?\sdata-i18n(-html)?="([^"]+)"[^>]*>(.*?)<\/\1>/gs)) {
    const [, , isHtml, key, inner] = m;
    const text = isHtml ? inner.replace(/\s+/g, " ").trim() : inner.split(/\s+/).join(" ").trim();
    if (en[key] !== undefined && en[key] !== text) problems.push(`index.html text differs from en.json for ${key}`);
  }

  // placeholders and completeness of other languages
  const gaps = {};
  for (const [code, cat] of Object.entries(catalogues)) {
    if (code === "en") continue;
    gaps[code] = Object.keys(en).filter((k) => !(k in cat));
    for (const k of Object.keys(cat)) {
      if (!(k in en)) problems.push(`${code}.json: key not in en.json: ${k}`);
      else if (placeholders(cat[k]) !== placeholders(en[k])) problems.push(`${code}.json: placeholders differ for ${k}`);
    }
    if (require.includes(code)) for (const k of gaps[code]) problems.push(`${code}.json: missing ${k}`);
  }
  return { problems, gaps, keys: Object.keys(en).length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--require");
  const require = i > 0 ? process.argv[i + 1].split(",") : [];
  const { problems, gaps, keys } = await checkI18n({ require });
  for (const [code, list] of Object.entries(gaps)) console.log(`${code}: ${keys - list.length}/${keys} keys${list.length ? `, missing: ${list.slice(0, 20).join(", ")}${list.length > 20 ? " …" : ""}` : ""}`);
  if (problems.length) {
    for (const p of problems) console.error(p);
    console.error(`i18n-check: ${problems.length} problem(s)`);
    process.exit(1);
  }
  console.log("i18n-check: OK");
}
