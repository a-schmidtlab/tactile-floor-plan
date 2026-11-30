// Interface state and per-storey settings. The storey settings (see core/project-file.js) are what
// the worker computes from and what project files store; pure interface state (current step,
// visited steps) is neither sent to the worker nor saved.
import { DEFAULTS } from "../core/settings.js";
import { newStoreySettings } from "../core/project-file.js";

export const state = {
  file: null,           // {name, size, header_sha256}
  modelInfo: null,      // "loaded" answer of the worker (schema, unit, elements, warnings)
  storeys: [],
  variants: [],
  storeyId: null,
  project: {},          // storeyId -> storey settings
  result: null,
  tool: null,           // guide | room | crop | area | floor
  drawing: [],          // points of the current tool (plan metres)
  cursor: null,         // keyboard crosshair of the current tool (plan metres)
  view: null,           // viewBox [x, y, w, h]
  loadWarnings: [],
  note: null,           // one-off message for the next result (e.g. PDF guide paths)
  // interface only
  step: 1,
  visited: {},          // storeyId -> Set of visited steps
  exported: {},         // storeyId -> true after the first export
  answers: 0,           // number of results/errors (for tests and announcements)
};

/** Actions provided by main.js (avoids circular imports). */
export const actions = {
  compute: () => {},
  send: () => {},
  refresh: () => {},    // redraw stepper, messages, footer
};

/** The steps of the wizard (number = index + 1); names come from the language files. */
export const STEPS = [
  { id: "load" }, { id: "storey" }, { id: "align" }, { id: "rooms" },
  { id: "guide", optional: true }, { id: "plates" }, { id: "export" },
];

/** Braille title from common German storey names (EG, 1. OG, UG, DG). */
export function titleFromStoreyName(name) {
  const n = name.toUpperCase();
  let m = /(\d+)\s*\.?\s*OG/.exec(n);
  if (m) return `og ${m[1]}`;
  m = /(\d+)\s*\.?\s*UG/.exec(n);
  if (m) return `ug ${m[1]}`;
  if (/\bEG\b/.test(n)) return "eg";
  if (/\bDG\b/.test(n)) return "dg";
  return "";
}

export function newSettings(storey) {
  return newStoreySettings(storey, { title: titleFromStoreyName(storey.name), bed_mm: DEFAULTS.tiling.bed_mm });
}

/** Settings of the selected storey. */
export const S = () => state.project[state.storeyId];

/** Fields of "heights and dimensions" (setting key; label key is dim.<key>). */
export const DIMENSIONS = [
  "plate_mm", "wall_height_mm", "low_height_mm", "stair_height_mm", "tile_height_mm", "texture_height_mm",
  "braille_height_mm", "min_wall_width_mm", "tile_gap_mm", "margin_mm", "title_strip_mm", "chamfer_mm",
];

export const ROOM_TYPES = [...new Set(DEFAULTS.room_types.map((t) => t.type))];

/** Texture of a room type (first entry of the rule table). */
export function textureOf(type) {
  if (type === "none") return null;
  return DEFAULTS.room_types.find((t) => t.type === type)?.texture || "smooth";
}

export function visited(n) {
  const s = (state.visited[state.storeyId] ||= new Set());
  if (n != null) s.add(n);
  return s;
}

/** The whole model fits the bed without splitting (both orientations, margin as in tiling.js). */
export function fitsWhole() {
  const m = state.result;
  if (!m || !S()) return true;
  const [W, H] = m.plate;
  const [bw, bh] = S().settings.tiling?.bed_mm || DEFAULTS.tiling.bed_mm;
  const bm = DEFAULTS.tiling.bed_margin_mm;
  return (W <= bw - 2 * bm && H <= bh - 2 * bm) || (W <= bh - 2 * bm && H <= bw - 2 * bm);
}
