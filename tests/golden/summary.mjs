// Condenses the pipeline result of one storey into the language-neutral numbers stored in
// fixtures/golden (same rules as the generator that produced the golden files from the
// predecessor implementation). Only derived numbers, no geometry.
import { createHash } from "node:crypto";
import * as G from "../../app/js/core/geometry.js";
import { extractFloorPlan } from "../../app/js/core/section.js";
import { buildTactileModel } from "../../app/js/core/tactile-model.js";
import { proposeCuts, plates as makePlates, plateEstimate } from "../../app/js/core/tiling.js";
import { buildMeshes, checkClosed } from "../../app/js/core/mesh.js";

// "+ 0" turns -0 into 0, as JSON serialisation of the golden files does
const r2 = (v) => Math.round(v * 100) / 100 + 0;
const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const totalArea = (gs) => r2(gs.reduce((s, g) => s + g.getArea(), 0));

/** Order-independent hash of a mesh's triangles (coordinates to 0.001 mm). */
export function meshHash(n) {
  const p = (i) => `${n.pos[3 * i].toFixed(3)},${n.pos[3 * i + 1].toFixed(3)},${n.pos[3 * i + 2].toFixed(3)}`;
  const tri = [];
  for (let i = 0; i < n.idx.length; i += 3) {
    // rotate each triangle so that its smallest point comes first (keeps the orientation)
    const t = [p(n.idx[i]), p(n.idx[i + 1]), p(n.idx[i + 2])];
    const k = t.indexOf([...t].sort()[0]);
    tri.push([t[k], t[(k + 1) % 3], t[(k + 2) % 3]].join(";"));
  }
  tri.sort();
  return createHash("sha256").update(tri.join("\n")).digest("hex").slice(0, 32);
}

const generatedName = (name, pattern) => (pattern.test(name) ? null : name);
const warningsOut = (ws) => ws.map((w) => ({ code: w.code, params: w.params }));

export function summarizeModel(model) {
  const categories = {};
  for (const e of model.elements.values()) {
    const k = e.category ?? "ignored";
    categories[k] = (categories[k] || 0) + 1;
  }
  return {
    schema: model.schema, unit_m: model.unit, elements: model.elements.size,
    categories: Object.fromEntries(Object.entries(categories).sort()),
    warnings: warningsOut(model.warnings),
    storeys: model.storeys.map((st, i) => ({
      index: i, name: generatedName(st.name, /^Storey \d+$/), z_m: r3(st.z), spaces_ifc: st.spaces.length, walls_ifc: st.walls,
    })),
  };
}

export function summarizeStorey(model, prepared, storey, S) {
  const plan = extractFloorPlan(model, prepared, storey.id);
  if (!plan) return { empty: true };
  const m = buildTactileModel(plan, S);
  const cuts = proposeCuts(m, S.tiling);
  const plates = cuts.length ? makePlates(m, cuts, S.tiling) : [];
  const meshes = buildMeshes(m, S);
  return {
    section: {
      rotation_deg: r3(plan.rotation),
      floor_offsets_m: plan.floorLevels,
      walls_m2: r3(G.unionAll(plan.walls.map((x) => x.geom)).getArea()),
      low_walls: plan.lowWalls.length,
      windows: plan.windows.length,
      doors: plan.doors.length,
      treads: plan.treads.length,
      spaces: plan.spaces.length,
      zones: plan.zones.length,
      derived_rooms: !!plan.withoutSpaces,
      skipped_elements: (plan.skipped || []).length,
    },
    model: {
      plate_mm: m.plate,
      walls_mm2: totalArea(m.walls),
      wall_parts: m.walls.length,
      windows_mm2: totalArea(m.windows),
      stair_ribs: m.stairs.length,
      stair_ribs_mm2: totalArea(m.stairs),
      title_dots: m.title.length,
      chamfer_mm2: r2(m.chamfer.getArea()),
      tiles: m.tiles.map((f, i) => ({
        nr: i + 1,
        name: generatedName(f.name, /^Room \d+$/),
        type: f.type,
        texture: f.texture,
        area_mm2: r2(f.geom.getArea()),
        dots: f.dots.length,
        grooves: f.grooves.length,
        braille_text: f.braille_text,
        braille_dots: f.braille.length,
      })),
      warnings: warningsOut(m.warnings),
      scale_hint: plateEstimate(m, S),
    },
    tiling: {
      cuts: cuts.map((s) => ({ axis: s.axis, pos: r3(s.pos), cost: r3(s.cost), joints: s.joints.map((n) => ({ pos: r3(n.pos), dir: n.dir })) })),
      plates: plates.map((t) => ({ size_mm: t.size, fits: t.fits, tiles: t.tiles.length, chamfer: t.chamfer, warnings: warningsOut(t.warnings) })),
    },
    meshes: meshes.map((n, i) => {
      const c = checkClosed(n);
      return { part: i, triangles: n.triangleCount, open_edges: c.open, duplicate_edges: c.duplicate, hash: meshHash(n) };
    }),
  };
}

/**
 * Projects warnings onto the parameters recorded in the golden file: the golden files keep only
 * the language-neutral parameters (counts, positions), the app adds names and lists.
 */
export function projectWarnings(actual, expected) {
  return actual.map((w, i) => {
    const keys = Object.keys(expected[i]?.params ?? {});
    return { code: w.code, params: Object.fromEntries(keys.map((k) => [k, w.params[k]])) };
  });
}
