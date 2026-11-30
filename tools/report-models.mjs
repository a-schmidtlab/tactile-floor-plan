#!/usr/bin/env node
// Prints the results table of docs/tested-models.md from the golden files (fixtures/golden).
// The golden test guarantees that the app reproduces these numbers, so the table always
// describes the current behaviour.
//
//   node tools/report-models.mjs            Markdown table to stdout
//   node tools/report-models.mjs --update   replace the table in docs/tested-models.md

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const GOLDEN = path.join(ROOT, "fixtures", "golden");
const manifest = JSON.parse(readFileSync(path.join(ROOT, "fixtures", "public-models.json"), "utf8"));

export function reportTable() {
  const rows = [];
  rows.push("| Model | Exporter | Schema, unit | Storey | Spaces (IFC) | Rotation ° | Plate mm (1:100) | Tiles | Braille labels | Stair ribs | Plates | Warnings |");
  rows.push("|---|---|---|---|---:|---:|---|---:|---:|---:|---:|---|");
  for (const dir of readdirSync(GOLDEN).sort((a, b) => a.localeCompare(b))) {
    const index = JSON.parse(readFileSync(path.join(GOLDEN, dir, "model.json"), "utf8"));
    const m = manifest.models.find((x) => x.file === index.file);
    let first = true;
    for (const st of index.storeys) {
      if (!st.file) continue;
      const d = JSON.parse(readFileSync(path.join(GOLDEN, dir, st.file), "utf8"));
      if (d.empty) continue;
      const warnings = new Map();
      for (const w of [...d.model.warnings, ...d.tiling.plates.flatMap((p) => p.warnings)]) warnings.set(w.code, (warnings.get(w.code) || 0) + 1);
      const plates = d.tiling.plates.length ? `${d.tiling.plates.length}${d.tiling.plates.every((p) => p.fits) ? "" : " (too large)"}` : "1";
      rows.push([
        first ? `\`${index.file}\`` : "", first ? m?.exporter ?? "" : "", first ? `${index.schema}, ${index.unit_m === 1 ? "m" : index.unit_m === 0.001 ? "mm" : index.unit_m}` : "",
        st.name ?? `#${st.index}`, st.spaces_ifc, d.section.rotation_deg, d.model.plate_mm.map((v) => Math.round(v)).join(" × "),
        d.model.tiles.length, d.model.tiles.filter((t) => t.braille_text).length, d.model.stair_ribs, plates,
        [...warnings].map(([c, n]) => `${c}${n > 1 ? ` ×${n}` : ""}`).join(", "),
      ].join(" | ").replace(/^/, "| ").replace(/$/, " |"));
      first = false;
    }
  }
  return rows.join("\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const table = reportTable();
  if (process.argv.includes("--update")) {
    const doc = path.join(ROOT, "docs", "tested-models.md");
    const text = readFileSync(doc, "utf8");
    const start = "<!-- results:start -->", end = "<!-- results:end -->";
    const i = text.indexOf(start), j = text.indexOf(end);
    if (i < 0 || j < 0) throw new Error("markers not found in docs/tested-models.md");
    writeFileSync(doc, text.slice(0, i + start.length) + "\n" + table + "\n" + text.slice(j));
    console.log("docs/tested-models.md updated");
  } else console.log(table);
}
