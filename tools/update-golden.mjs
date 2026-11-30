#!/usr/bin/env node
// Rewrites golden storey files after an intended change of behaviour. Use it only after the golden
// test has shown the differences and they have been reviewed; explain the change in CHANGELOG.md.
// Model summaries (model.json) are not touched; recorded warning parameters stay as recorded.
//
//   node tools/update-golden.mjs <file.ifc> [storey index …]
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { GOLDEN_DIR, publicModelOrSkip, readModel } from "../tests/helpers.mjs";
import { prepareModel } from "../app/js/core/section.js";
import { withValues } from "../app/js/core/settings.js";
import { projectWarnings, summarizeStorey } from "../tests/golden/summary.mjs";

const [file, ...only] = process.argv.slice(2);
if (!file) {
  console.error("usage: node tools/update-golden.mjs <file.ifc> [storey index …]");
  process.exit(2);
}
const dir = readdirSync(GOLDEN_DIR).find((d) => {
  try { return JSON.parse(readFileSync(path.join(GOLDEN_DIR, d, "model.json"), "utf8")).file === file; } catch (e) { return false; }
});
if (!dir) { console.error(`no golden files for ${file}`); process.exit(1); }
const src = publicModelOrSkip(file);
if (src.skip) { console.error(src.skip); process.exit(1); }

const index = JSON.parse(readFileSync(path.join(GOLDEN_DIR, dir, "model.json"), "utf8"));
const model = await readModel(src.path);
const prepared = prepareModel(model);
const S = withValues({ title: index.settings.title });
for (const st of index.storeys.filter((s) => s.file && (!only.length || only.includes(String(s.index))))) {
  const p = path.join(GOLDEN_DIR, dir, st.file);
  const expected = JSON.parse(readFileSync(p, "utf8"));
  if (expected.empty) continue;
  const actual = summarizeStorey(model, prepared, model.storeys[st.index], S);
  const next = {
    ...expected,
    section: actual.section,
    model: { ...actual.model, warnings: projectWarnings(actual.model.warnings, expected.model.warnings) },
    tiling: {
      ...actual.tiling,
      plates: actual.tiling.plates.map((t, i) => ({ ...t, warnings: projectWarnings(t.warnings, expected.tiling.plates[i]?.warnings ?? []) })),
    },
    meshes: actual.meshes,
  };
  const text = JSON.stringify(next, null, 1) + "\n";
  if (text === readFileSync(p, "utf8")) console.log(`unchanged  ${dir}/${st.file}`);
  else { writeFileSync(p, text); console.log(`updated    ${dir}/${st.file}`); }
}
