// Export for CAD/BIM tools (Archicad, Revit, BlenderBIM/Bonsai, …):
//  - IFC4: every part as IfcBuildingElementProxy with triangle mesh (IfcTriangulatedFaceSet), colour,
//    presentation layer and properties (property set "TFP_TactileModel"). Either at model size (mm)
//    or in the original position (scaled back to building size, overlaying the source model).
//  - DXF (R12, ASCII): top view of the tactile model with layers, for 2D work and drawings.
// Technical identifiers (layers, property names) are English and independent of the UI language.
import * as G from "./geometry.js";
import { APP_NAME } from "./export-print.js";

// ---------------------------------------------------------------- IFC4
const IFC64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
/** IFC GlobalId: 128 random bits, 22 characters in IFC base64. */
export function globalId() {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let n = 0n;
  for (const x of b) n = (n << 8n) | BigInt(x);
  let s = "";
  for (let i = 0; i < 22; i++) { s = IFC64[Number(n & 63n)] + s; n >>= 6n; }
  return s;
}
/** STEP string: double apostrophes and backslashes, non-ASCII as \X2\…\X0\. */
const str = (s) => "'" + String(s ?? "").replace(/'/g, "''").replace(/\\/g, "\\\\").replace(/[^\x20-\x7e]+/g, (t) =>
  "\\X2\\" + [...t].map((c) => c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")).join("") + "\\X0\\") + "'";
const num = (v) => {
  const s = (Math.round(v * 1e4) / 1e4).toString();
  return s.includes(".") || s.includes("e") ? s : s + ".";
};

export const IFC_PSET = "TFP_TactileModel";
export const IFC_LAYER_BASE = "TFP Plate and walls";
export const ifcTileLayer = (type) => `TFP Tiles ${type}`;

/**
 * @param meshes  [Mesh] from mesh.js
 * @param info    {name, description, version, transform?: (x, y, z) => [X, Y, Z] in mm,
 *                 props: Map(meshIndex -> {Room, Braille, Texture, Area_m2})}
 * @returns Uint8Array (IFC STEP text)
 */
export function buildIfc4(meshes, info = {}) {
  const T = info.transform || ((x, y, z) => [x, y, z]);
  const lines = [];
  let id = 0;
  const add = (content) => { lines.push(`#${++id}=${content};`); return `#${id}`; };
  const now = Math.floor(Date.now() / 1000);
  const title = info.name || "Tactile model";

  const person = add(`IFCPERSON($,$,${str(APP_NAME)},$,$,$,$,$)`);
  const org = add(`IFCORGANIZATION($,${str(APP_NAME)},$,$,$)`);
  const po = add(`IFCPERSONANDORGANIZATION(${person},${org},$)`);
  const app = add(`IFCAPPLICATION(${org},${str(info.version || "0")},${str(APP_NAME)},'TactileFloorPlan')`);
  const oh = add(`IFCOWNERHISTORY(${po},${app},$,.ADDED.,${now},$,$,${now})`);
  const mm = add("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)");
  const m2 = add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)");
  const rad = add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)");
  const units = add(`IFCUNITASSIGNMENT((${mm},${m2},${rad}))`);
  const origin = add("IFCCARTESIANPOINT((0.,0.,0.))");
  const axis = add(`IFCAXIS2PLACEMENT3D(${origin},$,$)`);
  const context = add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${axis},$)`);
  const body = add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${context},$,.MODEL_VIEW.,$)`);
  const project = add(`IFCPROJECT('${globalId()}',${oh},${str(title)},${str("Tactile floor plan model")},$,$,$,(${context}),${units})`);
  const placement = (rel) => add(`IFCLOCALPLACEMENT(${rel || "$"},${add(`IFCAXIS2PLACEMENT3D(${origin},$,$)`)})`);
  const pSite = placement(), pBuilding = placement(pSite), pStorey = placement(pBuilding);
  const site = add(`IFCSITE('${globalId()}',${oh},'Site',$,$,${pSite},$,$,.ELEMENT.,$,$,$,$,$)`);
  const building = add(`IFCBUILDING('${globalId()}',${oh},'Tactile model',$,$,${pBuilding},$,$,.ELEMENT.,$,$,$)`);
  const storey = add(`IFCBUILDINGSTOREY('${globalId()}',${oh},${str(title)},$,$,${pStorey},$,$,.ELEMENT.,0.)`);
  add(`IFCRELAGGREGATES('${globalId()}',${oh},$,$,${project},(${site}))`);
  add(`IFCRELAGGREGATES('${globalId()}',${oh},$,$,${site},(${building}))`);
  add(`IFCRELAGGREGATES('${globalId()}',${oh},$,$,${building},(${storey}))`);

  const styles = new Map();
  const style = (colour) => {
    if (styles.has(colour)) return styles.get(colour);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255);
    const s = add(`IFCSURFACESTYLE(${str(colour)},.BOTH.,(${add(`IFCSURFACESTYLESHADING(${add(`IFCCOLOURRGB($,${num(r)},${num(g)},${num(b)})`)},0.)`)}))`);
    styles.set(colour, s);
    return s;
  };
  const layers = new Map();
  const elements = [];
  meshes.forEach((n, i) => {
    if (!n.idx.length) return;
    const pts = [];
    for (let k = 0; k < n.pos.length; k += 3) pts.push(T(n.pos[k], n.pos[k + 1], n.pos[k + 2]));
    const coords = add(`IFCCARTESIANPOINTLIST3D((${pts.map((p) => `(${p.map(num).join(",")})`).join(",")}),$)`);
    const triangles = [];
    for (let k = 0; k < n.idx.length; k += 3) triangles.push(`(${n.idx[k] + 1},${n.idx[k + 1] + 1},${n.idx[k + 2] + 1})`);
    const fs = add(`IFCTRIANGULATEDFACESET(${coords},$,$,(${triangles.join(",")}),$)`);
    add(`IFCSTYLEDITEM(${fs},(${style(n.colour)}),$)`);
    const rep = add(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',(${fs}))`);
    const shape = add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const objectType = n.type ? `Tile ${n.type}` : "Plate and walls";
    const el = add(`IFCBUILDINGELEMENTPROXY('${globalId()}',${oh},${str(n.name)},${str(info.description || "Tactile model")},${str(objectType)},${placement(pStorey)},${shape},$,.ELEMENT.)`);
    elements.push(el);
    const layerName = n.type ? ifcTileLayer(n.type) : IFC_LAYER_BASE;
    if (!layers.has(layerName)) layers.set(layerName, []);
    layers.get(layerName).push(rep);
    // properties
    const p = (info.props && info.props.get(i)) || {};
    const values = Object.entries({ Part: n.name, RoomType: n.type || "", ...p }).filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => add(`IFCPROPERTYSINGLEVALUE(${str(k)},$,${typeof v === "number" ? `IFCREAL(${num(v)})` : `IFCLABEL(${str(v)})`},$)`));
    const pset = add(`IFCPROPERTYSET('${globalId()}',${oh},${str(IFC_PSET)},$,(${values.join(",")}))`);
    add(`IFCRELDEFINESBYPROPERTIES('${globalId()}',${oh},$,$,(${el}),${pset})`);
  });
  if (elements.length) add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${globalId()}',${oh},$,$,(${elements.join(",")}),${storey})`);
  for (const [name, reps] of layers) add(`IFCPRESENTATIONLAYERASSIGNMENT(${str(name)},$,(${reps.join(",")}),$)`);

  const date = new Date().toISOString().slice(0, 19);
  const header = [
    "ISO-10303-21;", "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');",
    `FILE_NAME(${str(title + ".ifc")},'${date}',(''),(''),${str(APP_NAME)},${str(`${APP_NAME} ${info.version || ""}`.trim())},'');`,
    "FILE_SCHEMA(('IFC4'));", "ENDSEC;", "DATA;",
  ];
  return new TextEncoder().encode([...header, ...lines, "ENDSEC;", "END-ISO-10303-21;", ""].join("\n"));
}

// ---------------------------------------------------------------- DXF (R12)
export const DXF_LAYERS = {
  PLATE: 8, WALLS: 7, WINDOWS: 5, STAIRS: 30, TEXTURE: 9, BRAILLE: 1, ROOM_NAMES: 7, PLATES: 3,
  TILES_WET: 5, TILES_KITCHEN: 2, TILES_CIRCULATION: 1, TILES_LIVING: 3, TILES_SERVICE: 8,
};

/** ASCII transliteration for DXF R12 texts (ä -> ae, é -> e, ß -> ss, other characters -> _). */ // lang-ok: language data
export function toAscii(s) {
  return String(s)
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue").replace(/ß/g, "ss") // lang-ok: language data
    .normalize("NFKD").replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7e]/g, "_");
}

/**
 * Top view of the tactile model as DXF (model mm). Layers: see DXF_LAYERS.
 * @param m       buildTactileModel()
 * @param plates  tiling plates (optional)
 * @param labels  {plate: (nr) => string}
 */
export function buildDxf(m, S, plates = [], labels = { plate: (nr) => `Plate ${nr}` }) {
  const z = [];
  const g = (code, value) => z.push(String(code), String(value));
  // header and layer table
  g(0, "SECTION"); g(2, "HEADER"); g(9, "$ACADVER"); g(1, "AC1009"); g(9, "$INSUNITS"); g(70, 4); g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "TABLES"); g(0, "TABLE"); g(2, "LAYER"); g(70, Object.keys(DXF_LAYERS).length);
  for (const [n, c] of Object.entries(DXF_LAYERS)) { g(0, "LAYER"); g(2, n); g(70, 0); g(62, c); g(6, "CONTINUOUS"); }
  g(0, "ENDTAB"); g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "ENTITIES");
  const poly = (geom, layer) => {
    for (const p of G.parts(geom)) {
      const rings = [p.getExteriorRing()];
      for (let i = 0; i < p.getNumInteriorRing(); i++) rings.push(p.getInteriorRingN(i));
      for (const r of rings) {
        g(0, "POLYLINE"); g(8, layer); g(66, 1); g(70, 1); g(10, 0); g(20, 0); g(30, 0);
        for (const c of r.getCoordinates().slice(0, -1)) { g(0, "VERTEX"); g(8, layer); g(10, c.x.toFixed(3)); g(20, c.y.toFixed(3)); g(30, 0); }
        g(0, "SEQEND"); g(8, layer);
      }
    }
  };
  const circle = (x, y, r, layer) => { g(0, "CIRCLE"); g(8, layer); g(10, x.toFixed(3)); g(20, y.toFixed(3)); g(30, 0); g(40, r); };
  const text = (x, y, h, s, layer) => { g(0, "TEXT"); g(8, layer); g(10, x.toFixed(3)); g(20, y.toFixed(3)); g(30, 0); g(40, h); g(1, toAscii(s)); g(72, 1); g(11, x.toFixed(3)); g(21, y.toFixed(3)); g(31, 0); };
  poly(G.difference(G.rect(0, 0, ...m.plate), m.chamfer), "PLATE");
  for (const w of m.walls) poly(w, "WALLS");
  for (const f of m.windows) poly(f, "WINDOWS");
  for (const t of m.stairs) poly(t, "STAIRS");
  for (const f of m.tiles) {
    const layer = `TILES_${(f.type || "living").toUpperCase()}`;
    poly(f.geom, layer in DXF_LAYERS ? layer : "TILES_LIVING");
    for (const r of f.grooves) poly(r, "TEXTURE");
    for (const [x, y] of f.dots) circle(x, y, S.dot_diameter_mm / 2, "TEXTURE");
    for (const [x, y] of f.braille) circle(x, y, S.braille.dot_diameter_mm / 2, "BRAILLE");
    const [x, y] = G.interiorPoint(f.geom);
    text(x, y - 4, 2.5, `${f.name}${f.braille_text ? ` (${f.braille_text})` : ""}`, "ROOM_NAMES");
  }
  for (const [x, y] of m.title) circle(x, y, S.braille.dot_diameter_mm / 2, "BRAILLE");
  plates.forEach((t, i) => {
    poly(t.area, "PLATES");
    const [x, y] = G.interiorPoint(G.intersection(t.area, G.rect(0, 0, ...m.plate)));
    text(x, y, 6, labels.plate(i + 1), "PLATES");
  });
  g(0, "ENDSEC"); g(0, "EOF");
  return new TextEncoder().encode(z.join("\r\n") + "\r\n");
}
