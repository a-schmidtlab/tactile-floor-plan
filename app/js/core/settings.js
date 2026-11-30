// Default settings of the tactile model (see docs/tactile-design.md).
// All lengths are model millimetres unless the name says otherwise.

// The values that come from a settings profile (braille, room types, colours, printer) are those of
// the built-in "Germany" profile; profiles.js computes them for other profiles.
import { PROFILES, DEFAULT_PROFILE, profileValues, profileById, withOverrides } from "./profiles.js";

const GERMANY = profileValues(PROFILES[DEFAULT_PROFILE]);

export const DEFAULTS = {
  scale: 100,                  // 1:100 ("1 cm = 1 m")
  title: "",                   // braille title on the strip at the bottom
  margin_mm: 4.0,
  title_strip_mm: 12.0,

  // heights (extrusion)
  plate_mm: 2.0,
  wall_height_mm: 4.0,
  low_height_mm: 2.0,          // windows, curtain walls, parapets
  stair_height_mm: 1.2,
  tile_height_mm: 0.6,
  texture_height_mm: 0.8,
  braille_height_mm: 0.7,

  // walls
  wall_allowance_mm: 0.0,      // IFC walls are dimensionally exact
  min_wall_width_mm: 1.6,
  min_wall_fragment_mm2: 2.0,
  window_allowance_mm: 0.0,
  separation_mm: 0.05,         // distance of windows and ribs to walls (clean meshes)

  // stairs
  step_max_depth_mm: 4.5,      // tread depth < 45 cm (at 1:100) -> rib, otherwise landing (flat)
  stair_rib_inset_mm: 0.35,
  rib_min_width_mm: 0.8,

  // tiles and textures
  tile_gap_mm: 0.8,
  tile_opening_mm: 2.0,
  tile_min_area_mm2: 20,
  dot_diameter_mm: 2.5,
  dot_pitch_mm: 4.5,
  groove_pitch_mm: 3.5,
  groove_width_mm: 1.2,
  texture_margin_mm: 0.8,

  // orientation
  chamfer_mm: 12.0,

  // braille: table and dimensions (preset of the profile; DIN 32976 in "Germany")
  profile: GERMANY.profile,
  braille_table: GERMANY.braille_table,
  braille_dimensions: GERMANY.braille_dimensions,
  braille: {
    ...GERMANY.braille,        // dot_diameter_mm, dot_spacing_mm, cell_spacing_mm
    edge_mm: 1.2,              // distance of the label to the tile edge
    clearance_mm: 1.5,         // texture-free margin around braille
  },

  // room types: rules [{type, patterns, texture}] of the profile's rule sets, last = fallback
  room_types: GERMANY.room_types,
  // braille abbreviations: room name -> texts from long to short
  abbreviations: GERMANY.abbreviations,
  // element classification rule sets (used when reading the IFC file)
  classification_sets: GERMANY.classification_sets,

  // tile colours (preview and 3MF); base = plate and walls
  colours: GERMANY.colours,

  // print plates: default bed of a large printer (one nozzle)
  tiling: {
    bed_mm: [325, 320],
    bed_margin_mm: 5.0,
    gap_mm: 0.3,
    joint_neck_mm: 5.0,
    joint_head_diameter_mm: 9.0,
    joint_depth_mm: 7.0,
  },
};

/** Deep copy of the base (default: DEFAULTS) with values overridden (nested objects are merged one level deep). */
export function withValues(values = {}, base = DEFAULTS) {
  const s = structuredClone(base);
  for (const [k, v] of Object.entries(values)) {
    if (v && typeof v === "object" && !Array.isArray(v) && s[k] && typeof s[k] === "object" && !Array.isArray(s[k])) Object.assign(s[k], v);
    else s[k] = v;
  }
  return s;
}

/**
 * Settings for a computation: profile (with the project's profile overrides) -> storey settings.
 * @param profile  profile object or id
 * @param storeySettings  the storey's settings (overrides)
 * @param userProfiles  {id: profile} of the user
 */
export function settingsFor(profile, profileOverrides = {}, storeySettings = {}, userProfiles = {}) {
  const p = withOverrides(typeof profile === "object" && profile ? profile : profileById(profile, userProfiles), profileOverrides);
  return withValues(storeySettings, withValues(profileValues(p)));
}

/** Room type and texture for a room name. Patterns match at word starts
 *  ("Gang" matches "Gang 2" but not "Eingang"). */
export function roomType(name, S = DEFAULTS) {
  const n = (name || "").toLowerCase();
  const matches = (p) => new RegExp(`(^|[^\\p{L}])${p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "u").test(n);
  for (const rt of S.room_types) if (rt.patterns.some(matches)) return rt;
  return S.room_types[S.room_types.length - 1];
}

// ----------------------------------------------------------------------------------------------
// Legacy: setting keys and values of the private predecessor (German), used to read old project
// files (*.tastmodell.json). Every key of the predecessor's settings is listed.

export const LEGACY_KEYS = {
  massstab: "scale", titel: "title", rand_mm: "margin_mm", titel_leiste_mm: "title_strip_mm",
  platte_mm: "plate_mm", wand_hoehe_mm: "wall_height_mm", niedrig_hoehe_mm: "low_height_mm",
  treppe_hoehe_mm: "stair_height_mm", fliese_hoehe_mm: "tile_height_mm", textur_hoehe_mm: "texture_height_mm",
  braille_hoehe_mm: "braille_height_mm", wand_zugabe_mm: "wall_allowance_mm", min_wandstaerke_mm: "min_wall_width_mm",
  min_wandstueck_mm2: "min_wall_fragment_mm2", fenster_zugabe_mm: "window_allowance_mm", trennung_mm: "separation_mm",
  stufe_max_tiefe_mm: "step_max_depth_mm", treppe_rippe_einzug_mm: "stair_rib_inset_mm", rippe_min_breite_mm: "rib_min_width_mm",
  fliesen_fuge_mm: "tile_gap_mm", fliesen_oeffnen_mm: "tile_opening_mm", fliese_min_mm2: "tile_min_area_mm2",
  noppen_d_mm: "dot_diameter_mm", noppen_raster_mm: "dot_pitch_mm", rillen_raster_mm: "groove_pitch_mm",
  rillen_breite_mm: "groove_width_mm", textur_randabstand_mm: "texture_margin_mm", fase_mm: "chamfer_mm",
  braille: "braille", raumtypen: "room_types", braille_texte: "abbreviations", farben: "colours", mosaik: "tiling",
  name: "name",
};
export const LEGACY_BRAILLE_KEYS = {
  punkt_d_mm: "dot_diameter_mm", punktabstand_mm: "dot_spacing_mm", zeichenabstand_mm: "cell_spacing_mm",
  rand_mm: "edge_mm", freiraum_mm: "clearance_mm",
};
export const LEGACY_TILING_KEYS = {
  druckbett_mm: "bed_mm", rand_druckbett_mm: "bed_margin_mm", spalt_mm: "gap_mm",
  nase_hals_mm: "joint_neck_mm", nase_kopf_d_mm: "joint_head_diameter_mm", nase_tiefe_mm: "joint_depth_mm",
};
export const LEGACY_COLOUR_KEYS = {
  rohbau: "base", nass: "wet", kueche: "kitchen", erschliessung: "circulation", wohnen: "living", neben: "service",
};
export const LEGACY_ROOM_TYPES = {
  nass: "wet", kueche: "kitchen", erschliessung: "circulation", wohnen: "living", neben: "service", keine: "none",
};
export const LEGACY_TEXTURES = { noppen: "dots", diagonal: "diagonal", laengs: "longitudinal", glatt: "smooth" };

/** Converts predecessor settings (German keys) to current settings. Unknown keys are returned separately. */
export function convertLegacySettings(old = {}) {
  const out = {}, unknown = [];
  const mapObject = (obj, map, prefix) => {
    const r = {};
    for (const [k, v] of Object.entries(obj || {})) {
      if (k in map) r[map[k]] = v;
      else unknown.push(`${prefix}.${k}`);
    }
    return r;
  };
  for (const [k, v] of Object.entries(old)) {
    const key = LEGACY_KEYS[k];
    if (!key) { unknown.push(k); continue; }
    if (key === "braille") out.braille = mapObject(v, LEGACY_BRAILLE_KEYS, "braille");
    else if (key === "tiling") out.tiling = mapObject(v, LEGACY_TILING_KEYS, "mosaik");
    else if (key === "colours") out.colours = mapObject(v, LEGACY_COLOUR_KEYS, "farben");
    else if (key === "room_types") {
      out.room_types = (v || []).map((rt) => ({
        type: LEGACY_ROOM_TYPES[rt.typ] ?? rt.typ, patterns: rt.muster || [], texture: LEGACY_TEXTURES[rt.textur] ?? rt.textur,
      }));
    } else out[key] = v;
  }
  return { settings: out, unknown };
}
