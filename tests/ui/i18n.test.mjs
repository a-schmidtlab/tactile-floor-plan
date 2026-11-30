// Unit tests of the interface language layer and of interface helpers that run without a DOM.
import { test } from "node:test";
import assert from "node:assert/strict";
import { detectLanguage, setLanguage, t, raw, has, num, LANGUAGES } from "../../app/js/i18n.js";
import { MESSAGES } from "../../app/js/core/warnings.js";
import { fromWarning, displayParams, render } from "../../app/js/ui/messages.js";
import { parsePoint } from "../../app/js/ui/preview.js";
import { checkI18n } from "../../tools/i18n-check.mjs";

test("language detection: saved choice, then browser languages, then English", () => {
  assert.equal(detectLanguage(["en-US", "fr"], null), "en");
  assert.equal(detectLanguage(["de-AT", "en"], null), "de");
  assert.equal(detectLanguage(["fr"], null), "en", "unsupported language falls back to English");
  assert.equal(detectLanguage(["en-GB"], "de"), "de", "a saved choice wins");
  assert.equal(detectLanguage([], "xx"), "en", "an unknown saved code is ignored");
});

test("placeholders, plural forms and number formatting follow the language", () => {
  setLanguage("en", { save: false, root: null });
  assert.equal(t("rooms.count", { tiles: 3, rooms: 4 }), "3 tiles from 4 rooms");
  assert.equal(t("status.notes", { count: 1 }), "1 note");
  assert.equal(t("status.notes", { count: 2 }), "2 notes");
  assert.equal(num(1234.5, 1), "1,234.5");
  setLanguage("de", { save: false, root: null });
  assert.equal(t("status.notes", { count: 2 }), "2 Hinweise");
  assert.equal(num(1234.5, 1), "1.234,5");
  assert.equal(raw("label.room"), "Raum {n}", "raw keeps placeholders for the worker");
  setLanguage("en", { save: false, root: null });
});

test("missing keys fall back to English, unknown keys return the key", () => {
  LANGUAGES.de.catalogue["test.onlyEnglish"] = undefined;
  LANGUAGES.en.catalogue["test.onlyEnglish"] = "English only";
  setLanguage("de", { save: false, root: null });
  assert.equal(t("test.onlyEnglish"), "English only");
  assert.equal(t("no.such.key"), "no.such.key");
  assert.equal(has("no.such.key"), false);
  delete LANGUAGES.en.catalogue["test.onlyEnglish"];
  delete LANGUAGES.de.catalogue["test.onlyEnglish"];
  setLanguage("en", { save: false, root: null });
});

test("every warning code of the core has a text in every language", () => {
  for (const code of Object.keys(MESSAGES)) {
    for (const [lang, l] of Object.entries(LANGUAGES)) assert.ok(`warning.${code}` in l.catalogue, `${lang}: warning.${code}`);
  }
});

test("structured warnings are rendered with formatted parameters", () => {
  setLanguage("en", { save: false, root: null });
  const w = { code: "braille.too_small", severity: "warning", step: 4, params: { count: 2, tiles: [{ name: "WC", area_m2: 1.5 }, { name: "Store", area_m2: 0.8 }] } };
  assert.equal(render(fromWarning(w)), "No braille (too small): WC (1.5 m²), Store (0.8 m²)");
  const cut = fromWarning({ code: "plate.cut_one_joint", severity: "warning", step: 6, params: { axis: "y", pos: 160.25 } });
  assert.equal(render(cut), "Horizontal cut y = 160.3 mm has only one puzzle joint.");
  const hint = fromWarning({ code: "scale.many_plates", severity: "info", step: 6, params: { size_mm: [669, 548], plates_estimate: 6, scale_for_4: 125, scale_for_1: 225 } });
  assert.deepEqual(hint.scales, [125, 225], "scale suggestions become buttons");
  assert.equal(hint.kind, "info");
  assert.match(displayParams(hint.key, hint.params).size_mm, /669 × 548/);
});

test("points typed as numbers", () => {
  assert.deepEqual(parsePoint("3.5, -2"), [3.5, -2]);
  assert.deepEqual(parsePoint("3.5 2"), [3.5, 2]);
  assert.deepEqual(parsePoint("3,5; 2,25"), [3.5, 2.25], "decimal comma with a semicolon separator");
  assert.equal(parsePoint("abc"), null);
  assert.equal(parsePoint("1, 2, 3"), null);
});

test("language files are complete and consistent (npm run i18n:check)", async () => {
  const { problems } = await checkI18n({ require: ["de"] });
  assert.deepEqual(problems, []);
});
