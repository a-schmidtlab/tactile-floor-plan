// Structured warnings: the core never produces user-facing sentences, only a code, a severity,
// the wizard step the warning belongs to and parameters. The interface renders them in the
// user's language; formatWarning() gives an English text for logs and tests.

/**
 * @param code      stable identifier, e.g. "walls.thin"
 * @param params    values shown in the message
 * @param options   {severity: "info" | "warning" | "error", step: wizard step 1–7}
 */
export function warning(code, params = {}, { severity = "warning", step = STEP_OF[code.split(".")[0]] ?? 3 } = {}) {
  return { code, severity, step, params };
}

// default wizard step per code family
const STEP_OF = { model: 1, storey: 1, elements: 3, walls: 3, scale: 3, braille: 4, tiles: 4, rooms: 4, guide: 5, pdf: 5, plate: 6, tiling: 6 };

/** English text of every warning code (used for logs, tests and as fallback). */
export const MESSAGES = {
  "model.unit_assumed_metre": () => "Length unit could not be read; metres assumed.",
  "model.spaces_without_geometry": (p) => `${p.count} spaces have no geometry and are not used.`,
  "model.spaces_assigned_by_height": (p) => `${p.count} spaces without storey were assigned to a storey by their height.`,
  "storey.elevation_from_walls": (p) => `${p.storey}: storey elevation taken from the walls (${p.walls_m} m) instead of the placement (${p.placement_m} m).`,
  "walls.thin": (p) => `${p.count} wall parts are thinner than ${p.min_mm} mm and were thickened.`,
  "elements.skipped": (p) => `${p.count} elements with faulty geometry were skipped: ${(p.ids || []).join(", ")}${p.count > (p.ids || []).length ? " …" : ""}`,
  "braille.too_small": (p) => `No braille (too small): ${p.tiles.map((t) => `${t.name} (${t.area_m2} m²)`).join(", ")}`,
  "scale.many_plates": (p) => `The model (${p.size_mm.join(" × ")} mm) needs about ${p.plates_estimate} print plates.` +
    (p.scale_for_4 ? ` At 1:${p.scale_for_4} it would be at most 4` : "") + (p.scale_for_1 ? `, at 1:${p.scale_for_1} one.` : ".") +
    " A smaller scale makes rooms, doors and braille areas tighter; consider a crop instead of the whole storey.",
  "plate.disconnected": () => "Plate is not connected; check the cuts.",
  "plate.tile_split": (p) => `Tile ${p.tile} ${p.name} is split.`,
  "plate.tile_sliver": (p) => `Tile ${p.tile} ${p.name}: narrow remainder.`,
  "plate.braille_cut": (p) => `Tile ${p.tile} ${p.name}: braille dot is cut.`,
  "plate.thin_fragment": (p) => `Thin wall or stair fragment at (${p.x}, ${p.y}) mm.`,
  "plate.empty": () => "Plate without content (base plate only); it can be left out if the neighbouring plates are joined differently.",
  "plate.cut_without_joints": (p) => `${cutName(p)} has no puzzle joints; plates only butt against each other (glue them).`,
  "plate.cut_one_joint": (p) => `${cutName(p)} has only one puzzle joint.`,
  "plate.joint_through_tile": (p) => `${cutName(p)}: the joint at ${p.joint} mm passes through a tile.`,
};

const cutName = (p) => (p.axis === "x" ? `Vertical cut x = ${p.pos.toFixed(1)} mm` : `Horizontal cut y = ${p.pos.toFixed(1)} mm`);

export function formatWarning(w) {
  const f = MESSAGES[w.code];
  return f ? f(w.params) : `${w.code} ${JSON.stringify(w.params)}`;
}
