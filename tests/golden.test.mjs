// Golden test: the pipeline must reproduce, storey by storey, the numbers recorded in
// fixtures/golden from the predecessor implementation (see openspec change port-core-pipeline, D1).
//
// By default only the fast models run. TFP_GOLDEN=all runs every public model (about 5 minutes);
// TFP_GOLDEN=<file.ifc>,<file.ifc> runs selected ones.
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { GOLDEN_DIR, publicModelOrSkip, readModel } from "./helpers.mjs";
import { prepareModel } from "../app/js/core/section.js";
import { withValues } from "../app/js/core/settings.js";
import { projectWarnings, summarizeModel, summarizeStorey } from "./golden/summary.mjs";

const QUICK = ["AC20-FZK-Haus.ifc", "bSI_Building-Architecture_IFC2x3.ifc", "bSI_Building-Architecture_IFC4.ifc",
  "duplex.ifc", "ISSUE_034_HouseZ.ifc", "ISSUE_159_kleine_Wohnung_R22.ifc"];

const selection = process.env.TFP_GOLDEN;
const folders = readdirSync(GOLDEN_DIR).filter((d) => !d.startsWith(".")).sort();
const models = folders.map((d) => ({ dir: d, index: JSON.parse(readFileSync(path.join(GOLDEN_DIR, d, "model.json"), "utf8")) }))
  .filter(({ index }) => selection === "all" || (selection ? selection.split(",").includes(index.file) : QUICK.includes(index.file)));

for (const { dir, index } of models) {
  const src = publicModelOrSkip(index.file);
  describe(`golden: ${index.file}`, { skip: src.skip }, () => {
    let model, prepared, S;
    test("model summary", async () => {
      model = await readModel(src.path);
      prepared = prepareModel(model);
      S = withValues({ title: index.settings.title });
      const actual = summarizeModel(model);
      assert.deepEqual(projectWarnings(actual.warnings, index.warnings), index.warnings);
      assert.equal(actual.schema, index.schema);
      assert.equal(actual.unit_m, index.unit_m);
      assert.equal(actual.elements, index.elements);
      assert.deepEqual(actual.categories, index.categories);
      assert.deepEqual(actual.storeys, index.storeys.map(({ file, empty, ...s }) => s));
    });
    for (const st of index.storeys.filter((s) => s.file)) {
      test(`storey ${st.index} ${st.name ?? ""}`, () => {
        assert.ok(model, "model failed to load");
        const expected = JSON.parse(readFileSync(path.join(GOLDEN_DIR, dir, st.file), "utf8"));
        const actual = summarizeStorey(model, prepared, model.storeys[st.index], S);
        if (expected.empty) return assert.deepEqual(actual, { empty: true });
        assert.deepEqual(actual.section, expected.section, "section");
        const { warnings: aw, ...am } = actual.model, { warnings: ew, ...em } = expected.model;
        assert.deepEqual(am, em, "tactile model");
        assert.deepEqual(projectWarnings(aw, ew), ew, "tactile model warnings");
        assert.deepEqual(actual.tiling.cuts, expected.tiling.cuts, "cuts");
        assert.deepEqual(actual.tiling.plates.map((p, i) => ({ ...p, warnings: projectWarnings(p.warnings, expected.tiling.plates[i]?.warnings ?? []) })),
          expected.tiling.plates, "plates");
        assert.deepEqual(actual.meshes, expected.meshes, "meshes");
      });
    }
  });
}
