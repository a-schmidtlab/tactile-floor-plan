// Reads an IFC file with web-ifc: storeys, spaces, elements with category, layer, variant and
// triangle mesh. Meshes are in IFC world coordinates (metres, z up). web-ifc returns y up and
// converts geometry to metres; this module converts X = x, Y = −z, Z = y. Storey placements are
// read here and converted to metres with the file's length unit.
// Works for IFC2x3 and IFC4 from different authoring tools (see docs/tested-models.md).

import { warning } from "./warnings.js";

/** Decode IFC string escapes (\X\FC = ü, \X2\00FC\X0\, \S\…). */ // lang-ok: language data
export function decodeIfcText(s) {
  if (s == null) return "";
  if (typeof s === "object") s = s.value;
  if (typeof s !== "string") return String(s ?? "");
  return s
    .replace(/\\X2\\([0-9A-F]+)\\X0\\/gi, (_, h) => h.match(/.{4}/g).map((c) => String.fromCharCode(parseInt(c, 16))).join(""))
    .replace(/\\X\\([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\\S\\(.)/g, (_, c) => String.fromCharCode(c.charCodeAt(0) + 128))
    .replace(/''/g, "'");
}

const val = (x) => (x && typeof x === "object" && "value" in x ? x.value : x);

// Classes -> category. Parts (IfcBuildingElementPart, IfcMember, IfcPlate, …) inherit the category
// of their aggregating element (IfcRelAggregates), e.g. wall layers or curtain wall members.
const WALL = ["IFCWALL", "IFCWALLSTANDARDCASE", "IFCWALLELEMENTEDCASE", "IFCCOLUMN", "IFCCOLUMNSTANDARDCASE", "IFCCHIMNEY"];
const WINDOW = ["IFCWINDOW", "IFCWINDOWSTANDARDCASE", "IFCCURTAINWALL"];
const DOOR = ["IFCDOOR", "IFCDOORSTANDARDCASE"];
const STAIR = ["IFCSTAIR", "IFCSTAIRFLIGHT"];
const IGNORED = ["IFCBEAM", "IFCBEAMSTANDARDCASE", "IFCCOVERING", "IFCOPENINGELEMENT", "IFCOPENINGSTANDARDCASE", "IFCROOF", "IFCRAILING",
  "IFCSITE", "IFCSLAB", "IFCSLABSTANDARDCASE", "IFCSLABELEMENTEDCASE", "IFCFOOTING", "IFCPILE", "IFCRAMP", "IFCRAMPFLIGHT",
  "IFCFURNISHINGELEMENT", "IFCFURNITURE", "IFCSYSTEMFURNITUREELEMENT", "IFCFLOWTERMINAL", "IFCFLOWSEGMENT", "IFCFLOWFITTING",
  "IFCDISTRIBUTIONELEMENT", "IFCENERGYCONVERSIONDEVICE", "IFCFLOWCONTROLLER", "IFCSANITARYTERMINAL", "IFCLIGHTFIXTURE",
  "IFCANNOTATION", "IFCGRID", "IFCVIRTUALELEMENT", "IFCTRANSPORTELEMENT", "IFCGEOGRAPHICELEMENT", "IFCREINFORCINGBAR"];
const PARTS = ["IFCBUILDINGELEMENTPART", "IFCMEMBER", "IFCPLATE", "IFCBUILDINGELEMENTPROXY", "IFCELEMENTASSEMBLY"];

/**
 * Category of an element: space | wall | window | door | stair | other | null (ignored).
 * Order: IFC class; DIN 276 cost group in the layer name (common in German offices, e.g. Archicad
 * "2 | 331 | …"); category of the aggregating element (parts, layers); keyword in the layer name;
 * otherwise "other" (not used).
 */
export function classifyElement(type, layer, parentCategory = null) {
  // DIN 276 cost group in the layer name: Archicad "2 | 331 | …" or layers starting with the code
  const m = /^\d+ \| (\d{3}) \|/.exec(layer || "") || /^(\d{3})(?:[\s_.\-]|$)/.exec(layer || "");
  const c = m ? m[1] : "";
  if (type === "IFCSPACE") return "space";
  if (WINDOW.includes(type)) return "window";
  if (DOOR.includes(type)) return "door";
  if (STAIR.includes(type) || c === "350") return "stair";
  if (IGNORED.includes(type)) return null;
  // "Unterzüge" = downstand beams (German layer name) // lang-ok: language data
  if ((layer || "").includes("Unterzüge") || ["076", "000", "351", "352", "360"].includes(c)) return null; // lang-ok: language data
  if (["331", "332", "333", "335", "341", "342"].includes(c)) return "wall";
  if (WALL.includes(type)) return "wall";
  if (PARTS.includes(type)) {
    if (parentCategory) return parentCategory;
    const l = (layer || "").toLowerCase();
    // German and English keywords (wall, column, pillar, parapet / stair / window, glass, facade)
    if (/wand|wände|wall|mauer|stütze|stuetze|column|pfeiler|brüstung|parapet/.test(l)) return "wall"; // lang-ok: language data
    if (/treppe|stair/.test(l)) return "stair";
    if (/fenster|window|glas|curtain|fassade/.test(l)) return "window";
  }
  return "other";
}

/** Space name: prefer the field containing letters (Archicad/Revit: LongName = name, Name = number). */
export function spaceName(name, longName) {
  const hasLetters = (s) => /[A-Za-zÄÖÜäöüß]/.test(s || ""); // lang-ok: language data
  if (hasLetters(longName)) return longName;
  if (hasLetters(name)) return name;
  return longName || name || "";
}

/**
 * Reads an IFC file.
 * @param W         web-ifc module (browser: vendor/web-ifc-api.js, Node: node_modules/web-ifc)
 * @param data      Uint8Array of the file
 * @param progress  callback (messageKey, fraction 0..1, params)
 * @param wasmPath  optional: folder of web-ifc.wasm (browser) or function (path) => URL
 *                  (single-file build: embedded WASM as blob URL)
 * @returns {storeys, elements, openingOf, origin, schema, unit, warnings}
 */
export async function readIfc(W, data, progress = () => {}, wasmPath = null) {
  const api = new W.IfcAPI();
  // always the single-threaded WASM (the multi-threaded one needs special server headers)
  if (typeof wasmPath === "function") await api.Init(wasmPath, true);
  else {
    if (wasmPath) api.SetWasmPath(wasmPath, true);
    await api.Init(undefined, true);
  }
  progress("progress.ifc.open", 0.05);
  const m = api.OpenModel(data, { COORDINATE_TO_ORIGIN: false });
  const schema = api.GetModelSchema(m);
  const line = (id) => api.GetLine(m, id);
  const ids = (type) => {
    if (type == null) return [];
    const v = api.GetLineIDsWithType(m, type);
    const out = [];
    for (let i = 0; i < v.size(); i++) out.push(v.get(i));
    return out;
  };
  const typeName = (id) => String(api.GetNameFromTypeCode(api.GetLineType(m, id))).toUpperCase();
  const warnings = [];

  // Length unit (placements are in file units; web-ifc converts only the geometry)
  let unit = 1;
  const PREFIX = { EXA: 1e18, PETA: 1e15, TERA: 1e12, GIGA: 1e9, MEGA: 1e6, KILO: 1e3, HECTO: 100, DECA: 10, DECI: 0.1, CENTI: 0.01, MILLI: 1e-3, MICRO: 1e-6, NANO: 1e-9 };
  try {
    const project = line(ids(W.IFCPROJECT)[0]);
    const units = line(val(project.UnitsInContext)).Units.map((u) => line(val(u)));
    const length = units.find((u) => val(u.UnitType) === "LENGTHUNIT");
    if (length) {
      if (typeName(length.expressID) === "IFCSIUNIT") unit = PREFIX[val(length.Prefix)] ?? 1;
      else if (length.ConversionFactor) {
        const mw = line(val(length.ConversionFactor));
        const base = line(val(mw.UnitComponent));
        unit = Number(val(val(mw.ValueComponent))) * (PREFIX[val(base.Prefix)] ?? 1);
      }
    }
  } catch (e) {
    warnings.push(warning("model.unit_assumed_metre", {}, { step: 1 }));
  }

  // Layers: representation -> layer name
  progress("progress.ifc.layers", 0.1);
  const layerOfRep = new Map();
  for (const id of ids(W.IFCPRESENTATIONLAYERASSIGNMENT)) {
    const la = line(id);
    for (const it of la.AssignedItems || []) layerOfRep.set(val(it), decodeIfcText(la.Name));
  }
  const layerOf = (el) => {
    const pds = val(el.Representation);
    if (!pds) return "";
    for (const r of line(pds).Representations || []) {
      const l = layerOfRep.get(val(r));
      if (l) return l;
    }
    return "";
  };

  // Design variant (Archicad property "Varianten-Status") – Archicad only, otherwise empty
  const variantProps = new Map();
  for (const id of ids(W.IFCPROPERTYSINGLEVALUE)) {
    const p = line(id);
    if (decodeIfcText(p.Name) === "Varianten-Status") variantProps.set(id, decodeIfcText(val(p.NominalValue)));
  }
  const variant = new Map();
  if (variantProps.size) {
    const variantOfPset = new Map();
    for (const id of ids(W.IFCPROPERTYSET)) {
      const ps = line(id);
      for (const h of ps.HasProperties || []) if (variantProps.has(val(h))) variantOfPset.set(id, variantProps.get(val(h)));
    }
    for (const id of ids(W.IFCRELDEFINESBYPROPERTIES)) {
      const r = line(id);
      const v = variantOfPset.get(val(r.RelatingPropertyDefinition));
      if (v) for (const o of r.RelatedObjects || []) variant.set(val(o), v);
    }
  }

  // Placement -> 4x4 matrix (row-major, file units), for storey elevations
  const placementCache = new Map();
  const vec = (id, fallback) => (id ? line(id).DirectionRatios.map(val) : fallback);
  function placement(id) {
    if (!id) return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    if (placementCache.has(id)) return placementCache.get(id);
    const lp = line(id);
    let L = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    if (lp.RelativePlacement) {
      const ap = line(val(lp.RelativePlacement));
      const o = line(val(ap.Location)).Coordinates.map(val);
      const z = norm(vec(val(ap.Axis), [0, 0, 1]));
      let x = norm(vec(val(ap.RefDirection), [1, 0, 0]));
      x = norm(sub(x, mul(z, dot(x, z))));
      const y = cross(z, x);
      L = [x[0], y[0], z[0], o[0], x[1], y[1], z[1], o[1], x[2], y[2], z[2], o[2] ?? 0, 0, 0, 0, 1];
    }
    const M = matmul(placement(val(lp.PlacementRelTo)), L);
    placementCache.set(id, M);
    return M;
  }

  // Aggregating elements (parts/layers -> wall, curtain wall, stair)
  const parent = new Map();
  for (const id of ids(W.IFCRELAGGREGATES)) {
    const r = line(id);
    const p = val(r.RelatingObject);
    for (const o of r.RelatedObjects || []) parent.set(val(o), p);
  }

  // Storeys, spaces and storey assignment of all elements
  const storeys = ids(W.IFCBUILDINGSTOREY).map((id) => {
    const s = line(id);
    let z = 0;
    try { z = placement(val(s.ObjectPlacement))[11] * unit; } catch (e) { /* no placement */ }
    return { id, name: decodeIfcText(s.Name) || decodeIfcText(s.LongName) || `Storey ${id}`, elevation: (Number(val(s.Elevation)) || 0) * unit, z, spaces: [] };
  }).sort((a, b) => a.z - b.z || a.elevation - b.elevation);
  const storeyById = new Map(storeys.map((g) => [g.id, g]));
  const storeyOf = new Map();
  for (const type of [W.IFCRELCONTAINEDINSPATIALSTRUCTURE, W.IFCRELAGGREGATES]) {
    for (const id of ids(type)) {
      const r = line(id);
      const g = storeyById.get(val(r.RelatingObject ?? r.RelatingStructure));
      if (!g) continue;
      for (const o of r.RelatedObjects ?? r.RelatedElements ?? []) {
        const oid = val(o);
        if (storeyOf.has(oid)) continue;
        storeyOf.set(oid, g.id);
        if (typeName(oid) === "IFCSPACE") g.spaces.push(oid);
      }
    }
  }
  // elements contained in spaces (Archicad "space containment") belong to the space's storey
  const storeyOfElement = (id) => {
    let x = id;
    for (let i = 0; i < 6 && x != null; i++) {
      if (storeyOf.has(x)) return storeyOf.get(x);
      x = parent.get(x);
    }
    return null;
  };
  for (const id of ids(W.IFCRELCONTAINEDINSPATIALSTRUCTURE)) {
    const r = line(id);
    const space = val(r.RelatingStructure);
    if (typeName(space) !== "IFCSPACE") continue;
    const g = storeyOfElement(space);
    if (g != null) for (const o of r.RelatedElements || []) if (!storeyOf.has(val(o))) storeyOf.set(val(o), g);
  }

  // window -> opening it fills
  const openingOf = new Map();
  for (const id of ids(W.IFCRELFILLSELEMENT)) {
    const r = line(id);
    const el = val(r.RelatedBuildingElement);
    if (WINDOW.includes(typeName(el))) openingOf.set(el, val(r.RelatingOpeningElement));
  }

  // category with inheritance from the aggregating element
  const categoryCache = new Map();
  function category(id) {
    if (categoryCache.has(id)) return categoryCache.get(id);
    categoryCache.set(id, null); // guard against cycles
    const el = line(id);
    const p = parent.get(id);
    const parentCategory = p != null && !storeyById.has(p) && typeName(p) !== "IFCSPACE" && typeName(p) !== "IFCBUILDING" ? category(p) : null;
    const k = classifyElement(typeName(id), layerOf(el), parentCategory === "other" ? null : parentCategory);
    categoryCache.set(id, k);
    return k;
  }

  // meshes
  const elements = new Map();
  function take(fm) {
    const id = fm.expressID;
    const vs = [], fs = [];
    let n = 0;
    for (let i = 0; i < fm.geometries.size(); i++) {
      const pg = fm.geometries.get(i);
      const g = api.GetGeometry(m, pg.geometryExpressID);
      const v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize());
      const ix = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
      const T = pg.flatTransformation;
      for (let k = 0; k < v.length; k += 6) {
        const x = v[k], y = v[k + 1], z = v[k + 2];
        const wx = T[0] * x + T[4] * y + T[8] * z + T[12];
        const wy = T[1] * x + T[5] * y + T[9] * z + T[13];
        const wz = T[2] * x + T[6] * y + T[10] * z + T[14];
        vs.push(wx, -wz, wy); // -> IFC: X, Y, Z
      }
      for (let k = 0; k < ix.length; k++) fs.push(ix[k] + n);
      n += v.length / 6;
      if (g.delete) g.delete();
    }
    if (!fs.length) return;
    const el = line(id);
    const type = typeName(id);
    const verts = Float64Array.from(vs);
    let zmin = Infinity, zmax = -Infinity;
    for (let k = 2; k < verts.length; k += 3) { if (verts[k] < zmin) zmin = verts[k]; if (verts[k] > zmax) zmax = verts[k]; }
    elements.set(id, {
      id, type, layer: layerOf(el), category: category(id), variant: variant.get(id) ?? variant.get(parent.get(id)) ?? "",
      name: decodeIfcText(el.Name), longName: decodeIfcText(el.LongName), storey: storeyOfElement(id),
      verts, faces: Uint32Array.from(fs), zmin, zmax,
    });
  }
  progress("progress.ifc.geometry", 0.2);
  let counter = 0;
  api.StreamAllMeshes(m, (fm) => {
    take(fm);
    if (++counter % 200 === 0) progress("progress.ifc.geometryCount", 0.2 + 0.6 * Math.min(1, counter / 4000), { count: counter });
  });
  // spaces without storey (e.g. attached to the building directly); assigned by height later
  const withoutStorey = ids(W.IFCSPACE).filter((id) => storeyOfElement(id) == null);
  // spaces and window openings are not streamed
  const allSpaces = [...storeys.flatMap((g) => g.spaces), ...withoutStorey];
  for (const id of [...allSpaces, ...openingOf.values()]) {
    if (elements.has(id)) continue;
    try {
      take(api.GetFlatMesh(m, id));
    } catch (e) {
      /* no geometry */
    }
  }
  const spacesWithoutGeometry = allSpaces.filter((id) => !elements.has(id)).length;
  if (spacesWithoutGeometry) warnings.push(warning("model.spaces_without_geometry", { count: spacesWithoutGeometry }, { step: 1 }));
  api.CloseModel(m);

  // move the origin to the model centre (Archicad exports with survey point, ±150 m):
  // small coordinates make polygon operations more robust
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of elements.values()) for (let i = 0; i < e.verts.length; i += 3) {
    const x = e.verts[i], y = e.verts[i + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const origin = [Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2)];
  for (const e of elements.values()) for (let i = 0; i < e.verts.length; i += 3) {
    e.verts[i] -= origin[0];
    e.verts[i + 1] -= origin[1];
  }

  // Check storey elevations: if the placement is far from the bottom edges of the storey's own
  // walls (some tools place all storeys at 0 and only use "Elevation"), the most frequent wall
  // bottom edge (median) is used.
  for (const g of storeys) {
    const bottoms = [...elements.values()].filter((e) => e.storey === g.id && e.category === "wall").map((e) => e.zmin).sort((a, b) => a - b);
    g.walls = bottoms.length;
    if (bottoms.length >= 3) {
      const med = bottoms[Math.floor(bottoms.length / 2)];
      if (Math.abs(med - g.z) > 1.0) {
        warnings.push(warning("storey.elevation_from_walls", { storey: g.name, walls_m: +med.toFixed(2), placement_m: +g.z.toFixed(2) }, { step: 1 }));
        g.z = med;
      }
    }
  }
  storeys.sort((a, b) => a.z - b.z);
  // spaces without storey: assign to the highest storey at most 0.5 m above the space's floor
  let assigned = 0;
  for (const id of withoutStorey) {
    const e = elements.get(id);
    if (!e) continue;
    const g = [...storeys].reverse().find((s) => s.z <= e.zmin + 0.5) || storeys[0];
    if (g) { g.spaces.push(id); e.storey = g.id; assigned++; }
  }
  if (assigned) warnings.push(warning("model.spaces_assigned_by_height", { count: assigned }, { step: 1 }));

  progress("progress.done", 1);
  return { storeys, elements, openingOf, origin, schema, unit, warnings };
}

// small vector/matrix helpers (4x4 row-major)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a) => mul(a, 1 / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function matmul(A, B) {
  const C = new Array(16).fill(0);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) C[i * 4 + j] += A[i * 4 + k] * B[k * 4 + j];
  return C;
}
