// Tests of regional profiles: braille tables and dimension presets, room-type rule sets,
// classification rule sets, printers, settings profiles and the schema validator.
// Scenarios follow openspec/specs/{braille-transcription, room-type-rules,
// element-classification-rules, printer-profiles, settings-profiles}.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import * as braille from "../../app/js/core/braille/index.js";
import { DIMENSION_PRESETS, dimensionPreset } from "../../app/js/core/braille/presets.js";
import { DEFAULTS, withValues, roomType, settingsFor } from "../../app/js/core/settings.js";
import * as P from "../../app/js/core/profiles.js";
import { classify, classifyElement, compileClassification, classificationReport } from "../../app/js/core/classification.js";
import { validate, parseWithLines, lineOf } from "../../app/js/core/schema.js";

const ROOT = new URL("../../", import.meta.url);
const json = (p) => JSON.parse(readFileSync(new URL(p, ROOT), "utf8"));
const tableSchema = json("app/profiles/schemas/braille-table.schema.json");
const presetSchema = json("app/profiles/schemas/braille-dimensions.schema.json");

// ------------------------------------------------------------------ braille tables
describe("braille tables", () => {
  test("every table validates against the schema and declares standard, language and review status", () => {
    for (const t of Object.values(braille.TABLES)) {
      assert.deepEqual(validate(t, tableSchema), [], t.meta.id);
      assert.ok(t.meta.standard && t.meta.language && t.meta.reviewStatus, t.meta.id);
    }
  });

  test("German table: küche = k, ü, ch, e", () => {
    assert.deepEqual(braille.cells("küche", "de-basic"), ["13", "1256", "1456", "15"]);
  });

  // The engine before the table refactor (port of the predecessor), kept as reference.
  function previousCells(text, table) {
    const t = text.toLowerCase();
    const maxGroup = Math.max(...Object.keys(table.signs).map((k) => k.length));
    const out = [];
    let i = 0, numberMode = false;
    while (i < t.length) {
      const ch = t[i];
      if (/[0-9]/.test(ch)) {
        if (!numberMode) { out.push(table.numbers.indicator); numberMode = true; }
        out.push(table.numbers.digits[ch]);
        i++;
        continue;
      }
      numberMode = false;
      let found = false;
      for (let n = maxGroup; n >= 1; n--) {
        const s = t.slice(i, i + n);
        if (s.length === n && s in table.signs) { out.push(table.signs[s]); i += n; found = true; break; }
      }
      if (!found) return null;
    }
    return out;
  }

  test("German table: output unchanged on 500 generated labels and all abbreviations", () => {
    const alphabet = "abcdefghijklmnopqrstuvwxyzäöüß  0123456789schcheuauieeiäust"; // lang-ok: braille test data
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const words = [];
    for (let n = 0; n < 500; n++) {
      let w = "";
      const len = 1 + Math.floor(rnd() * 12);
      for (let k = 0; k < len; k++) w += alphabet[Math.floor(rnd() * alphabet.length)];
      words.push(w);
    }
    for (const list of Object.values(DEFAULTS.abbreviations)) words.push(...list);
    const de = braille.table("de-basic");
    for (const w of words) assert.deepEqual(braille.representable(w, de) ? braille.cells(w, de) : null, previousCells(w, de), w);
  });

  test("English table: kitchen 2 = k-i-t-c-h-e-n, space, numeric indicator, 2", () => {
    assert.deepEqual(braille.cells("kitchen 2", "en-ueb-g1"), ["13", "24", "2345", "14", "125", "15", "1345", "", "3456", "12"]);
  });

  test("English table: letters as in UEB 2024, 1.1.2 (braille order, lines 1–4)", () => {
    assert.equal(braille.unicode("abcdefghij", "en-ueb-g1"), "⠁⠃⠉⠙⠑⠋⠛⠓⠊⠚");
    assert.equal(braille.unicode("klmnopqrst", "en-ueb-g1"), "⠅⠇⠍⠝⠕⠏⠟⠗⠎⠞");
    assert.equal(braille.unicode("uvxyz", "en-ueb-g1"), "⠥⠧⠭⠽⠵");
    assert.equal(braille.unicode("w", "en-ueb-g1"), "⠺");
  });

  // Examples of The Rules of Unified English Braille, Third Edition 2024 (ICEB), that use only signs
  // of this table and no contractions; capital letters are left out (the table ignores capitals).
  const UEB_EXAMPLES = [
    ["6.2.1", "62", "⠼⠋⠃"], ["6.2.1", "1959", "⠼⠁⠊⠑⠊"], ["6.2.1", "3,500", "⠼⠉⠂⠑⠚⠚"], ["6.2.1", "8.93", "⠼⠓⠲⠊⠉"],
    ["6.2.1", "0.7", "⠼⠚⠲⠛"], ["6.2.1", "8,93", "⠼⠓⠂⠊⠉"], ["6.2.1", "0,7", "⠼⠚⠂⠛"],
    ["6.3.1", "7:30 a.m.", "⠼⠛⠒⠼⠉⠚⠀⠁⠲⠍⠲"], ["6.3.1", "10:12:2009", "⠼⠁⠚⠒⠼⠁⠃⠒⠼⠃⠚⠚⠊"], ["6.3.1", "9-10", "⠼⠊⠤⠼⠁⠚"],
    ["6.3.1", "2.5-5", "⠼⠃⠲⠑⠤⠼⠑"], ["6.3.1", "8-cab fleet", "⠼⠓⠤⠉⠁⠃⠀⠋⠇⠑⠑⠞"], ["6.3.1", "1/4 cup", "⠼⠁⠸⠌⠼⠙⠀⠉⠥⠏"],
    ["6.3.1", "model 09/52", "⠍⠕⠙⠑⠇⠀⠼⠚⠊⠸⠌⠼⠑⠃"], ["6.3.1", "on call 24/7", "⠕⠝⠀⠉⠁⠇⠇⠀⠼⠃⠙⠸⠌⠼⠛"], ["6.3.1", "7(2)", "⠼⠛⠐⠣⠼⠃⠐⠜"],
    ["6.3.1", "7(b)", "⠼⠛⠐⠣⠃⠐⠜"], ["6.3.1", "4..7", "⠼⠙⠲⠲⠛"],
    ["6.5.2", "32", "⠼⠉⠃"], ["6.5.2", "3b", "⠼⠉⠰⠃"], ["6.5.2", "3m", "⠼⠉⠍"], ["6.5.2", "4.2", "⠼⠙⠲⠃"], ["6.5.2", "4.b", "⠼⠙⠲⠰⠃"],
    ["6.5.2", "4.m", "⠼⠙⠲⠍"], ["6.5.2", "report3.doc", "⠗⠑⠏⠕⠗⠞⠼⠉⠲⠰⠙⠕⠉"], ["6.5.2", "report3.xls", "⠗⠑⠏⠕⠗⠞⠼⠉⠲⠭⠇⠎"],
    ["5.11.1", "question 3c", "⠟⠥⠑⠎⠞⠊⠕⠝⠀⠼⠉⠰⠉"],
  ];
  for (const [clause, print, expected] of UEB_EXAMPLES) {
    test(`English table: UEB 2024 ${clause} example "${print}"`, () => assert.equal(braille.unicode(print, "en-ueb-g1"), expected));
  }

  test("unsupported character: ß in the English table is named", () => {
    assert.equal(braille.unrepresentable("Straße", "en-ueb-g1"), "ß");
    assert.equal(braille.representable("Straße", "de-basic"), true);
    assert.throws(() => braille.table("xx-unknown"), (e) => e.code === "braille.unknown_table");
  });
});

// ------------------------------------------------------------------ dimension presets
describe("braille dimension presets", () => {
  test("every preset validates and records edition, clause and source URL", () => {
    for (const p of DIMENSION_PRESETS) {
      assert.deepEqual(validate(p, presetSchema), [], p.id);
      assert.ok(p.source.edition && p.source.clause && /^https:\/\//.test(p.source.url), p.id);
      for (const [k, [lo, hi]] of Object.entries(p.ranges || {})) if (k in p) assert.ok(p[k] >= lo && p[k] <= hi, `${p.id} ${k} within range`);
    }
    assert.ok(dimensionPreset("din-32976"));
  });

  test("label width follows the cell spacing: (n − 1) × cell + dot spacing + dot diameter", () => {
    for (const p of DIMENSION_PRESETS) {
      const [w, h] = braille.size("abc", { dot: p.dot_spacing_mm, cell: p.cell_spacing_mm, d: p.dot_diameter_mm });
      assert.ok(Math.abs(w - (2 * p.cell_spacing_mm + p.dot_spacing_mm + p.dot_diameter_mm)) < 1e-9, p.id);
      assert.ok(Math.abs(h - (2 * p.dot_spacing_mm + p.dot_diameter_mm)) < 1e-9, p.id);
    }
    const din = dimensionPreset("din-32976"), ada = dimensionPreset("ada-2010");
    assert.ok(braille.size("lobby", { cell: ada.cell_spacing_mm })[0] > braille.size("lobby", { cell: din.cell_spacing_mm })[0]);
  });
});

// ------------------------------------------------------------------ room-type rules
describe("room-type rules", () => {
  const sets = ["de", "en", "nl", "no", "sv"];
  test("shipped rule sets validate; types come from the fixed set", () => {
    for (const id of sets) assert.deepEqual(P.validateData("roomTypes", P.ROOM_TYPE_SETS[id]), [], id);
  });

  test("word start: Entrance hall is circulation, Townhall office is not matched by hall", () => {
    const S = withValues({ room_types: P.roomTypeRules(["en"]) });
    assert.equal(roomType("Entrance hall", S).type, "circulation");
    assert.equal(roomType("Townhall office", S).type, "living");
  });

  test("order matters: Wohnküche 1 is living (listed before Küche)", () => {
    assert.equal(roomType("Wohnküche 1").type, "living");
    assert.equal(roomType("Küche 1").type, "kitchen");
  });

  test("the Germany profile matches like the predecessor's combined list", () => {
    const names = ["Bad", "WC 2", "Badkamer", "Wohnküche", "Kitchen", "Keuken", "Treppenhaus", "Stairs", "Trappenhuis", "Heis",
      "Flur", "Entrance Hall", "Overloop", "Korridor", "Lager", "Storage", "Berging", "Bod", "Teknisk", "Wohnen", "Office", "Garage"];
    const expected = ["wet", "wet", "wet", "living", "kitchen", "kitchen", "none", "none", "none", "none", "circulation", "circulation",
      "circulation", "circulation", "service", "service", "service", "service", "service", "living", "living", "service"];
    assert.deepEqual(names.map((n) => roomType(n).type), expected);
  });

  test("invalid import names the line and the unknown room type", () => {
    const text = '{\n  "id": "x",\n  "name": "Test",\n  "language": "en",\n  "rules": [\n    {"type": "wet", "patterns": ["Bath"]},\n    {"type": "office", "patterns": ["Office"]}\n  ]\n}\n';
    assert.throws(() => P.readProfileFile(text, "roomTypes"), (e) => e.code === "profile.invalid" && e.params.line === 7 && e.params.value === "office");
  });
});

// ------------------------------------------------------------------ classification rules
describe("classification rules", () => {
  test("shipped rule sets validate", () => {
    for (const s of readdirSync(new URL("app/profiles/classification/", ROOT))) {
      assert.deepEqual(P.validateData("classification", json(`app/profiles/classification/${s}`)), [], s);
    }
  });

  test("DIN 276 layer: proxy on '2 | 331 | Load-bearing exterior walls' is a wall", () => {
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "2 | 331 | Load-bearing exterior walls"), "wall");
    assert.deepEqual(classify("IFCBUILDINGELEMENTPROXY", "2 | 331 | Load-bearing exterior walls"), { category: "wall", source: "layer", set: "din-276" });
    assert.equal(classifyElement("IFCWALL", "076 Furniture"), null, "ignore codes win over wall classes");
    assert.equal(classifyElement("IFCSLAB", "350 Stairs"), "stair", "stair codes win over ignored classes");
  });

  test("NL-SfB layer: a proxy on a layer beginning with 24 is a stair", () => {
    const rules = compileClassification(["nl-sfb"]);
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "2410_trappen en hellingen - trappen", null, [], rules), "stair");
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "2110_buitenwanden - niet constructief", null, [], rules), "wall");
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "3130_buitenwandopeningen - gevuld met deuren", null, [], rules), "door");
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "331 Exterior walls", null, [], rules), "other", "DIN codes are not NL-SfB codes");
  });

  test("classification references are evaluated before layer rules", () => {
    const uniclass = { id: "test-uniclass", name: "Test only", source: "classification", system: "^Uniclass", rules: [{ prefix: ["EF_25_10"], category: "wall" }] };
    const rules = compileClassification([uniclass, "din-276"]);
    const r = classify("IFCBUILDINGELEMENTPROXY", "", null, [{ system: "Uniclass 2015", code: "EF_25_10_25" }], rules);
    assert.deepEqual(r, { category: "wall", source: "classification", set: "test-uniclass" });
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "", null, [{ system: "OmniClass", code: "EF_25_10" }], rules), "other");
  });

  test("keywords: wall before stair before window, only for parts and proxies", () => {
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "Treppenwand"), "wall"); // lang-ok: layer name
    assert.equal(classifyElement("IFCBUILDINGELEMENTPROXY", "Glass curtain"), "window");
    assert.equal(classifyElement("IFCBEAM", "Wall"), null);
  });

  test("report: unmatched proxy layers with counts", () => {
    const els = [
      { type: "IFCBUILDINGELEMENTPROXY", layer: "A-Partition", category: "other", classifiedBy: { source: "none" } },
      { type: "IFCBUILDINGELEMENTPROXY", layer: "A-Partition", category: "other", classifiedBy: { source: "none" } },
      { type: "IFCWALL", layer: "A-Partition", category: "wall", classifiedBy: { source: "class" } },
      { type: "IFCBUILDINGELEMENTPROXY", layer: "076 Furniture", category: null, classifiedBy: { source: "layer", set: "din-276" } },
    ];
    const r = classificationReport(els);
    assert.deepEqual(r.unmatchedLayers, [{ layer: "A-Partition", count: 2 }]);
    assert.deepEqual(r.ignoredLayers, [{ layer: "076 Furniture", set: "din-276", count: 1 }]);
    assert.deepEqual(r.counts.wall, { class: 1 });
  });
});

// ------------------------------------------------------------------ printers
describe("printers", () => {
  test("every printer validates and has a source URL", () => {
    assert.deepEqual(P.validateData("printers", json("app/profiles/printers.json")), []);
    for (const p of P.PRINTERS) assert.match(p.source.url, /^https:\/\//, p.id);
  });

  test("a 256 × 256 mm bed with 5 mm margin gives 246 × 246 mm plates", () => {
    const S = settingsFor({ ...P.PROFILES.germany, printer: "bambu-lab-p1s" });
    assert.deepEqual(S.tiling.bed_mm, [256, 256]);
    assert.equal(S.tiling.bed_margin_mm, 5);
    assert.deepEqual(S.tiling.bed_mm.map((v) => v - 2 * S.tiling.bed_margin_mm), [246, 246]);
  });
});

// ------------------------------------------------------------------ settings profiles
describe("settings profiles", () => {
  test("built-in profiles validate and resolve", () => {
    for (const p of Object.values(P.PROFILES)) {
      assert.deepEqual(P.validateData("profile", p), [], p.id);
      assert.ok(P.profileValues(p));
    }
  });

  test("the Germany profile gives the defaults", () => {
    const S = settingsFor("germany");
    for (const k of ["braille_table", "braille", "room_types", "abbreviations", "colours", "classification_sets", "tiling", "scale"]) {
      assert.deepEqual(S[k], DEFAULTS[k], k);
    }
  });

  test("switching to International – English UEB changes table, rules and classification", () => {
    const S = settingsFor("international-en");
    assert.equal(S.braille_table, "en-ueb-g1");
    assert.equal(S.braille.cell_spacing_mm, 6.1);
    assert.equal(S.room_types[0].patterns[0], "Bath");
    assert.equal(S.classification_sets[0], "nl-sfb-classification");
  });

  test("overrides: the storey's values win, other values follow the profile", () => {
    const changed = { ...P.PROFILES.germany, scale: 50 };
    assert.equal(settingsFor(changed, {}, {}).scale, 50, "a changed built-in default reaches the project");
    assert.equal(settingsFor(changed, {}, { scale: 200 }).scale, 200, "an override stays");
    assert.equal(settingsFor("germany", { braille_table: "en-ueb-g1" }).braille_table, "en-ueb-g1");
  });

  test("custom abbreviation: lob for lobby", () => {
    const S = settingsFor("international-en", {}, { abbreviations: { Lobby: ["lobby", "lob"] } });
    assert.deepEqual(S.abbreviations.Lobby, ["lobby", "lob"]);
    assert.deepEqual(S.abbreviations.Kitchen, ["kitchen", "ki"]);
  });

  test("profile files: export, import round trip; unknown ids are rejected", () => {
    const mine = { ...P.PROFILES["international-en"], id: "my-office", name: "My office", room_type_sets: [P.ROOM_TYPE_SETS.en, "de"] };
    const back = P.readProfileFile(P.profileFile(mine));
    assert.equal(back.kind, "profile");
    assert.deepEqual(settingsFor(back.value).room_types, settingsFor(mine).room_types);
    assert.throws(() => P.readProfileFile(P.profileFile({ ...mine, printer: "no-such-printer" })), (e) => e.code === "profile.unknown_reference");
    assert.throws(() => P.readProfileFile("{ not json"), (e) => e.code === "profile.unreadable");
  });
});

// ------------------------------------------------------------------ schema validator
test("schema validator: types, enums, required, references; line numbers", () => {
  const schema = { type: "object", required: ["a"], additionalProperties: false, properties: { a: { enum: ["x", "y"] }, b: { $ref: "#/$defs/n" } }, $defs: { n: { type: "integer", minimum: 1 } } };
  assert.deepEqual(validate({ a: "x", b: 2 }, schema), []);
  assert.deepEqual(validate({ a: "z", b: 0, c: 1 }, schema).map((e) => e.path), ["/a", "/b", "/c"]);
  const { value, lines } = parseWithLines('{\n "a": [\n  1,\n  {"b": 2}\n ]\n}');
  assert.deepEqual(value, { a: [1, { b: 2 }] });
  assert.equal(lineOf(lines, "/a/1/b"), 4);
  assert.equal(lineOf(lines, "/a/7"), 2);
});

// ------------------------------------------------------------------ rule sets on models
describe("classification rules on models", () => {
  const helpers = import("../helpers.mjs");
  const uniclass = { id: "test-uniclass", name: "Uniclass walls (test only)", source: "classification", system: "^Uniclass", rules: [{ prefix: ["EF_25_10"], category: "wall" }] };

  test("Uniclass reference: proxies with a matching reference are walls", async () => {
    const { readModel, SYNTHETIC_DIR } = await helpers;
    const file = `${SYNTHETIC_DIR}/uniclass-proxies.ifc`;
    const withRule = await readModel(file, { classification: [uniclass, "din-276", "keywords-en"] });
    const proxies = [...withRule.elements.values()].filter((e) => e.type === "IFCBUILDINGELEMENTPROXY");
    assert.equal(proxies.length, 4);
    for (const e of proxies) assert.deepEqual([e.category, e.classifiedBy.source], ["wall", "classification"]);
    assert.equal(withRule.storeys[0].walls, 4);
    const without = await readModel(file);
    assert.ok([...without.elements.values()].filter((e) => e.type === "IFCBUILDINGELEMENTPROXY").every((e) => e.category === "other"));
  });

  test("unknown office layers: the report lists the layer with its element count", async () => {
    const { readModel, SYNTHETIC_DIR } = await helpers;
    const m = await readModel(`${SYNTHETIC_DIR}/unknown-layers.ifc`);
    assert.deepEqual(m.classification.unmatchedLayers, [{ layer: "A-PARTN-EXT", count: 4 }]);
    assert.deepEqual(m.classification.sets, ["din-276", "keywords-de", "keywords-en"]);
  });

  test("NL-SfB on the Dutch public model: element counts per category", async (t) => {
    const { readModel, publicModelOrSkip } = await helpers;
    const f = publicModelOrSkip("schependomlaan.ifc");
    if (f.skip) return t.skip(f.skip);
    const count = (m) => {
      const c = {};
      for (const e of m.elements.values()) c[e.category ?? "ignored"] = (c[e.category ?? "ignored"] || 0) + 1;
      return c;
    };
    const nl = await readModel(f.path, { classification: ["nl-sfb"] });
    assert.deepEqual(count(nl), { ignored: 1870, wall: 922, stair: 9, window: 260, other: 278, door: 205, space: 6 });
    const ref = await readModel(f.path, { classification: ["nl-sfb-classification"] });
    assert.deepEqual(count(ref), count(nl), "layer codes and classification references agree on this model");
    assert.deepEqual(ref.classification.counts.window, { class: 259, classification: 1 });
  });
});

// ------------------------------------------------------------------ documentation
test("docs/profiles.md: the JSON examples validate against their schemas", () => {
  const text = readFileSync(new URL("docs/profiles.md", ROOT), "utf8");
  const blocks = [...text.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1].replace(/"…"/g, '"x"')));
  assert.ok(blocks.length >= 4);
  const printerSchema = json("app/profiles/schemas/printers.schema.json");
  for (const b of blocks) {
    if ("vendor" in b) assert.deepEqual(validate(b, printerSchema.$defs.printer, P.SCHEMAS), [], b.id);
    else assert.equal(P.readProfileFile(JSON.stringify(b)).value.id, b.id);
  }
});
