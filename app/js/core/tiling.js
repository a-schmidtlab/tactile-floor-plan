// Tiling: splitting the storey model into print plates joined by puzzle joints.
// A grid of vertical and horizontal cuts with an automatic proposal (see docs/methods.md).
// Cut: {axis: "x" | "y", pos: mm, joints: [{pos: mm along the line, dir}]}
//   axis "x" = vertical line x = pos (column left | right), joints "right" / "left"
//   axis "y" = horizontal line y = pos (row below | above), joints "up" / "down"
// Plates = columns ∩ rows (numbered from the lower left to the upper right).
import * as G from "./geometry.js";
import { warning } from "./warnings.js";

const PLUS = { x: "right", y: "up" }, MINUS = { x: "left", y: "down" };

/** Joint (neck + head) at the cut line; it belongs to the plate it does NOT point to. */
function joint(T, axis, pos, along, dir) {
  const d = { up: [0, 1], down: [0, -1], right: [1, 0], left: [-1, 0] }[dir];
  const [x, y] = axis === "x" ? [pos, along] : [along, pos];
  const neck = T.joint_neck_mm, head = T.joint_head_diameter_mm / 2, depth = T.joint_depth_mm;
  const a = [x - d[0], y - d[1]], b = [x + d[0] * depth, y + d[1] * depth];
  const hx = d[0] === 0 ? neck / 2 : 0, hy = d[0] === 0 ? 0 : neck / 2;
  return G.unionAll([
    G.rect(Math.min(a[0], b[0]) - hx, Math.min(a[1], b[1]) - hy, Math.max(a[0], b[0]) + hx, Math.max(a[1], b[1]) + hy),
    G.circle(b[0], b[1], head, 8),
  ]);
}

/** Obstacles for cuts and joints. */
function obstacles(m) {
  const circulation = m.tiles.filter((f) => f.type === "circulation");
  return {
    room: G.unionAll(m.tiles.filter((f) => f.type !== "circulation").map((f) => f.geom)),
    circulation: G.unionAll(circulation.map((f) => f.geom)),
    stair: G.unionAll(m.stairs),
    wall: G.unionAll([...m.walls, ...m.windows]),
    braille: m.tiles.flatMap((f) => f.braille),
  };
}

/** Strips of one axis: area left of / below each cut including its own joints, as differences. */
function axisStrips(cuts, axis, T, W, H) {
  const s = cuts.filter((x) => x.axis === axis).sort((a, b) => a.pos - b.pos);
  const whole = G.rect(-10, -10, W + 10, H + 10);
  const before = s.map((sc) => {
    let u = axis === "x" ? G.rect(-10, -10, sc.pos, H + 10) : G.rect(-10, -10, W + 10, sc.pos);
    for (const n of sc.joints || []) {
      const g = joint(T, axis, sc.pos, n.pos, n.dir);
      u = n.dir === PLUS[axis] ? G.union(u, g) : G.difference(u, g);
    }
    return u;
  });
  const limits = [G.gf.createPolygon(), ...before, whole];
  const out = [];
  for (let i = 0; i < limits.length - 1; i++) out.push(G.difference(limits[i + 1], limits[i]));
  return out;
}

/** The plate fits the bed in one of the two orientations. */
function fitsBed(w, h, T) {
  const [bw, bh] = T.bed_mm, bm = T.bed_margin_mm;
  return (w <= bw - 2 * bm && h <= bh - 2 * bm) || (w <= bh - 2 * bm && h <= bw - 2 * bm);
}

/** Plates of the model after the cuts (grid of columns and rows). */
export function plates(m, cuts, T) {
  const [W, H] = m.plate;
  const columns = axisStrips(cuts, "x", T, W, H);
  const rows = axisStrips(cuts, "y", T, W, H);
  const base = G.rect(0, 0, W, H);
  const structure = G.unionAll([...m.walls, ...m.windows, ...m.stairs]);
  const allTiles = G.unionAll(m.tiles.map((f) => f.geom));
  const out = [];
  for (const row of rows) for (const col of columns) {
    const raw = G.intersection(col, row);
    if (G.intersection(raw, base).getArea() < 1) continue;
    const area = G.buffer(raw, -T.gap_mm / 2, true);
    const warn = [];
    if (G.parts(G.intersection(area, base)).length > 1) warn.push(warning("plate.disconnected"));
    const [x0, y0, x1, y1] = G.bounds(G.intersection(area, base));
    const w = x1 - x0, h = y1 - y0;
    const tiles = [];
    m.tiles.forEach((f, k) => {
      const cut = G.intersection(f.geom, area);
      if (cut.getArea() < 0.5) return;
      tiles.push(k);
      if (cut.getArea() < f.geom.getArea() - 0.5) warn.push(warning("plate.tile_split", { tile: k + 1, name: f.name }));
      if (G.parts(cut).some((q) => !G.widerThan(q, 1.2))) warn.push(warning("plate.tile_sliver", { tile: k + 1, name: f.name }));
      if (f.braille.some(([x, y]) => G.contains(area, x, y) && !area.contains(G.circle(x, y, 0.75)))) warn.push(warning("plate.braille_cut", { tile: k + 1, name: f.name }));
    });
    for (const q of G.parts(G.intersection(structure, area))) if (q.getArea() > 0.05 && !G.widerThan(q, 1.0)) {
      const [cx, cy] = G.centroid(q);
      warn.push(warning("plate.thin_fragment", { x: +cx.toFixed(0), y: +cy.toFixed(0) }));
    }
    if (!tiles.length && G.intersection(structure, area).getArea() < 1) warn.push(warning("plate.empty", {}, { severity: "info" }));
    // cuts at this plate: count joints, report joints through tiles
    const rim = G.buffer(area, 1);
    for (const sc of cuts) {
      const l = sc.axis === "x" ? G.line([[sc.pos, 0], [sc.pos, H]]) : G.line([[0, sc.pos], [W, sc.pos]]);
      if (!l.intersects(rim)) continue;
      const pos = +sc.pos.toFixed(1);
      const n = (sc.joints || []).length;
      if (n === 0) warn.push(warning("plate.cut_without_joints", { axis: sc.axis, pos }));
      else if (n === 1) warn.push(warning("plate.cut_one_joint", { axis: sc.axis, pos }));
      for (const j of sc.joints || []) if (joint(T, sc.axis, sc.pos, j.pos, j.dir).intersects(allTiles)) warn.push(warning("plate.joint_through_tile", { axis: sc.axis, pos, joint: +j.pos.toFixed(0) }));
    }
    out.push({ area, tiles, chamfer: G.contains(area, 1, H - 1), size: [+w.toFixed(1), +h.toFixed(1)], fits: fitsBed(w, h, T), warnings: warn });
  }
  return out;
}

/**
 * Free sections along a cut line for joints, per direction.
 * First only places without wall, stair and tile; if there are none (the building fills the plate),
 * also through tiles – never through walls, stairs or braille (plates() warns then).
 * @param blockedAt  positions along the line where cuts of the other axis lie
 */
export function freeJointPositions(m, T, axis, pos, h = null, blockedAt = []) {
  h = h || obstacles(m);
  const [W, H] = m.plate;
  // only the strip around the line matters (faster for large storeys)
  const r0 = T.joint_depth_mm + T.joint_head_diameter_mm + 3;
  const zone = axis === "x" ? G.rect(pos - r0, -1, pos + r0, H + 1) : G.rect(-1, pos - r0, W + 1, pos + r0);
  const near = (g) => G.intersection(g, zone);
  const fixed = near(G.unionAll([h.wall, h.stair, ...h.braille.filter(([x, y]) => G.contains(zone, x, y)).map(([x, y]) => G.circle(x, y, 2, 6))]));
  const all = G.unionAll([fixed, near(h.room), near(h.circulation)]);
  const inner = G.rect(2, 2, W - 2, H - 2);
  const L = axis === "x" ? H : W;
  const spacing = T.joint_head_diameter_mm / 2 + 3;
  const out = {};
  for (const r of [PLUS[axis], MINUS[axis]]) {
    const search = (blocked) => {
      const ok = [];
      for (let t = 3; t < L - 3; t += 0.5) {
        if (blockedAt.some((s) => Math.abs(s - t) < spacing)) continue;
        const z = G.buffer(joint(T, axis, pos, t, r), 1.2);
        if (inner.contains(z) && !z.intersects(blocked)) ok.push(t);
      }
      return ok;
    };
    out[r] = search(all);
    if (!out[r].length) out[r] = search(fixed);
  }
  return out;
}

/** Cost of a cut position: stairs/braille forbidden, room tiles expensive, corridor/guide path across
 *  cheap, wall along the line expensive, crossing a wall cheap. */
function costFunction(m, h, axis) {
  const [W, H] = m.plate;
  const list = (g, kind) => G.parts(g).map((p) => ({ p, kind, e: G.bounds(p) }));
  const items = [...list(h.room, "room"), ...list(h.circulation, "circulation"), ...list(h.stair, "stair"), ...list(h.wall, "wall")];
  const i0 = axis === "x" ? 0 : 1;
  const lineAt = (v) => (axis === "x" ? G.line([[v, -1], [v, H + 1]]) : G.line([[-1, v], [W + 1, v]]));
  const cut = (v, p) => {
    try { return lineAt(v).intersection(p); } catch (e) { return lineAt(v + 0.01).intersection(p); } // line exactly on an edge
  };
  return (v) => {
    let c = 0;
    if (h.braille.some((p) => Math.abs(p[i0] - v) < 1.5)) c += 1e6;
    for (const it of items) {
      if (v < it.e[i0] || v > it.e[i0 + 2]) continue;
      let s;
      try { s = cut(v, it.p); } catch (e) { c += 1000; continue; }
      if (it.kind === "stair") c += s.isEmpty() ? 0 : 1e6;
      else if (it.kind === "room") c += 1000 * s.getLength();
      else if (it.kind === "circulation") for (let i = 0; i < s.getNumGeometries(); i++) {
        // across a corridor/guide path is cheap; along it (over 3 m) it would fall apart into narrow strips
        const l = s.getGeometryN(i).getLength();
        c += l > 30 ? 1000 * l : 5 * l;
      }
      else for (let i = 0; i < s.getNumGeometries(); i++) {
        const l = s.getGeometryN(i).getLength();
        c += l > 3 ? 1000 * l : 2;
      }
    }
    return c;
  };
}

/** Choose cut positions on one axis so that every piece is <= maxL (DP over position and joint direction). */
function cutsOnAxis(m, h, T, axis, maxL) {
  const L = axis === "x" ? m.plate[0] : m.plate[1];
  if (L <= maxL) return [];
  const costAt = costFunction(m, h, axis);
  const J = T.joint_depth_mm + T.joint_head_diameter_mm / 2 + 0.5;
  const costs = [];
  for (let v = 20; v <= L - 20; v += 1) costs.push({ v, c: costAt(v) });
  const candidates = costs.filter((k) => k.c < 1e6);
  const plus = PLUS[axis], minus = MINUS[axis];
  // a joint in plus direction widens only the piece before it, in minus direction only the one after it
  const width = (a, da, b, db) => b - a + (da === minus ? J : 0) + (db === plus ? J : 0);
  let level = [{ v: 0, d: null, c: 0, path: [] }];
  let best = null;
  for (let n = 1; n <= 12 && !best; n++) {
    for (const s of level) if (width(s.v, s.d, L, null) <= maxL && (!best || s.c < best.c)) best = s;
    if (best) break;
    const next = [];
    for (const k of candidates) for (const dr of [plus, minus]) {
      let b = null;
      for (const s of level) {
        if (k.v <= s.v + 20 || width(s.v, s.d, k.v, dr) > maxL) continue;
        const c = s.c + k.c;
        if (!b || c < b.c) b = { v: k.v, d: dr, c, path: [...s.path, { v: k.v, d: dr }] };
      }
      if (b) next.push(b);
    }
    if (!next.length) break;
    level = next;
  }
  if (!best) return null;
  // refine: ±1 mm in 0.25 mm steps, without exceeding the plate width
  best.path.forEach((w, i) => {
    const prev = best.path[i - 1] || { v: 0, d: null }, nxt = best.path[i + 1] || { v: L, d: null };
    let b = { v: w.v, c: costAt(w.v) };
    for (let v = w.v - 1; v <= w.v + 1; v += 0.25) {
      if (width(prev.v, prev.d, v, w.d) > maxL || width(v, w.d, nxt.v, nxt.d) > maxL) continue;
      const c = costAt(v);
      if (c < b.c) b = { v, c };
    }
    w.v = b.v;
    w.c = b.c;
  });
  return best.path.map(({ v, d: dir, c }) => ({ axis, pos: v, dir, cost: +c.toFixed(1) }));
}

/**
 * Propose cuts automatically: vertical and – if the model is deeper than the bed – horizontal;
 * both bed orientations are tried, the one with fewer plates (then lower cost) wins.
 * Joints at free places, with distance to the cuts of the other axis.
 */
export function proposeCuts(m, T) {
  const [bw, bh] = T.bed_mm, bm = T.bed_margin_mm;
  const h = obstacles(m);
  let best = null;
  for (const [mx, my] of [[bw - 2 * bm, bh - 2 * bm], [bh - 2 * bm, bw - 2 * bm]]) {
    const sx = cutsOnAxis(m, h, T, "x", mx);
    const sy = cutsOnAxis(m, h, T, "y", my);
    if (!sx || !sy) continue;
    const count = (sx.length + 1) * (sy.length + 1);
    const cost = [...sx, ...sy].reduce((s, x) => s + x.cost, 0);
    if (!best || count < best.count || (count === best.count && cost < best.cost)) best = { count, cost, sx, sy };
  }
  if (!best) return [];
  const all = [...best.sx, ...best.sy];
  return all.map((s) => {
    const blockedAt = all.filter((o) => o.axis !== s.axis).map((o) => o.pos);
    const ok = freeJointPositions(m, T, s.axis, s.pos, h, blockedAt)[s.dir];
    const joints = [];
    if (ok.length) for (const t of [ok[0], ok[ok.length - 1], ok[Math.floor(ok.length / 2)]]) if (joints.every((n) => Math.abs(n.pos - t) > 25)) joints.push({ pos: t, dir: s.dir });
    return { axis: s.axis, pos: s.pos, joints, cost: s.cost };
  });
}

/** Joints for a cut placed by hand (at free places, up to three). */
export function jointsForCut(m, T, axis, pos, dir) {
  const free = freeJointPositions(m, T, axis, pos)[dir] || [];
  const out = [];
  if (free.length) for (const t of [free[0], free[free.length - 1], free[Math.floor(free.length / 2)]]) if (out.every((n) => Math.abs(n.pos - t) > 25)) out.push({ pos: t, dir });
  return out;
}

/** One plate of the model: all areas cropped to the plate (for meshes and export). */
export function cropToPlate(m, plate) {
  const b = plate.area;
  const crop = (g) => G.intersection(g, b);
  const inside = ([x, y], r) => b.contains(G.circle(x, y, r, 4));
  return {
    ...m,
    walls: m.walls.map(crop).filter((g) => !g.isEmpty()),
    windows: m.windows.map(crop).filter((g) => !g.isEmpty()),
    stairs: m.stairs.map(crop).filter((g) => !g.isEmpty()),
    title: m.title.filter((p) => inside(p, 0.8)),
    tiles: plate.tiles.map((k) => {
      const f = m.tiles[k];
      return { ...f, nr: k, geom: crop(f.geom), grooves: f.grooves.map(crop).filter((g) => !g.isEmpty()),
        dots: f.dots.filter((p) => inside(p, 1.3)), braille: f.braille.filter((p) => inside(p, 0.8)) };
    }),
    plateShape: G.difference(G.intersection(G.rect(0, 0, ...m.plate), b), m.chamfer),
  };
}

/** Warning suggesting a smaller scale when more than 4 plates are needed, otherwise null. */
export function scaleHint(m, S) {
  const e = plateEstimate(m, S);
  if (e.plates_estimate <= 4) return null;
  return warning("scale.many_plates", { size_mm: m.plate.map((v) => +v.toFixed(0)), ...e }, { severity: "info", step: 6 });
}

/**
 * Rough plate count (grid, without joints) and – above 4 plates – the scale (in steps of 25) at which
 * at most 4 plates and 1 plate would suffice.
 */
export function plateEstimate(m, S) {
  const T = S.tiling;
  const [bw, bh] = T.bed_mm, bm = T.bed_margin_mm;
  const J = T.joint_depth_mm + T.joint_head_diameter_mm / 2 + 0.5;
  const count = ([W, H]) => Math.min(...[[bw, bh], [bh, bw]].map(([b, h]) => {
    const n = (L, max) => (L <= max ? 1 : Math.ceil((L - J) / (max - 2 * J)));
    return n(W, b - 2 * bm) * n(H, h - 2 * bm);
  }));
  const n = count(m.plate);
  if (n <= 4) return { plates_estimate: n, scale_for_4: null, scale_for_1: null };
  const target = (z) => {
    for (let s = S.scale; s <= 1000; s += 25) if (count(m.plate.map((v) => v * S.scale / s)) <= z) return s;
    return null;
  };
  return { plates_estimate: n, scale_for_4: target(4), scale_for_1: target(1) };
}
