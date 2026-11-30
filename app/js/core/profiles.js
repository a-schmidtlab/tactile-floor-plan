// Settings profiles: named bundles of braille table, braille dimensions, abbreviations, room-type
// rule sets, classification rule sets, printer, scale, model dimensions and per-type texture and
// colour (app/profiles/, schemas in app/profiles/schemas/, documentation in docs/profiles.md).
//
// Layers of settings, each overriding the one before:
//   built-in or user profile  ->  profile overrides of the project  ->  storey settings
// Project files store the profile id and the overrides only, so improvements of a built-in profile
// reach existing projects unless a value was overridden.

import germany from "../../profiles/settings/germany.json" with { type: "json" };
import internationalEn from "../../profiles/settings/international-en.json" with { type: "json" };
import printers from "../../profiles/printers.json" with { type: "json" };
import roomsDe from "../../profiles/room-types/de.json" with { type: "json" };
import roomsEn from "../../profiles/room-types/en.json" with { type: "json" };
import roomsNl from "../../profiles/room-types/nl.json" with { type: "json" };
import roomsNo from "../../profiles/room-types/no.json" with { type: "json" };
import roomsSv from "../../profiles/room-types/sv.json" with { type: "json" };
import abbreviationsDe from "../../profiles/abbreviations/de.json" with { type: "json" };
import abbreviationsEn from "../../profiles/abbreviations/en.json" with { type: "json" };
import schemaProfile from "../../profiles/schemas/settings-profile.schema.json" with { type: "json" };
import schemaRoomTypes from "../../profiles/schemas/room-type-rules.schema.json" with { type: "json" };
import schemaClassification from "../../profiles/schemas/classification-rules.schema.json" with { type: "json" };
import schemaAbbreviations from "../../profiles/schemas/abbreviations.schema.json" with { type: "json" };
import schemaPrinters from "../../profiles/schemas/printers.schema.json" with { type: "json" };
import { CLASSIFICATION_SETS } from "./classification.js";
import { TABLES } from "./braille/index.js";
import { DIMENSION_PRESETS, dimensionPreset } from "./braille/presets.js";
import { validate, parseWithLines, lineOf } from "./schema.js";

export const PROFILES = { [germany.id]: germany, [internationalEn.id]: internationalEn };
export const DEFAULT_PROFILE = germany.id;
export const ROOM_TYPE_SETS = Object.fromEntries([roomsDe, roomsEn, roomsNl, roomsNo, roomsSv].map((s) => [s.id, s]));
export const ABBREVIATION_SETS = Object.fromEntries([abbreviationsDe, abbreviationsEn].map((s) => [s.id, s]));
export const PRINTERS = printers.printers;
export const PROFILE_FORMAT = "tactile-floor-plan-profile";

/** The fixed room types; "none" = no tile. Rule order inside a set follows the files. */
export const ROOM_TYPES = ["wet", "kitchen", "circulation", "living", "service", "none"];

export const SCHEMAS = {
  "settings-profile.schema.json": schemaProfile,
  "room-type-rules.schema.json": schemaRoomTypes,
  "classification-rules.schema.json": schemaClassification,
  "abbreviations.schema.json": schemaAbbreviations,
  "printers.schema.json": schemaPrinters,
};
const SCHEMA_OF = {
  profile: "settings-profile.schema.json", roomTypes: "room-type-rules.schema.json",
  classification: "classification-rules.schema.json", abbreviations: "abbreviations.schema.json", printers: "printers.schema.json",
};

export class ProfileError extends Error {
  constructor(code, params = {}, message = code) {
    super(message);
    this.code = code;
    this.params = params;
  }
}

const byId = (registry, kind) => (x) => {
  if (x && typeof x === "object") return x;
  const s = registry[x];
  if (!s) throw new ProfileError("profile.unknown_id", { kind, id: x }, `Unknown ${kind} "${x}"`);
  return s;
};

/** Printer preset by id. */
export function printer(id) {
  return byId(Object.fromEntries(PRINTERS.map((p) => [p.id, p])), "printer")(id);
}

/** Flat list of room-type rules [{type, patterns, texture}] of the sets in order, plus the fallback "living". */
export function roomTypeRules(sets, typeStyles = germany.type_styles) {
  const texture = (t) => (t === "none" ? "smooth" : typeStyles[t]?.texture || "smooth");
  const rules = [];
  for (const s of sets.map(byId(ROOM_TYPE_SETS, "room-type rule set"))) {
    for (const r of s.rules) rules.push({ type: r.type, patterns: [...r.patterns], texture: texture(r.type) });
  }
  rules.push({ type: "living", patterns: [], texture: texture("living") });
  return rules;
}

/** Abbreviations of the sets merged in order (the first set wins for equal names), then overrides. */
export function abbreviations(sets, overrides = {}) {
  const out = {};
  for (const s of sets.map(byId(ABBREVIATION_SETS, "abbreviation set"))) {
    for (const [k, v] of Object.entries(s.abbreviations)) if (!(k in out)) out[k] = [...v];
  }
  return { ...out, ...overrides };
}

/** Profile by id from the built-in profiles and the user's profiles. */
export function profileById(id, userProfiles = {}) {
  return byId({ ...PROFILES, ...userProfiles }, "settings profile")(id || DEFAULT_PROFILE);
}

/** A profile with overrides applied (overrides: partial profile; objects are merged one level deep). */
export function withOverrides(profile, overrides = {}) {
  const p = structuredClone(profile);
  for (const [k, v] of Object.entries(overrides || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && p[k] && typeof p[k] === "object" && !Array.isArray(p[k])) p[k] = { ...p[k], ...v };
    else p[k] = structuredClone(v);
  }
  return p;
}

/**
 * Settings values of a profile (the shape of DEFAULTS in settings.js, without the values the profile
 * does not set). Unknown ids of tables, presets, sets or printers throw ProfileError.
 */
export function profileValues(profile) {
  if (!TABLES[profile.braille_table]) throw new ProfileError("profile.unknown_id", { kind: "braille table", id: profile.braille_table });
  let preset;
  try { preset = dimensionPreset(profile.braille_dimensions); } catch (e) { throw new ProfileError("profile.unknown_id", { kind: "braille dimension preset", id: profile.braille_dimensions }); }
  const styles = profile.type_styles || germany.type_styles;
  const colours = { base: profile.base_colour || germany.base_colour };
  for (const t of ROOM_TYPES) if (t !== "none" && styles[t]?.colour) colours[t] = styles[t].colour;
  const out = {
    profile: profile.id,
    braille_table: profile.braille_table,
    braille_dimensions: preset.id,
    braille: { dot_diameter_mm: preset.dot_diameter_mm, dot_spacing_mm: preset.dot_spacing_mm, cell_spacing_mm: preset.cell_spacing_mm, ...(profile.braille || {}) },
    abbreviations: abbreviations(profile.abbreviations || [], profile.abbreviation_overrides),
    room_types: roomTypeRules(profile.room_type_sets, styles),
    colours,
    classification_sets: profile.classification_sets.map(byId(CLASSIFICATION_SETS, "classification rule set")).map((s) => (CLASSIFICATION_SETS[s.id] === s ? s.id : s)),
    ...(profile.dimensions || {}),
  };
  if (profile.scale) out.scale = profile.scale;
  if (profile.printer) {
    const p = typeof profile.printer === "string" ? printer(profile.printer) : profile.printer;
    out.tiling = { bed_mm: [...p.bed_mm], bed_margin_mm: p.usable_margin_mm ?? 5 };
  }
  return out;
}

/** Validates a parsed object against one of the schemas; returns errors [{path, message, value}]. */
export function validateData(kind, value) {
  return validate(value, SCHEMAS[SCHEMA_OF[kind]], SCHEMAS);
}

/** The kind of a profile or rule set file, from its content. */
export function kindOf(value) {
  if (!value || typeof value !== "object") return null;
  if (value.format === PROFILE_FORMAT || "braille_table" in value) return "profile";
  if ("source" in value && Array.isArray(value.rules)) return "classification";
  if (Array.isArray(value.rules)) return "roomTypes";
  if ("abbreviations" in value) return "abbreviations";
  return null;
}

/**
 * Reads a profile or rule set file. Errors name the line: ProfileError code "profile.invalid" with
 * params {line, path, value, message}, or "profile.unreadable" for invalid JSON.
 * @param expected  optional kind ("profile", "roomTypes", "classification", "abbreviations")
 */
export function readProfileFile(text, expected = null) {
  let parsed;
  try { parsed = parseWithLines(text); } catch (e) {
    throw new ProfileError("profile.unreadable", { line: e.line ?? null }, e.message);
  }
  const { value, lines } = parsed;
  const kind = expected || kindOf(value);
  if (!kind || (expected && kindOf(value) && kindOf(value) !== expected)) {
    throw new ProfileError("profile.wrong_kind", { expected: expected || "profile", line: 1 }, "The file is not a profile or rule set of this app.");
  }
  const errors = validateData(kind, value);
  if (errors.length) {
    const e = errors[0];
    const shown = typeof e.value === "object" ? JSON.stringify(e.value) : String(e.value);
    throw new ProfileError("profile.invalid", { line: lineOf(lines, e.path), path: e.path, value: shown.slice(0, 80), message: e.message, keyword: e.keyword, detail: e.params || {} },
      `Line ${lineOf(lines, e.path)}: ${e.path} ${e.message} (${shown.slice(0, 80)})`);
  }
  if (kind === "profile") {
    // referenced ids must exist (inline sets are validated above)
    try { profileValues(value); } catch (e) {
      if (e instanceof ProfileError) throw new ProfileError("profile.unknown_reference", e.params, e.message);
      throw e;
    }
  }
  return { kind, value };
}

/** Profile as a file for export (*.tfp-profile.json): user rule sets inline, built-in ones as ids. */
export function profileFile(profile) {
  const { $schema, format, version, ...rest } = profile;
  return JSON.stringify({ format: PROFILE_FORMAT, version: "1.0", ...rest }, null, 2);
}

/** Names of the built-in braille tables, dimension presets, rule sets and printers (for the interface). */
export function catalogue() {
  return {
    profiles: Object.values(PROFILES).map((p) => ({ id: p.id, name: p.name })),
    tables: Object.values(TABLES).map((t) => ({ ...t.meta })),
    presets: DIMENSION_PRESETS.map((p) => ({ id: p.id, name: p.name, source: p.source })),
    roomTypeSets: Object.values(ROOM_TYPE_SETS).map((s) => ({ id: s.id, name: s.name, language: s.language })),
    classificationSets: Object.values(CLASSIFICATION_SETS).map((s) => ({ id: s.id, name: s.name, source: s.source })),
    abbreviationSets: Object.values(ABBREVIATION_SETS).map((s) => ({ id: s.id, name: s.name, language: s.language })),
    printers: PRINTERS,
  };
}
