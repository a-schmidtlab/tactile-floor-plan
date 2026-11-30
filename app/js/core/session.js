// Calculation session: holds the loaded model and answers messages from the interface.
// worker.js connects it to a Web Worker; tests drive it directly in Node.
//
// Messages (interface -> session), see docs/architecture.md:
//   {type: "load", data: ArrayBuffer, wasm?: ArrayBuffer, classification?: rule sets}
//   {type: "labels", labels: {room, guidePath, plateAndWalls, tile, plate, ...}}   localized name templates
//   {type: "compute", storeyId, storey, profile?}  storey = storey settings (project-file.js),
//                                                  profile = settings profile with overrides applied
//   {type: "propose"}                              automatic cuts for the last computed storey
//   {type: "joints", index, axis, pos, dir}        joints for a cut placed by hand
//   {type: "pdfGuidePaths", wall, guide, w, h, res, layers}
//   {type: "export", format, plate}                format: 3mf | stl | stl-single | ifc | ifc-original | dxf | legend
//                                                  plate: null (whole model) | "all" | index
// Answers (session -> interface):
//   progress {key, fraction, params} | loaded | result | proposal | joints | pdfGuidePaths | export | error {code, params, message}
import { readIfc } from "./ifc-reader.js";
import { prepareModel, extractFloorPlan } from "./section.js";
import { buildTactileModel } from "./tactile-model.js";
import { withValues, roomType } from "./settings.js";
import { profileValues } from "./profiles.js";
import { table as brailleTable } from "./braille/index.js";
import * as Tiling from "./tiling.js";
import { buildMeshes } from "./mesh.js";
import { build3mf, stlZip, stl } from "./export-print.js";
import { buildIfc4, buildDxf } from "./export-cad.js";
import { renderSvg, pathData } from "./preview-svg.js";
import { registerPdfGuidePaths } from "./guide-paths.js";
import { buildLegend, DEFAULT_LEGEND_TEXTS } from "./legend.js";
import * as G from "./geometry.js";

/** Name templates with {placeholders}; the interface sends translations. */
export const DEFAULT_LABELS = {
  room: "Room {n}",
  guidePath: "Guide path",
  plateAndWalls: "Plate and walls",
  tile: "Tile {nr} {name}",
  plate: "Plate {nr}",
  plateTitle: "{name} plate {nr}",
  fileModel: "{name} tactile model",
  fileOriginal: "{name} original position",
  fileStl: "{name} STL",
  fileLegend: "{name} legend",
  description: "Tactile model 1:{scale}",
  legend: null, // texts for buildLegend(); null = English defaults
};

const fill = (template, params) => template.replace(/\{(\w+)\}/g, (_, k) => (params[k] ?? ""));
const safeName = (s) => s.replace(/[\\/:*?"<>|]/g, "_").trim();

/**
 * @param W     web-ifc module
 * @param post  (message, transfer?) => void
 */
export function createSession(W, post) {
  let model = null, prepared = null;
  let planCache = { key: null, plan: null };
  let last = null; // {m, S, plates, plan, name}
  let labels = { ...DEFAULT_LABELS };
  const progress = (key, fraction, params = {}) => post({ type: "progress", key, fraction, params });

  const names = () => ({
    room: (n) => fill(labels.room, { n }),
    guidePath: labels.guidePath,
    plateAndWalls: labels.plateAndWalls,
    tile: (nr, name) => fill(labels.tile, { nr, name }),
  });

  async function load(msg) {
    // single-file build: the WASM bytes come with the message, otherwise from vendor/
    let wasm = msg.wasmPath ?? null;
    if (msg.wasm) {
      const url = URL.createObjectURL(new Blob([msg.wasm], { type: "application/wasm" }));
      wasm = () => url;
    }
    model = await readIfc(W, new Uint8Array(msg.data), progress, wasm, { classification: msg.classification });
    progress("progress.prepare", 0.95);
    prepared = prepareModel(model);
    planCache = { key: null, plan: null };
    last = null;
    const variants = [...new Set([...model.elements.values()].map((e) => e.variant).filter(Boolean))].sort();
    post({
      type: "loaded",
      // storeys with spaces or (models without IfcSpace) with walls
      storeys: model.storeys.filter((g) => g.spaces.length || g.walls).map((g) => ({ id: g.id, name: g.name, spaces: g.spaces.length, walls: g.walls, elevation: g.elevation, z: g.z })),
      variants,
      elements: model.elements.size,
      schema: model.schema, unit: model.unit, warnings: model.warnings, classification: model.classification,
    });
  }

  function compute(msg) {
    if (!model) throw codedError("session.no_model", "No IFC file loaded");
    const st = msg.storey;
    const t0 = Date.now();
    // re-cut only when the storey or the section options change
    const key = JSON.stringify([msg.storeyId, st.section]);
    if (planCache.key !== key) {
      progress("progress.section", 0.2);
      planCache = { key, plan: extractFloorPlan(model, prepared, msg.storeyId, st.section) };
    }
    const plan = planCache.plan;
    if (!plan) throw codedError("session.empty_storey", "The storey has neither spaces nor walls");
    progress("progress.tactile", 0.5);
    const S = msg.profile ? withValues(st.settings, withValues(profileValues(msg.profile))) : withValues(st.settings);
    const m = buildTactileModel(plan, S, st.extras, names());
    const plates = st.cuts && st.cuts.length ? Tiling.plates(m, st.cuts, S.tiling) : [];
    const hint = Tiling.scaleHint(m, S);
    if (hint) m.warnings.push(hint);
    last = { m, S, plates, plan, name: `${st.settings.name || plan.name}` };
    const [, H0] = m.plate;
    const { k, dx, dy } = m.mapping;
    // helper layers for the interface (model mm, SVG paths with mirrored y)
    const mmFromPlan = (g) => G.translate(G.affine(g, [k, 0, 0, 0, k, 0]), dx, dy);
    const aids = {
      area: pathData(mmFromPlan(plan.area), H0),
      raisedZone: plan.raisedZone ? pathData(mmFromPlan(plan.raisedZone), H0) : "",
    };
    const edits = st.extras.rooms || {};
    const rooms = plan.spaces.map((r) => {
      const a = edits[r.id] || {};
      const rt = a.type ? S.room_types.find((t) => t.type === a.type) : roomType(a.name ?? r.name, S);
      const tile = m.tiles.find((f) => f.id === r.id);
      const issue = m.brailleIssues.find((x) => !x.title && x.name === (a.name ?? r.name));
      return { id: r.id, ifcName: r.name, name: a.name ?? r.name, type: rt ? rt.type : "living", off: !!a.off,
        braille: tile ? tile.braille_text : null, ownBraille: a.braille || "", area: +(r.geom.getArea()).toFixed(1),
        floor_rel_m: r.floor_rel_m, brailleIssue: issue ? { text: issue.text, character: issue.character } : null };
    });
    post({
      type: "result",
      svg: renderSvg(m, S, { plates, layers: st.layers, labels: { plate: (nr) => fill(labels.plate, { nr }) } }),
      plate: m.plate, mapping: m.mapping, aids,
      rooms, tiles: m.tiles.length, legend: m.legend, warnings: m.warnings,
      brailleIssues: m.brailleIssues, brailleTable: m.brailleTable,
      floorLevels: plan.floorLevels, withoutSpaces: plan.withoutSpaces,
      plates: plates.map((t) => ({ size: t.size, fits: t.fits, tiles: t.tiles.length, chamfer: t.chamfer, warnings: t.warnings })),
      duration: Date.now() - t0,
    });
  }

  function propose() {
    if (!last) throw codedError("session.no_result", "Compute a storey first");
    progress("progress.propose", 0.5);
    post({ type: "proposal", cuts: Tiling.proposeCuts(last.m, last.S.tiling) });
  }

  function joints(msg) {
    if (!last) throw codedError("session.no_result", "Compute a storey first");
    post({ type: "joints", index: msg.index, joints: Tiling.jointsForCut(last.m, last.S.tiling, msg.axis, msg.pos, msg.dir) });
  }

  function pdfGuidePaths(msg) {
    const plan = planCache.plan;
    if (!plan) throw codedError("session.no_result", "Compute a storey first");
    const r = registerPdfGuidePaths(plan, msg, progress);
    post({ type: "pdfGuidePaths", guidePaths: r.guidePaths, layers: msg.layers, rotation: r.rotation, overlap: r.overlap });
  }

  /**
   * Inverse mapping model mm -> IFC world coordinates (mm): plan metres (x' = (x − dx)/k),
   * plan rotation back, model origin added; heights scaled to building size above the storey.
   */
  function originalPosition(plan, m) {
    const { k, dx, dy } = m.mapping;
    const w = (-plan.rotation * Math.PI) / 180, c = Math.cos(w), s = Math.sin(w);
    const [ux, uy] = model.origin;
    return (x, y, z) => {
      const px = (x - dx) / k, py = (y - dy) / k;
      return [(px * c - py * s + ux) * 1000, (px * s + py * c + uy) * 1000, (plan.z + z / k) * 1000];
    };
  }

  function exportFiles(msg) {
    if (!last) throw codedError("session.no_result", "Compute a storey first");
    const { m, S, plates, name } = last;
    const files = [];
    if (msg.format === "dxf") {
      post({ type: "export", files: [{ name: safeName(fill(labels.fileModel, { name })) + ".dxf", data: buildDxf(m, S, plates, { plate: (nr) => fill(labels.plate, { nr }) }) }] });
      return;
    }
    if (msg.format === "legend") {
      const tb = brailleTable(S.braille_table);
      const info = { name, scale: S.scale, title: S.title, roomTypes: S.room_types, table: { name: tb.meta.name, reviewStatus: tb.meta.reviewStatus } };
      const L = buildLegend(m, info, labels.legend ? { ...DEFAULT_LEGEND_TEXTS, ...withFunctions(labels.legend) } : DEFAULT_LEGEND_TEXTS);
      const base = safeName(fill(labels.fileLegend, { name }));
      post({ type: "export", files: [{ name: base + ".txt", data: new TextEncoder().encode(L.text) }, { name: base + ".html", data: new TextEncoder().encode(L.html) }] });
      return;
    }
    // plate: null = whole model, "all" = every plate separately, number = one plate
    let sources;
    if (msg.plate == null) sources = [{ m, nr: null }];
    else if (msg.plate === "all") sources = plates.map((t, i) => ({ m: Tiling.cropToPlate(m, t), nr: i + 1 }));
    else sources = [{ m: Tiling.cropToPlate(m, plates[msg.plate]), nr: msg.plate + 1 }];
    for (const q of sources) {
      const title = q.nr ? fill(labels.plateTitle, { name, nr: q.nr }) : name;
      progress("progress.meshes", 0.5, { name: title });
      const meshes = buildMeshes(q.m, S, names());
      if (msg.format === "ifc" || msg.format === "ifc-original") {
        const props = new Map();
        meshes.forEach((n, i) => {
          if (!n.tileNumber) return;
          const f = q.m.tiles.find((x, j) => (x.nr ?? j) + 1 === n.tileNumber);
          if (f) props.set(i, { Room: f.name, Braille: f.braille_text || "", Area_m2: f.area_m2 ?? undefined, Texture: f.texture });
        });
        const info = { name: title, props, description: fill(labels.description, { scale: S.scale }), version: msg.version };
        if (msg.format === "ifc-original") info.transform = originalPosition(last.plan, m);
        const file = fill(msg.format === "ifc" ? labels.fileModel : labels.fileOriginal, { name: title });
        files.push({ name: safeName(file) + ".ifc", data: buildIfc4(meshes, info) });
        continue;
      }
      if (msg.format === "3mf") files.push({ name: safeName(title) + ".3mf", data: build3mf(meshes, title, { version: msg.version, lang: msg.lang }) });
      else if (msg.format === "stl") files.push({ name: safeName(fill(labels.fileStl, { name: title })) + ".zip", data: stlZip(meshes, safeName(title)) });
      else if (msg.format === "stl-single") meshes.forEach((n) => files.push({ name: safeName(`${title} ${n.name}`) + ".stl", data: stl(n) }));
    }
    post({ type: "export", files });
  }

  async function handle(msg) {
    try {
      if (msg.type === "load") await load(msg);
      else if (msg.type === "labels") labels = { ...DEFAULT_LABELS, ...msg.labels };
      else if (msg.type === "compute") compute(msg);
      else if (msg.type === "propose") propose();
      else if (msg.type === "joints") joints(msg);
      else if (msg.type === "pdfGuidePaths") pdfGuidePaths(msg);
      else if (msg.type === "export") exportFiles(msg);
      else throw codedError("session.unknown_message", `Unknown message type ${msg.type}`);
    } catch (err) {
      post({ type: "error", code: err?.code || "session.failed", params: err?.params || {}, message: String(err?.message ?? err), stack: err?.stack });
    }
  }

  return { handle, get model() { return model; }, get last() { return last; } };
}

function codedError(code, message) {
  const e = new Error(message);
  e.code = code;
  return e;
}

// legend texts arrive as plain strings with {placeholders}; turn the templated ones into functions
function withFunctions(t) {
  const out = { ...t };
  if (typeof t.heading === "string") out.heading = (name, scale) => fill(t.heading, { name, scale });
  if (typeof t.title === "string") out.title = (title) => fill(t.title, { title });
  if (typeof t.textures === "string") out.textures = (list) => fill(t.textures, { list });
  if (typeof t.table === "string") out.table = (name) => fill(t.table, { name });
  return out;
}
