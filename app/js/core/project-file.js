// Project files (*.tfp.json): settings profile with the project's overrides, and settings,
// corrections, guide paths and plate cuts per storey.
// The IFC file itself is never modified or embedded; the project records its name, size and a
// hash of its header so that a project can be matched to its model.
//
// Also reads project files of the private predecessor (*.tastmodell.json, German keys).
import { convertLegacySettings, LEGACY_ROOM_TYPES } from "./settings.js";

export const FORMAT = "tactile-floor-plan-project";
export const FORMAT_VERSION = "1.1";
/** Profile of project files without profile information (format 1.0 and legacy files). */
export const LEGACY_PROFILE = { id: "germany", overrides: {} };
const LEGACY_FORMAT = "tastmodell-projekt";

export class ProjectFileError extends Error {
  constructor(code, params = {}, message = code) {
    super(message);
    this.code = code;
    this.params = params;
  }
}

/**
 * Settings of a storey that has not been edited yet. Scale and print bed come from the settings
 * profile unless given here.
 */
export function newStoreySettings(storey, { title = "", scale, bed_mm } = {}) {
  const settings = { title, name: storey.name.split("|")[0].trim() };
  if (scale) settings.scale = scale;
  if (bed_mm) settings.tiling = { bed_mm: [...bed_mm] };
  return {
    section: { extra_rotation: 0, section_height_m: 1.1, variants_off: [], added_areas: [], floor_levels: [] },
    settings,
    extras: { rooms: {}, derived: [], guidePaths: [], crop: null },
    cuts: [],
    layers: { textures: true, braille: true, numbers: false },
  };
}

/** SHA-256 (hex) of the first 4 KB of an IFC file: identifies the model without storing it. */
export async function ifcHeaderHash(bytes) {
  const head = bytes.subarray(0, 4096);
  const digest = await crypto.subtle.digest("SHA-256", head);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Serialise a project.
 * @param storeys  {storeyId: storey settings}
 * @param ifc      {name, size, header_sha256}
 * @param profile  {id, overrides, definition?}: definition = the whole profile when it is a user
 *                 profile, so that the project opens on another computer
 */
export function serializeProject(storeys, ifc, appVersion = "", profile = LEGACY_PROFILE) {
  return JSON.stringify({ format: FORMAT, version: FORMAT_VERSION, app_version: appVersion, ifc, profile, storeys }, null, 1);
}

/**
 * Parse a project file (current or legacy format).
 * @returns {storeys, ifc, profile: {id, overrides, definition?}, legacy: boolean, warnings: [{code, params}]}
 */
export function parseProject(text) {
  let d;
  try {
    d = JSON.parse(text);
  } catch (e) {
    throw new ProjectFileError("project.unreadable", {}, "The file is not a readable project file.");
  }
  if (d && d.format === LEGACY_FORMAT) return convertLegacyProject(d);
  if (!d || d.format !== FORMAT) throw new ProjectFileError("project.not_a_project", {}, "The file is not a project file of this app.");
  const [major] = String(d.version || "0").split(".").map(Number);
  const [supported] = FORMAT_VERSION.split(".").map(Number);
  if (major > supported) {
    throw new ProjectFileError("project.newer_version", { file: d.version, supported: FORMAT_VERSION },
      `The project file has format version ${d.version}; this app supports ${FORMAT_VERSION}.`);
  }
  const warnings = [];
  const known = new Set(["format", "version", "app_version", "ifc", "profile", "storeys"]);
  for (const k of Object.keys(d)) if (!known.has(k)) warnings.push({ code: "project.unknown_key", params: { key: k } });
  const profile = d.profile && typeof d.profile.id === "string"
    ? { id: d.profile.id, overrides: d.profile.overrides || {}, ...(d.profile.definition ? { definition: d.profile.definition } : {}) }
    : structuredClone(LEGACY_PROFILE);
  return { storeys: d.storeys || {}, ifc: d.ifc || {}, profile, legacy: false, warnings };
}

/** Checks whether a project belongs to the loaded IFC file. */
export function matchesIfc(project, ifc) {
  if (project.ifc.header_sha256 && ifc.header_sha256) return project.ifc.header_sha256 === ifc.header_sha256;
  return project.ifc.name === ifc.name && (project.ifc.size == null || project.ifc.size === ifc.size);
}

// ------------------------------------------------------------------------------------- legacy

const DIRECTIONS = { rechts: "right", links: "left", oben: "up", unten: "down" };
const roomTypeOf = (t) => (t == null ? t : LEGACY_ROOM_TYPES[t] ?? t);
const roomId = (id) => (typeof id === "string" ? id.replace(/^abgeleitet-/, "derived-") : id);

/** Converts the settings of one storey from the predecessor's format. */
export function convertLegacyStorey(e = {}) {
  const unknown = [];
  const s = e.schnitt || {};
  const section = {
    extra_rotation: s.drehung_extra ?? 0,
    section_height_m: s.schnitthoehe_m ?? 1.1,
    variants_off: s.varianten_aus || [], // lang-ok: language data
    added_areas: s.bereich_plus || [],
    floor_levels: (s.boden_korrektur || []).map((k) => ({ area: k.bereich, floor_rel_m: k.boden_rel_m })),
  };
  const { settings, unknown: u } = convertLegacySettings(e.param || {});
  unknown.push(...u.map((k) => `param.${k}`));
  const x = e.extras || {};
  const rooms = {};
  for (const [id, a] of Object.entries(x.raeume || {})) {
    rooms[roomId(id)] = { name: a.name, type: roomTypeOf(a.typ), braille: a.braille, off: a.aus }; // lang-ok: language data
  }
  const extras = {
    rooms,
    derived: (x.abgeleitet || []).map((a) => ({ name: a.name, area: a.bereich, door_m: a.tuer_m, type: roomTypeOf(a.typ) })),
    guidePaths: (x.leitwege || []).map((l) => ({ area: l.bereich, line: l.linie, width_m: l.breite_m, direction: l.richtung, source: l.quelle })),
    crop: x.ausschnitt ?? null,
  };
  const cuts = (e.mosaik || []).map((c) => ({
    axis: c.achse, pos: c.pos, joints: (c.nasen || []).map((n) => ({ pos: n.pos, dir: DIRECTIONS[n.richtung] ?? n.richtung })),
  }));
  const ev = e.ebenen || {};
  const layers = { textures: ev.texturen ?? true, braille: ev.braille ?? true, numbers: ev.nummern ?? false };
  return { storey: { section, settings, extras, cuts, layers }, unknown };
}

function convertLegacyProject(d) {
  const storeys = {}, warnings = [];
  for (const [id, e] of Object.entries(d.projekt || {})) {
    const { storey, unknown } = convertLegacyStorey(e);
    storeys[id] = storey;
    for (const k of unknown) warnings.push({ code: "project.unknown_key", params: { key: k } });
  }
  const ifc = { name: d.ifc?.name, size: d.ifc?.groesse };
  return { storeys, ifc, profile: structuredClone(LEGACY_PROFILE), legacy: true, warnings };
}
