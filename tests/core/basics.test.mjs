// Unit tests for geometry, braille, meshes, raster tools, settings and warnings.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as G from "../../app/js/core/geometry.js";
import * as braille from "../../app/js/core/braille/index.js";
import { Mesh, checkClosed } from "../../app/js/core/mesh.js";
import { rasterize, crossCorrelate, strips } from "../../app/js/core/raster.js";
import { DEFAULTS, withValues, roomType, convertLegacySettings, LEGACY_KEYS } from "../../app/js/core/settings.js";
import { MESSAGES, formatWarning, warning } from "../../app/js/core/warnings.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

// ------------------------------------------------------------------ geometry
test("polygonize applies the even-odd rule (square with a square hole)", () => {
  const seg = (pts) => pts.map((p, i) => [...p, ...pts[(i + 1) % pts.length]]);
  const g = G.polygonize([...seg([[0, 0], [10, 0], [10, 10], [0, 10]]), ...seg([[3, 3], [7, 3], [7, 7], [3, 7]])]);
  near(g.getArea(), 100 - 16);
});

test("set operations handle empty inputs", () => {
  const a = G.rect(0, 0, 2, 2), e = G.emptyPolygon();
  assert.ok(G.intersection(e, a).isEmpty());
  assert.ok(G.difference(e, a).isEmpty());
  near(G.union(e, a).getArea(), 4);
  near(G.difference(a, e).getArea(), 4);
});

test("morphological opening removes narrow parts, widerThan measures width", () => {
  const thinBar = G.rect(0, 0, 10, 0.5), block = G.rect(0, 0, 3, 3);
  assert.ok(G.morphOpen(thinBar, 0.5).isEmpty());
  assert.ok(G.widerThan(block, 2.9));
  assert.ok(!G.widerThan(thinBar, 1.0));
});

test("JSON round trip keeps polygons with holes", () => {
  const g = G.polygon([[0, 0], [4, 0], [4, 4], [0, 4]], [[[1, 1], [3, 1], [3, 3], [1, 3]]]);
  near(G.fromJSON(G.toJSON(g)).getArea(), 12);
});

// ------------------------------------------------------------------ braille
test("German Basisschrift: letters, letter groups, umlauts and numbers", () => {
  assert.deepEqual(braille.cells("küche"), ["13", "1256", "1456", "15"]); // k ü ch e
  assert.deepEqual(braille.cells("schule"), ["156", "136", "123", "15"]);  // sch u l e
  assert.deepEqual(braille.cells("og 12"), ["135", "1245", "", "3456", "1", "12"]);
  assert.deepEqual(braille.cells("Bad"), braille.cells("bad"), "capitals are written in lower case");
});

test("unrepresentable characters are reported, not replaced", () => {
  assert.throws(() => braille.cells("Café €"), (e) => e instanceof braille.UnrepresentableError && e.character === "é");
  assert.equal(braille.representable("Café"), false);
});

test("braille size and dot positions follow DIN 32976", () => {
  const [w, h] = braille.size("ab");
  near(w, 6.0 + 2.5 + 1.5);
  near(h, 2 * 2.5 + 1.5);
  assert.equal(braille.dots("ab", [0, 0]).length, 3);
  assert.equal(braille.unicode("ab"), "⠁⠃");
});

// ------------------------------------------------------------------ meshes
test("prism with a hole and cylinders are closed and oriented", () => {
  const m = new Mesh("test", "#ffffff");
  m.prism(G.polygon([[0, 0], [10, 0], [10, 10], [0, 10]], [[[2, 2], [5, 2], [5, 5], [2, 5]]]), 0, 2);
  m.cylinder(8, 8, 0.75, 2, 2.7);
  assert.deepEqual(checkClosed(m), { open: 0, duplicate: 0 });
});

test("pinch points (hole touching the outer ring) still give a closed mesh", () => {
  const m = new Mesh("pinch", "#ffffff");
  // triangular hole touching the outer ring in the corner point (10, 10)
  const g = G.polygon([[0, 0], [10, 0], [10, 10], [0, 10]], [[[5, 5], [9, 5], [10, 10]]]);
  assert.ok(g.isValid());
  m.prism(g, 0, 1);
  assert.equal(checkClosed(m).open, 0);
});

test("collinear ring points do not create open edges", () => {
  const m = new Mesh("collinear", "#ffffff");
  m.prism(G.polygon([[0, 0], [5, 0], [10, 0], [10, 10], [0, 10]]), 0, 1);
  assert.equal(checkClosed(m).open, 0);
});

// ------------------------------------------------------------------ raster
test("cross-correlation finds a known shift", () => {
  const g = G.unionAll([G.rect(1, 1, 4, 2), G.rect(1, 1, 2, 6)]);
  const B = rasterize(g, 0, 0, 8, 8, 1);
  const A = rasterize(G.translate(g, 5, 3), 0, 0, 16, 16, 1);
  const r = crossCorrelate(A, 16, 16, B, 8, 8);
  assert.deepEqual([r.dx, r.dy], [5, 3]);
  near(r.score, 1, 1e-9);
});

test("strips split a mask into horizontal and vertical runs", () => {
  const nx = 10, ny = 10, M = new Uint8Array(nx * ny);
  for (let x = 0; x < 10; x++) M[0 * nx + x] = 1;       // horizontal bar in row 0
  for (let y = 1; y < 10; y++) M[y * nx + 0] = 1;       // vertical bar in column 0
  const s = strips(M, nx, ny);
  assert.deepEqual(s.map((x) => x.direction).sort(), [0, 90]);
});

// ------------------------------------------------------------------ settings
test("room types match at word starts and in order", () => {
  assert.equal(roomType("Bad 2").type, "wet");
  assert.equal(roomType("Eingang").type, "living", "'Gang' must not match inside 'Eingang'");
  assert.equal(roomType("Wohnküche").type, "living", "'Wohnküche' is checked before 'Küche'");
  assert.equal(roomType("Küche").type, "kitchen");
  assert.equal(roomType("Entrance hall").type, "circulation");
  assert.equal(roomType("Studio").type, "living", "unknown names fall back to living");
  assert.equal(roomType("Treppenhaus").type, "none");
});

test("withValues merges nested settings one level deep", () => {
  const S = withValues({ scale: 200, braille: { dot_spacing_mm: 2.4 } });
  assert.equal(S.scale, 200);
  assert.equal(S.braille.dot_spacing_mm, 2.4);
  assert.equal(S.braille.cell_spacing_mm, DEFAULTS.braille.cell_spacing_mm);
  assert.equal(DEFAULTS.scale, 100, "defaults are not modified");
});

test("legacy settings: every German key maps to a current key", () => {
  const legacy = Object.fromEntries(Object.keys(LEGACY_KEYS).map((k) => [k, k === "braille" ? { punkt_d_mm: 1.6 } : k === "mosaik" ? { druckbett_mm: [256, 256] } : k === "farben" ? { nass: "#000000" } : k === "raumtypen" ? [{ typ: "nass", muster: ["Bad"], textur: "noppen" }] : 1]));
  const { settings, unknown } = convertLegacySettings(legacy);
  assert.deepEqual(unknown, []);
  for (const k of Object.keys(settings)) assert.ok(k in DEFAULTS || k === "name", `unexpected key ${k}`);
  assert.equal(settings.braille.dot_diameter_mm, 1.6);
  assert.deepEqual(settings.tiling.bed_mm, [256, 256]);
  assert.equal(settings.colours.wet, "#000000");
  assert.deepEqual(settings.room_types, [{ type: "wet", patterns: ["Bad"], texture: "dots" }]);
});

// ------------------------------------------------------------------ warnings
test("every warning code has an English message", () => {
  const w = warning("walls.thin", { count: 2, min_mm: 1.6 });
  assert.deepEqual(w, { code: "walls.thin", severity: "warning", step: 3, params: { count: 2, min_mm: 1.6 } });
  assert.match(formatWarning(w), /2 wall parts/);
  for (const [code, f] of Object.entries(MESSAGES)) assert.equal(typeof f, "function", code);
});
