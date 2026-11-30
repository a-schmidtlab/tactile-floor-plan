// Floor plan per storey as a horizontal section through the IFC meshes (see docs/methods.md):
// - plan rotation from the main direction of the walls
// - raised zone (building part with its own floor level) across all storeys
// - section at local floor level + section height, independent of storey assignment
// - low elements, wall-thick window openings, stairs "visible from above"
// Results are in metres, plan coordinates.
import * as G from "./geometry.js";
import { spaceName } from "./ifc-reader.js";

export const SECTION_DEFAULTS = {
  section_height_m: 1.1,   // as in typical architectural floor plans
  space_section_m: 0.3,    // spaces are cut just above their own floor
  area_margin_m: 3.0,      // storey area = hull of the spaces + margin
  raised_offset_m: 0.5,    // spaces with a larger floor offset belong to the raised zone
  stair_depth_m: 3.5,      // treads down to this depth below the floor ("visible from above")
  variants_off: [],        // design variants that are excluded
  extra_rotation: 0,       // additional 0/90/180/270°
  added_areas: [],         // additional storey areas (plan coordinates, JSON polygons)
  floor_levels: [],        // [{area: JSON polygons, floor_rel_m}] floor level relative to the storey
};

/** Cut a triangle mesh with the plane z -> area (JSTS) or null. */
export function sliceMesh(verts, faces, z) {
  const segs = [];
  const d = (i) => {
    const v = verts[3 * i + 2] - z;
    return Math.abs(v) < 1e-9 ? 1e-9 : v;
  };
  const snap = (v) => Math.round(v * 1e4) / 1e4; // 0.1 mm snapping grid
  for (let t = 0; t < faces.length; t += 3) {
    const a = faces[t], b = faces[t + 1], c = faces[t + 2];
    const da = d(a), db = d(b), dc = d(c);
    if ((da > 0 && db > 0 && dc > 0) || (da < 0 && db < 0 && dc < 0)) continue;
    const pts = [];
    for (const [i, j, di, dj] of [[a, b, da, db], [b, c, db, dc], [c, a, dc, da]]) {
      if (di > 0 !== dj > 0) {
        const s = di / (di - dj);
        pts.push([snap(verts[3 * i] + s * (verts[3 * j] - verts[3 * i])), snap(verts[3 * i + 1] + s * (verts[3 * j + 1] - verts[3 * i + 1]))]);
      }
    }
    if (pts.length === 2 && (pts[0][0] !== pts[1][0] || pts[0][1] !== pts[1][1])) segs.push([...pts[0], ...pts[1]]);
  }
  const g = G.polygonize(segs);
  return g.isEmpty() ? null : G.repair(g);
}

/** Upward-facing horizontal triangles between zmin and zmax, united per height. */
function upwardTreads(verts, faces, zmin, zmax) {
  const byHeight = new Map();
  for (let t = 0; t < faces.length; t += 3) {
    const p = [0, 1, 2].map((k) => [verts[3 * faces[t + k]], verts[3 * faces[t + k] + 1], verts[3 * faces[t + k] + 2]]);
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2]];
    const w = [p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const ln = Math.hypot(...n);
    if (ln < 1e-12 || n[2] / ln <= 0.99) continue;
    const z = (p[0][2] + p[1][2] + p[2][2]) / 3;
    if (z <= zmin || z >= zmax) continue;
    const key = Math.round(z * 1000) / 1000;
    if (!byHeight.has(key)) byHeight.set(key, []);
    byHeight.get(key).push(G.polygon(p.map((q) => [q[0], q[1]])));
  }
  return [...byHeight.entries()].map(([z, ps]) => [z, G.buffer(G.unionAll(ps.filter((q) => q.getArea() > 1e-8)), 0)]);
}

/** Convex hull of the plan projection of a mesh (cached on the element). */
function footprint(el) {
  if (!el._hull) {
    const pts = [];
    for (let i = 0; i < el.verts.length; i += 3) pts.push(G.point(el.verts[i], el.verts[i + 1]));
    el._hull = G.gf.createMultiPoint(pts).convexHull();
  }
  return el._hull;
}
function vertexCentroid(el) {
  let x = 0, y = 0;
  const n = el.verts.length / 3;
  for (let i = 0; i < el.verts.length; i += 3) { x += el.verts[i]; y += el.verts[i + 1]; }
  return [x / n, y / n];
}

/**
 * Prepares the model (once per file): plan rotation, raised zone, space hulls per storey.
 * @param model result of readIfc()
 */
export function prepareModel(model) {
  const el = model.elements;
  // Plan rotation: most frequent edge direction of the walls modulo 90° (histogram in 0.1° bins,
  // length-weighted), then the weighted mean within ±1° – single oblique edges (stairs, arcs)
  // do not shift the result
  const hist = new Float64Array(900);
  const edges = [];
  for (const e of el.values()) {
    if (e.category !== "wall") continue;
    const { verts: v, faces: f } = e;
    for (let t = 0; t < f.length; t += 3) {
      for (const [a, b] of [[f[t], f[t + 1]], [f[t + 1], f[t + 2]], [f[t + 2], f[t]]]) {
        if (Math.abs(v[3 * a + 2] - v[3 * b + 2]) > 1e-6) continue;
        const dx = v[3 * b] - v[3 * a], dy = v[3 * b + 1] - v[3 * a + 1];
        const l = Math.hypot(dx, dy);
        if (l < 0.05) continue;
        const w = (((Math.atan2(dy, dx) * 180) / Math.PI) % 90 + 90) % 90;
        hist[Math.min(899, Math.floor(w * 10))] += l;
        edges.push([w, l]);
      }
    }
  }
  // smoothed maximum (±0.5°, cyclic)
  let best = 0, bestWeight = -1;
  for (let i = 0; i < 900; i++) {
    let s = 0;
    for (let k = -5; k <= 5; k++) s += hist[(i + k + 900) % 900];
    if (s > bestWeight) { bestWeight = s; best = i / 10 + 0.05; }
  }
  let sw = 0, sl = 0;
  for (const [w, l] of edges) {
    let d = w - best;
    if (d > 45) d -= 90; else if (d < -45) d += 90;
    if (Math.abs(d) <= 1) { sw += d * l; sl += l; }
  }
  let angle = best + (sl ? sw / sl : 0);
  if (angle > 45) angle -= 90;
  // long side of the building horizontal
  const spaces = [...el.values()].filter((e) => e.category === "space");
  const r = (-angle * Math.PI) / 180;
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  for (const e of spaces) for (let i = 0; i < e.verts.length; i += 3) {
    const x = e.verts[i] * Math.cos(r) - e.verts[i + 1] * Math.sin(r);
    const y = e.verts[i] * Math.sin(r) + e.verts[i + 1] * Math.cos(r);
    xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); ymin = Math.min(ymin, y); ymax = Math.max(ymax, y);
  }
  if (ymax - ymin > xmax - xmin) angle -= 90;

  // raised zone and space hulls per storey
  const offsets = [];
  const hulls = new Map();
  for (const g of model.storeys) {
    const fl = [];
    for (const id of g.spaces) {
      const e = el.get(id);
      if (!e) continue;
      fl.push(footprint(e));
      if (e.zmin - g.z > SECTION_DEFAULTS.raised_offset_m) offsets.push(footprint(e));
    }
    // without spaces: hull of the storey's walls (models without IfcSpace)
    if (!fl.length) for (const e of el.values()) if (e.storey === g.id && e.category === "wall") fl.push(footprint(e));
    hulls.set(g.id, fl.length ? G.unionAll(fl).convexHull() : G.gf.createPolygon());
  }
  const raisedZone = offsets.length ? G.buffer(G.buffer(G.unionAll(offsets), 1.2), -0.6) : G.gf.createPolygon();
  return { angle, raisedZone, hulls };
}

/**
 * Floor plan of one storey.
 * @returns {{id, name, z, floorLevels, rotation, spaces, zones, walls, lowWalls, windows, doors, other,
 *            treads, skipped, area, withoutSpaces, spacesMissing, raisedZone, nearestFloor}} or null
 */
export function extractFloorPlan(model, prepared, storeyId, options = {}) {
  const o = { ...SECTION_DEFAULTS, ...options };
  const el = model.elements;
  const nr = model.storeys.findIndex((g) => g.id === storeyId);
  const st = model.storeys[nr];
  const z0 = st.z;
  const rotation = -prepared.angle + (o.extra_rotation || 0);
  const toPlan = (g) => G.rotate(g, rotation);
  const toWorld = (g) => G.rotate(g, -rotation);
  const off = new Set(o.variants_off || []);

  // spaces (cut just above their own floor), zones left out
  let spaces = [];
  for (const id of st.spaces) {
    const e = el.get(id);
    if (!e || off.has(e.variant)) continue;
    const g = sliceMesh(e.verts, e.faces, e.zmin + o.space_section_m);
    if (g) spaces.push({ id, name: spaceName(e.name, e.longName), number: e.name, layer: e.layer, floor_rel_m: +(e.zmin - z0).toFixed(3), geom: g });
  }
  const zones = spaces.filter((r) => {
    const smaller = G.unionAll(spaces.filter((q) => q !== r && q.geom.getArea() < r.geom.getArea()).map((q) => q.geom));
    return !smaller.isEmpty() && G.intersection(r.geom, smaller).getArea() > 0.5 * r.geom.getArea();
  });
  spaces = spaces.filter((r) => !zones.includes(r));
  // storey without (usable) spaces (models without IfcSpace): area from the storey's own walls, cut at
  // storey level; the tactile model then derives room tiles from the walls. This also covers storeys
  // whose spaces mostly lack geometry.
  const spacesMissing = st.spaces.filter((id) => !el.get(id)).length;
  const withoutSpaces = !spaces.length || spacesMissing > spaces.length;
  const ownWalls = withoutSpaces ? [...el.values()].filter((e) => e.storey === st.id && e.category === "wall" && !off.has(e.variant)) : [];
  if (!spaces.length && !ownWalls.length) return null;

  const raisedOffsets = spaces.map((r) => r.floor_rel_m).filter((b) => b > o.raised_offset_m).sort((a, b) => a - b);
  const zRaised = raisedOffsets.length ? z0 + raisedOffsets[Math.floor(raisedOffsets.length / 2)] : null;
  const corrections = (o.floor_levels || []).map((k) => ({ geom: toWorld(G.fromJSON(k.area)), z: z0 + k.floor_rel_m }));
  const floorAt = (x, y) => {
    for (const k of corrections) if (G.contains(k.geom, x, y)) return k.z;
    if (zRaised !== null && G.contains(prepared.raisedZone, x, y)) return zRaised;
    return z0;
  };
  const nearestFloor = (x, y) => {
    let best = null, d = Infinity;
    for (const r of spaces) { const a = G.distance(r.geom, x, y); if (a < d) { d = a; best = r; } }
    return best ? z0 + best.floor_rel_m : z0;
  };

  // storey area: hull of the spaces + margin, sandwich rule, added areas
  const below = nr > 0 ? prepared.hulls.get(model.storeys[nr - 1].id) : null;
  const above = nr + 1 < model.storeys.length ? prepared.hulls.get(model.storeys[nr + 1].id) : null;
  const sandwich = below && above ? G.intersection(below, above) : G.gf.createPolygon();
  const core = G.unionAll([...(withoutSpaces ? ownWalls.map(footprint) : []), ...spaces.map((r) => r.geom)]).convexHull();
  const area = G.buffer(G.unionAll([core, sandwich,
    ...(o.added_areas || []).map((b) => toWorld(G.fromJSON(b)))]), o.area_margin_m);

  const geo = { wall: [], low: [], window: [], door: [], other: [] };
  const treadAreas = [];
  const skipped = [];
  for (const e of el.values()) {
    try { cutElement(e); } catch (err) { skipped.push(`${e.type} #${e.id}${e.name ? ` "${e.name}"` : ""}`); }
  }
  // cut one element; errors (invalid meshes) skip the element, not the storey
  function cutElement(e) {
    const k0 = e.category;
    if (!k0 || k0 === "space" || off.has(e.variant)) return;
    const [cx, cy] = vertexCentroid(e);
    if (!G.contains(area, cx, cy) && !footprint(e).intersects(area)) return;
    if (k0 === "stair") {
      const zb = floorAt(cx, cy);
      if (e.zmax < zb - o.stair_depth_m || e.zmin > zb + o.section_height_m) return;
      for (const [z, g] of upwardTreads(e.verts, e.faces, zb - o.stair_depth_m, zb + o.section_height_m)) treadAreas.push({ z, z_rel: z - zb, g });
      return;
    }
    const zb = floorAt(cx, cy);
    let k = k0, zs = zb + o.section_height_m;
    if (!(e.zmin < zs && zs < e.zmax)) {
      // low wall (parapet): from the floor to below the section plane and taller than 30 cm
      if (k === "wall" && zb + 0.3 < e.zmax && e.zmax <= zs && e.zmin < zb + 0.15) {
        k = "low";
        zs = (Math.max(e.zmin, zb) + e.zmax) / 2;
      } else return;
    }
    let g;
    if (k === "window" && model.openingOf.has(e.id) && el.has(model.openingOf.get(e.id))) {
      const op = el.get(model.openingOf.get(e.id));
      const gw = sliceMesh(e.verts, e.faces, zs), go = sliceMesh(op.verts, op.faces, zs);
      g = gw && go ? G.intersection(go, G.buffer(gw, 0.35)) : gw; // opening, limited to 35 cm around the window
    } else g = sliceMesh(e.verts, e.faces, zs);
    if (g && !g.isEmpty()) geo[k].push({ id: e.id, ifcClass: e.type, layer: e.layer, variant: e.variant, geom: g });
  }

  // stairs: visible from above
  const treads = [];
  let covered = G.gf.createPolygon();
  for (const t of treadAreas.sort((a, b) => b.z - a.z)) {
    const visible = G.difference(t.g, covered);
    if (visible.getArea() > 0.01) treads.push({ z_rel: +t.z_rel.toFixed(3), geom: visible });
    covered = G.union(covered, t.g);
  }

  const plan = (list) => list.map((d) => ({ ...d, geom: toPlan(d.geom) }));
  return {
    id: st.id, name: st.name, z: z0,
    floorLevels: [0, ...(zRaised !== null ? [+(zRaised - z0).toFixed(2)] : [])],
    rotation,
    spaces: plan(spaces), zones: plan(zones),
    walls: plan(geo.wall), lowWalls: plan(geo.low), windows: plan(geo.window), doors: plan(geo.door),
    other: plan(geo.other), treads: plan(treads), skipped,
    area: toPlan(area),
    withoutSpaces, spacesMissing,
    raisedZone: zRaised !== null ? toPlan(G.intersection(prepared.raisedZone, area)) : null,
    nearestFloor,
  };
}
