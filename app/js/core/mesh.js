// Triangle meshes for 3D printing: areas (JSTS) -> closed prisms, points -> cylinders.
// A printable part consists of several closed shells (plate, walls, … or tile, grooves, braille);
// slicers merge them when slicing.
import earcut from "../../vendor/earcut.mjs";
import * as G from "./geometry.js";

export class Mesh {
  /**
   * @param name   human-readable part name
   * @param colour hex colour, e.g. "#3f8ce6"
   */
  constructor(name, colour) {
    this.name = name;
    this.colour = colour;
    this.pos = []; // x, y, z, …
    this.idx = []; // triangles
  }
  vertex(x, y, z) {
    this.pos.push(x, y, z);
    return this.pos.length / 3 - 1;
  }
  triangle(a, b, c) {
    this.idx.push(a, b, c);
  }
  get triangleCount() {
    return this.idx.length / 3;
  }

  /** Extrude a polygon (with holes) from z0 to z1; normals point outwards. */
  prism(poly, z0, z1) {
    for (const p of G.parts(poly)) {
      const rings = [p.getExteriorRing()];
      for (let i = 0; i < p.getNumInteriorRing(); i++) rings.push(p.getInteriorRingN(i));
      const flat = [], holes = [], pts = [];
      rings.forEach((r, ri) => {
        // drop exactly collinear points: earcut removes them from the caps, the sides would
        // still have them -> T-junction, open mesh
        let cs = withoutCollinear(r.getCoordinates().slice(0, -1).map((c) => [c.x, c.y]));
        // outer ring counter-clockwise, holes clockwise
        const a = signedArea(cs);
        if ((ri === 0 && a < 0) || (ri > 0 && a > 0)) cs = cs.reverse();
        if (ri > 0) holes.push(pts.length);
        for (const c of cs) { flat.push(c[0], c[1]); pts.push(c); }
        rings[ri] = cs;
      });
      const n = pts.length;
      // pinch point (a hole touches the outer ring in one point): open by 0.005 mm, otherwise the
      // mesh is not manifold at this corner
      if (new Set(pts.map(([x, y]) => `${x},${y}`)).size < n && !this._opened) {
        this._opened = true;
        this.prism(G.buffer(p, -0.005, true), z0, z1);
        this._opened = false;
        continue;
      }
      // weld equal points so that caps and sides share their corners
      const seen = new Map();
      const bottom = [], top = [];
      for (const [x, y] of pts) {
        const key = `${x},${y}`;
        if (!seen.has(key)) seen.set(key, [this.vertex(x, y, z0), this.vertex(x, y, z1)]);
        const [u, o] = seen.get(key);
        bottom.push(u);
        top.push(o);
      }
      const tri = earcut(flat, holes, 2);
      for (let t = 0; t < tri.length; t += 3) {
        const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]];
        const s = (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]);
        if (s >= 0) { this.triangle(top[a], top[b], top[c]); this.triangle(bottom[a], bottom[c], bottom[b]); }
        else { this.triangle(top[a], top[c], top[b]); this.triangle(bottom[a], bottom[b], bottom[c]); }
      }
      // side faces per ring (outer ring CCW, holes CW -> normals outwards or into the hole)
      let start = 0;
      for (const cs of rings) {
        const m = cs.length;
        for (let i = 0; i < m; i++) {
          const a = start + i, b = start + ((i + 1) % m);
          this.triangle(bottom[a], bottom[b], top[b]);
          this.triangle(bottom[a], top[b], top[a]);
        }
        start += m;
      }
      if (start !== n) throw new Error("Ring count mismatch");
    }
  }

  /** Cylinder (texture dot, braille dot). */
  cylinder(x, y, r, z0, z1, segments = 16) {
    const u = [], o = [];
    for (let i = 0; i < segments; i++) {
      const w = (2 * Math.PI * i) / segments;
      u.push(this.vertex(x + r * Math.cos(w), y + r * Math.sin(w), z0));
      o.push(this.vertex(x + r * Math.cos(w), y + r * Math.sin(w), z1));
    }
    const cu = this.vertex(x, y, z0), co = this.vertex(x, y, z1);
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      this.triangle(co, o[i], o[j]);
      this.triangle(cu, u[j], u[i]);
      this.triangle(u[i], u[j], o[j]);
      this.triangle(u[i], o[j], o[i]);
    }
  }
}

function withoutCollinear(cs) {
  let changed = true;
  while (changed && cs.length > 3) {
    changed = false;
    for (let i = 0; i < cs.length && cs.length > 3; i++) {
      const p = cs[(i + cs.length - 1) % cs.length], q = cs[i], r = cs[(i + 1) % cs.length];
      if ((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]) === 0) { cs.splice(i, 1); changed = true; i--; }
    }
  }
  return cs;
}

function signedArea(cs) {
  let a = 0;
  for (let i = 0; i < cs.length; i++) {
    const [x1, y1] = cs[i], [x2, y2] = cs[(i + 1) % cs.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/**
 * Meshes of a tactile model or of one print plate.
 * @param m       result of buildTactileModel() or tiling.cropToPlate()
 * @param S       settings
 * @param names   { plateAndWalls: string, tile: (number, name) => string } human-readable part names
 * @returns [Mesh] – first "plate and walls", then one mesh per tile
 */
export function buildMeshes(m, S, names = DEFAULT_PART_NAMES) {
  const t = S.plate_mm;
  const withoutChamfer = (g) => G.difference(g, m.chamfer);
  const base = new Mesh(names.plateAndWalls, S.colours.base);
  base.prism(m.plateShape || withoutChamfer(G.rect(0, 0, ...m.plate)), 0, t);
  for (const w of m.walls) base.prism(withoutChamfer(w), t, t + S.wall_height_mm);
  for (const f of m.windows) base.prism(withoutChamfer(f), t, t + S.low_height_mm);
  for (const s of m.stairs) base.prism(withoutChamfer(s), t, t + S.stair_height_mm);
  const rb = S.braille.dot_diameter_mm / 2;
  for (const [x, y] of m.title) base.cylinder(x, y, rb, t, t + S.braille_height_mm);
  const out = [base];
  const top = t + S.tile_height_mm;
  m.tiles.forEach((f, i) => {
    const nr = (f.nr ?? i) + 1;
    const mesh = new Mesh(names.tile(nr, f.name), S.colours[f.type] || S.colours.living);
    mesh.type = f.type;
    mesh.tileNumber = nr;
    mesh.prism(withoutChamfer(f.geom), t, top);
    for (const r of f.grooves) mesh.prism(withoutChamfer(r), top, top + S.texture_height_mm);
    for (const [x, y] of f.dots) mesh.cylinder(x, y, S.dot_diameter_mm / 2, top, top + S.texture_height_mm, 20);
    for (const [x, y] of f.braille) mesh.cylinder(x, y, rb, top, top + S.braille_height_mm);
    if (mesh.triangleCount) out.push(mesh);
  });
  return out;
}

export const DEFAULT_PART_NAMES = {
  plateAndWalls: "Plate and walls",
  tile: (nr, name) => `Tile ${nr} ${name}`,
};

/** Checks that every edge occurs exactly twice in opposite directions (closed, oriented shells). */
export function checkClosed(mesh) {
  const edges = new Map();
  const key = (a, b) => `${a},${b}`;
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const [a, b, c] = [mesh.idx[i], mesh.idx[i + 1], mesh.idx[i + 2]];
    for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.set(key(u, v), (edges.get(key(u, v)) || 0) + 1);
  }
  let open = 0, duplicate = 0;
  for (const [k, count] of edges) {
    const [u, v] = k.split(",");
    if (count > 1) duplicate++;
    if (!edges.has(key(v, u))) open++;
  }
  return { open, duplicate };
}
