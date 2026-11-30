#!/usr/bin/env node
// Writes small, deterministic IFC test models into fixtures/synthetic/. They are generated from
// code (no third-party content) and cover the cases of the specifications:
//
//   apartment.ifc             IFC4, metres: 3 rooms, doors, window, straight stair, 2 storeys
//   apartment-ifc2x3.ifc      the same in IFC2X3
//   apartment-mm.ifc          the same with millimetre units
//   apartment-rotated.ifc     the same rotated by 30° with a survey-point offset
//   no-spaces.ifc             walls, doors and windows but no IfcSpace
//   din276-parts.ifc          walls as proxies on DIN 276 layers and as aggregated parts, an ignored beam
//   curtain-wall.ifc          curtain wall made of IfcMember and IfcPlate parts
//   elevation-from-walls.ifc  both storeys placed at z = 0, upper walls at 3 m
//   uniclass-proxies.ifc      exterior walls as proxies with a classification reference (system
//                             "Uniclass 2015", code EF_25_10), on a layer without any keyword
//   unknown-layers.ifc        exterior walls as proxies on office layers that no rule set knows
//   apartment-guide-paths.pdf vector PDF of the apartment with a wall layer and a guide-path layer
//
//   node tools/make-fixtures.mjs

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "fixtures", "synthetic");

const IFC64 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";

class Step {
  constructor(schema, unitScale) {
    this.schema = schema; // "IFC4" | "IFC2X3"
    this.k = unitScale;   // file units per metre (1 or 1000)
    this.lines = [];
    this.n = 0;
    this.guid = 0;
  }
  add(s) { this.lines.push(`#${++this.n}=${s};`); return `#${this.n}`; }
  gid() {
    let v = ++this.guid, s = "";
    for (let i = 0; i < 22; i++) { s = IFC64[v & 63] + s; v = Math.floor(v / 64); }
    return `'${s}'`;
  }
  num(v) { const s = String(Math.round(v * 1e6) / 1e6); return s.includes(".") || s.includes("e") ? s : s + "."; }
  len(v) { return this.num(v * this.k); }
  pt3(x, y, z) { return this.add(`IFCCARTESIANPOINT((${this.len(x)},${this.len(y)},${this.len(z)}))`); }
  pt2(x, y) { return this.add(`IFCCARTESIANPOINT((${this.len(x)},${this.len(y)}))`); }
  dir(x, y, z) { return this.add(`IFCDIRECTION((${this.num(x)},${this.num(y)},${this.num(z)}))`); }
  placement(rel, [x, y, z] = [0, 0, 0], angleDeg = 0) {
    const ref = angleDeg ? this.dir(Math.cos(angleDeg * Math.PI / 180), Math.sin(angleDeg * Math.PI / 180), 0) : "$";
    const axis = angleDeg ? this.dir(0, 0, 1) : "$";
    return this.add(`IFCLOCALPLACEMENT(${rel || "$"},${this.add(`IFCAXIS2PLACEMENT3D(${this.pt3(x, y, z)},${axis},${ref})`)})`);
  }
  str(s) { return `'${String(s).replace(/'/g, "''")}'`; }
}

/** Builds one model. `build(ctx)` adds the elements. */
function model(schema, unitScale, build, { siteOffset = [0, 0, 0], siteAngle = 0 } = {}) {
  const S = new Step(schema, unitScale);
  const ifc4 = schema === "IFC4";
  const person = S.add("IFCPERSON($,$,'Fixture',$,$,$,$,$)");
  const org = S.add("IFCORGANIZATION($,'Tactile Floor Plan test fixtures',$,$,$)");
  const po = S.add(`IFCPERSONANDORGANIZATION(${person},${org},$)`);
  const app = S.add(`IFCAPPLICATION(${org},'1','make-fixtures','make-fixtures')`);
  const oh = S.add(`IFCOWNERHISTORY(${po},${app},$,.ADDED.,0,$,$,0)`);
  const lengthUnit = unitScale === 1000 ? S.add("IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.)") : S.add("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)");
  const area = S.add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)");
  const angle = S.add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)");
  const units = S.add(`IFCUNITASSIGNMENT((${lengthUnit},${area},${angle}))`);
  const wcs = S.add(`IFCAXIS2PLACEMENT3D(${S.pt3(0, 0, 0)},$,$)`);
  const ctx = S.add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${wcs},$)`);
  const body = S.add(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
  const project = S.add(`IFCPROJECT(${S.gid()},${oh},'Fixture project',$,$,$,$,(${ctx}),${units})`);
  const pSite = S.placement(null, siteOffset, siteAngle);
  const site = S.add(`IFCSITE(${S.gid()},${oh},'Site',$,$,${pSite},$,$,.ELEMENT.,$,$,$,$,$)`);
  const pBuilding = S.placement(pSite);
  const building = S.add(`IFCBUILDING(${S.gid()},${oh},'Building',$,$,${pBuilding},$,$,.ELEMENT.,$,$,$)`);
  S.add(`IFCRELAGGREGATES(${S.gid()},${oh},$,$,${project},(${site}))`);
  S.add(`IFCRELAGGREGATES(${S.gid()},${oh},$,$,${site},(${building}))`);
  const storeys = [];
  const layers = new Map();

  const ctxObj = {
    S, ifc4,
    storey(name, z, placementZ = z) {
      const pl = S.placement(pBuilding, [0, 0, placementZ]);
      const id = S.add(`IFCBUILDINGSTOREY(${S.gid()},${oh},${S.str(name)},$,$,${pl},$,$,.ELEMENT.,${S.len(z)})`);
      const st = { id, pl, z: placementZ, contained: [], spaces: [] };
      storeys.push(st);
      return st;
    },
    /** Box from (x0, y0, z0) with size (dx, dy, dz), relative to the storey placement. */
    shape(boxes) {
      const solids = boxes.map(([x0, y0, z0, dx, dy, dz]) => {
        const prof = S.add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${S.add(`IFCAXIS2PLACEMENT2D(${S.pt2(x0 + dx / 2, y0 + dy / 2)},$)`)},${S.len(dx)},${S.len(dy)})`);
        return S.add(`IFCEXTRUDEDAREASOLID(${prof},${S.add(`IFCAXIS2PLACEMENT3D(${S.pt3(0, 0, z0)},$,$)`)},${S.dir(0, 0, 1)},${S.len(dz)})`);
      });
      const rep = S.add(`IFCSHAPEREPRESENTATION(${body},'Body','SweptSolid',(${solids.join(",")}))`);
      return { rep, shape: S.add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`) };
    },
    element(st, cls, name, boxes, { layer = null, contain = true, attrs = null } = {}) {
      const pl = S.placement(st.pl);
      const { rep, shape } = boxes ? ctxObj.shape(boxes) : { rep: null, shape: "$" };
      const tail = attrs ?? (ifc4 ? ",$" : "");
      const id = S.add(`${cls}(${S.gid()},${oh},${S.str(name)},$,$,${pl},${shape},$${tail})`);
      if (layer && rep) { if (!layers.has(layer)) layers.set(layer, []); layers.get(layer).push(rep); }
      if (contain) st.contained.push(id);
      return id;
    },
    wall(st, name, box, opts = {}) {
      return ctxObj.element(st, ifc4 ? "IFCWALL" : "IFCWALLSTANDARDCASE", name, [box], { ...opts, attrs: ifc4 ? ",.STANDARD." : "" });
    },
    opening(st, host, box) {
      const op = ctxObj.element(st, "IFCOPENINGELEMENT", "Opening", [box], { contain: false, attrs: ifc4 ? ",.OPENING." : "" });
      S.add(`IFCRELVOIDSELEMENT(${S.gid()},${oh},$,$,${host},${op})`);
      return op;
    },
    door(st, host, box, height = 2.1, width = 0.9) {
      const op = ctxObj.opening(st, host, box);
      // door leaf: same footprint as the opening, door height
      const d = ctxObj.element(st, "IFCDOOR", "Door", [[box[0], box[1], box[2], box[3], box[4], height]],
        { attrs: ifc4 ? `,${S.len(height)},${S.len(width)},.DOOR.,.SINGLE_SWING_LEFT.,$` : `,${S.len(height)},${S.len(width)}` });
      S.add(`IFCRELFILLSELEMENT(${S.gid()},${oh},$,$,${op},${d})`);
      return d;
    },
    window(st, host, box, frame) {
      const op = ctxObj.opening(st, host, box);
      const w = ctxObj.element(st, "IFCWINDOW", "Window", [frame],
        { attrs: ifc4 ? `,${S.len(frame[5])},${S.len(Math.max(frame[3], frame[4]))},.WINDOW.,.SINGLE_PANEL.,$` : `,${S.len(frame[5])},${S.len(Math.max(frame[3], frame[4]))}` });
      S.add(`IFCRELFILLSELEMENT(${S.gid()},${oh},$,$,${op},${w})`);
      return w;
    },
    space(st, name, longName, box) {
      const pl = S.placement(st.pl);
      const { shape } = ctxObj.shape([box]);
      const tail = ifc4 ? ",.ELEMENT.,.SPACE.,$" : ",.ELEMENT.,.INTERNAL.,$";
      const id = S.add(`IFCSPACE(${S.gid()},${oh},${S.str(name)},$,$,${pl},${shape},${S.str(longName)}${tail})`);
      st.spaces.push(id);
      return id;
    },
    aggregate(parent, children) {
      S.add(`IFCRELAGGREGATES(${S.gid()},${oh},$,$,${parent},(${children.join(",")}))`);
    },
    /** Classification reference (system name, code) attached to elements (IFC4). */
    classify(elements, system, code, name) {
      const sys = S.add(`IFCCLASSIFICATION($,$,$,${S.str(system)},$,$,$)`);
      const ref = S.add(`IFCCLASSIFICATIONREFERENCE($,${S.str(code)},${S.str(name)},${sys},$,$)`);
      S.add(`IFCRELASSOCIATESCLASSIFICATION(${S.gid()},${oh},$,$,(${elements.join(",")}),${ref})`);
    },
  };
  build(ctxObj);

  S.add(`IFCRELAGGREGATES(${S.gid()},${oh},$,$,${building},(${storeys.map((s) => s.id).join(",")}))`);
  for (const st of storeys) {
    if (st.spaces.length) S.add(`IFCRELAGGREGATES(${S.gid()},${oh},$,$,${st.id},(${st.spaces.join(",")}))`);
    if (st.contained.length) S.add(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${S.gid()},${oh},$,$,(${st.contained.join(",")}),${st.id})`);
  }
  for (const [name, reps] of layers) S.add(`IFCPRESENTATIONLAYERASSIGNMENT(${S.str(name)},$,(${reps.join(",")}),$)`);

  return [
    "ISO-10303-21;", "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [DesignTransferView]'),'2;1');",
    `FILE_NAME('fixture.ifc','2026-01-01T00:00:00',('schmidtlab'),('Tactile Floor Plan'),'tools/make-fixtures.mjs','tools/make-fixtures.mjs','');`,
    `FILE_SCHEMA(('${schema}'));`, "ENDSEC;", "DATA;",
    ...S.lines, "ENDSEC;", "END-ISO-10303-21;", "",
  ].join("\n");
}

// ------------------------------------------------------------------------------------ layouts

const T_EXT = 0.24, T_INT = 0.12, H_WALL = 2.6;

/**
 * Apartment 8 m × 6 m: living room (west, 5 × 6 m) with a straight stair, kitchen (north-east),
 * bathroom (south-east); doors from the living room to kitchen and bathroom; window in the south wall.
 */
function apartment(c, st, { spaces = true, wallLayer = null } = {}) {
  const L = wallLayer ? { layer: wallLayer } : {};
  const south = c.wall(st, "Wall south", [0, 0, 0, 8, T_EXT, H_WALL], L);
  c.wall(st, "Wall north", [0, 6 - T_EXT, 0, 8, T_EXT, H_WALL], L);
  c.wall(st, "Wall west", [0, T_EXT, 0, T_EXT, 6 - 2 * T_EXT, H_WALL], L);
  c.wall(st, "Wall east", [8 - T_EXT, T_EXT, 0, T_EXT, 6 - 2 * T_EXT, H_WALL], L);
  const inner = c.wall(st, "Wall living", [5 - T_INT / 2, T_EXT, 0, T_INT, 6 - 2 * T_EXT, H_WALL], L);
  c.wall(st, "Wall kitchen bath", [5 + T_INT / 2, 3 - T_INT / 2, 0, 3 - T_INT / 2 - T_EXT, T_INT, H_WALL], L);
  c.door(st, inner, [5 - T_INT / 2 - 0.01, 4.0, 0, T_INT + 0.02, 0.9, 2.1]);
  c.door(st, inner, [5 - T_INT / 2 - 0.01, 1.0, 0, T_INT + 0.02, 0.9, 2.1]);
  c.window(st, south, [1.5, -0.01, 0.9, 1.5, T_EXT + 0.02, 1.4], [1.5, 0.08, 0.9, 1.5, 0.08, 1.4]);
  // straight stair: 8 steps of 0.25 m, riser 0.18 m
  const steps = [];
  for (let i = 0; i < 8; i++) steps.push([0.6 + i * 0.25, 4.6, 0, 0.25, 1.0, 0.18 * (i + 1)]);
  c.element(st, "IFCSTAIR", "Stair", steps, { attrs: ",.STRAIGHT_RUN_STAIR." });
  if (spaces) {
    c.space(st, "1", "Living room", [T_EXT, T_EXT, 0, 5 - T_INT / 2 - T_EXT, 6 - 2 * T_EXT, 2.5]);
    c.space(st, "2", "Kitchen", [5 + T_INT / 2, 3 + T_INT / 2, 0, 3 - T_INT / 2 - T_EXT, 3 - T_INT / 2 - T_EXT, 2.5]);
    c.space(st, "3", "Bathroom", [5 + T_INT / 2, T_EXT, 0, 3 - T_INT / 2 - T_EXT, 3 - T_INT / 2 - T_EXT, 2.5]);
  }
}

const twoStoreys = (opts = {}) => (c) => {
  apartment(c, c.storey("Ground floor", 0), opts);
  apartment(c, c.storey("Upper floor", 3.0), opts);
};

/** One room 8 m × 6 m whose four walls are IfcBuildingElementProxy on the given layer. */
function proxyWalls(c, layer, after = () => {}) {
  const st = c.storey("Ground floor", 0);
  const ids = [];
  for (const [name, box] of [["South", [0, 0, 0, 8, T_EXT, H_WALL]], ["North", [0, 6 - T_EXT, 0, 8, T_EXT, H_WALL]],
    ["West", [0, T_EXT, 0, T_EXT, 6 - 2 * T_EXT, H_WALL]], ["East", [8 - T_EXT, T_EXT, 0, T_EXT, 6 - 2 * T_EXT, H_WALL]]]) {
    ids.push(c.element(st, "IFCBUILDINGELEMENTPROXY", `Exterior ${name}`, [box], { layer, attrs: ",.ELEMENT." }));
  }
  after(ids);
  c.space(st, "1", "Lobby", [T_EXT, T_EXT, 0, 8 - 2 * T_EXT, 6 - 2 * T_EXT, 2.5]);
}

const FIXTURES = {
  "apartment.ifc": () => model("IFC4", 1, twoStoreys()),
  "apartment-ifc2x3.ifc": () => model("IFC2X3", 1, twoStoreys()),
  "apartment-mm.ifc": () => model("IFC4", 1000, twoStoreys()),
  "apartment-rotated.ifc": () => model("IFC4", 1, twoStoreys(), { siteOffset: [1234.5, -567.8, 0], siteAngle: 30 }),
  "no-spaces.ifc": () => model("IFC4", 1, (c) => apartment(c, c.storey("Ground floor", 0), { spaces: false })),
  "din276-parts.ifc": () => model("IFC4", 1, (c) => {
    const st = c.storey("Ground floor", 0);
    // exterior walls as proxies on DIN 276 layers (cost group 331 = load-bearing exterior walls)
    for (const [name, box] of [["South", [0, 0, 0, 8, T_EXT, H_WALL]], ["North", [0, 6 - T_EXT, 0, 8, T_EXT, H_WALL]],
      ["West", [0, T_EXT, 0, T_EXT, 6 - 2 * T_EXT, H_WALL]], ["East", [8 - T_EXT, T_EXT, 0, T_EXT, 6 - 2 * T_EXT, H_WALL]]]) {
      c.element(st, "IFCBUILDINGELEMENTPROXY", `Exterior ${name}`, [box], { layer: "2 | 331 | Exterior walls", attrs: ",.ELEMENT." });
    }
    // interior wall split into two layer parts, aggregated under an IfcWall without own geometry
    const parent = c.element(st, "IFCWALL", "Interior wall", null, { attrs: ",.STANDARD." });
    const p1 = c.element(st, "IFCBUILDINGELEMENTPART", "Interior wall layer 1", [[4 - 0.06, T_EXT, 0, 0.06, 6 - 2 * T_EXT, H_WALL]], { contain: false, layer: "Interior", attrs: ",$" });
    const p2 = c.element(st, "IFCBUILDINGELEMENTPART", "Interior wall layer 2", [[4, T_EXT, 0, 0.06, 6 - 2 * T_EXT, H_WALL]], { contain: false, layer: "Interior", attrs: ",$" });
    c.aggregate(parent, [p1, p2]);
    // downstand beam on an ignored cost group (351 = slab construction)
    c.element(st, "IFCBUILDINGELEMENTPROXY", "Beam", [[T_EXT, 3, 2.3, 8 - 2 * T_EXT, 0.2, 0.3]], { layer: "2 | 351 | Slabs", attrs: ",.ELEMENT." });
    c.space(st, "1", "Office", [T_EXT, T_EXT, 0, 4 - 0.06 - T_EXT, 6 - 2 * T_EXT, 2.5]);
    c.space(st, "2", "Storage", [4 + 0.06, T_EXT, 0, 4 - 0.06 - T_EXT, 6 - 2 * T_EXT, 2.5]);
  }),
  "uniclass-proxies.ifc": () => model("IFC4", 1, (c) => proxyWalls(c, "Elements", (ids) => c.classify(ids, "Uniclass 2015", "EF_25_10", "Walls"))),
  "unknown-layers.ifc": () => model("IFC4", 1, (c) => proxyWalls(c, "A-PARTN-EXT")),
  "curtain-wall.ifc": () => model("IFC4", 1, (c) => {
    const st = c.storey("Ground floor", 0);
    c.wall(st, "Wall north", [0, 6 - T_EXT, 0, 8, T_EXT, H_WALL]);
    c.wall(st, "Wall west", [0, 0, 0, T_EXT, 6 - T_EXT, H_WALL]);
    c.wall(st, "Wall east", [8 - T_EXT, 0, 0, T_EXT, 6 - T_EXT, H_WALL]);
    // south facade: curtain wall made of mullions (IfcMember) and glass panels (IfcPlate)
    const cw = c.element(st, "IFCCURTAINWALL", "Curtain wall", null, { attrs: ",$" });
    const parts = [];
    for (let i = 0; i <= 4; i++) parts.push(c.element(st, "IFCMEMBER", `Mullion ${i}`, [[T_EXT + i * ((8 - 2 * T_EXT - 0.1) / 4), 0, 0, 0.1, 0.15, H_WALL]], { contain: false, attrs: ",$" }));
    for (let i = 0; i < 4; i++) parts.push(c.element(st, "IFCPLATE", `Panel ${i}`, [[T_EXT + 0.1 + i * ((8 - 2 * T_EXT - 0.1) / 4), 0.05, 0, (8 - 2 * T_EXT - 0.1) / 4 - 0.1, 0.03, H_WALL]], { contain: false, attrs: ",$" }));
    c.aggregate(cw, parts);
    c.space(st, "1", "Lobby", [T_EXT, 0.15, 0, 8 - 2 * T_EXT, 6 - T_EXT - 0.15, 2.5]);
  }),
  "elevation-from-walls.ifc": () => model("IFC4", 1, (c) => {
    const g = c.storey("Ground floor", 0, 0);
    apartment(c, g, { spaces: false });
    // the upper storey is placed at 0 (only Elevation = 3 m); its walls sit at 3 m
    const u = c.storey("Upper floor", 3.0, 0);
    // same storey object, elements placed 3 m higher (upper.contained is u.contained)
    const upper = { ...u, pl: c.S.placement(u.pl, [0, 0, 3.0]) };
    apartment(c, upper, { spaces: false });
  }),
};

// ------------------------------------------------------------------------------------ PDF with layers

/**
 * Vector PDF of the apartment's ground floor at 1:100 with two layers (optional content groups):
 * "Walls" (black) and "Tactile guide paths" (a 1 m wide strip through the living room).
 * Used to test the PDF import of guide paths.
 */
function guidePathPdf() {
  const walls = [
    [0, 0, 8, T_EXT], [0, 6 - T_EXT, 8, T_EXT], [0, T_EXT, T_EXT, 6 - 2 * T_EXT], [8 - T_EXT, T_EXT, T_EXT, 6 - 2 * T_EXT],
    [5 - T_INT / 2, T_EXT, T_INT, 6 - 2 * T_EXT], [5 + T_INT / 2, 3 - T_INT / 2, 3 - T_INT / 2 - T_EXT, T_INT],
  ];
  const guide = [0.6, 2.0, 4.0, 1.0];
  const pt = 72 / 25.4 * 10; // 1 m at 1:100 = 10 mm on paper
  const margin = 20;
  const W = (8 * pt + 2 * margin).toFixed(2), H = (6 * pt + 2 * margin).toFixed(2);
  const rect = ([x, y, w, h]) => `${x} ${y} ${w} ${h} re f`;
  const content = [
    `q ${pt.toFixed(5)} 0 0 ${pt.toFixed(5)} ${margin} ${margin} cm`,
    "/OC /oc1 BDC 0 0 0 rg", ...walls.map(rect), "EMC",
    "/OC /oc2 BDC 0.9 0.45 0.35 rg", rect(guide), "EMC",
    "Q",
  ].join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [5 0 R 6 0 R] /D << /Order [5 0 R 6 0 R] /ON [5 0 R 6 0 R] >> >> >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Properties << /oc1 5 0 R /oc2 6 0 R >> >> >>`,
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    "<< /Type /OCG /Name (Walls) >>",
    "<< /Type /OCG /Name (Tactile guide paths) >>",
  ];
  let pdf = "%PDF-1.5\n";
  const offsets = [];
  objects.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}
FIXTURES["apartment-guide-paths.pdf"] = guidePathPdf;

mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries(FIXTURES)) {
  const text = make();
  writeFileSync(path.join(OUT, name), text);
  console.log(`${name.padEnd(28)} ${(text.length / 1024).toFixed(1)} kB`);
}
