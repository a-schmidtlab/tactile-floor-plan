// Tactile abstraction: from the floor plan (metres, plan coordinates) to the model in millimetres.
// Walls with minimum width, windows and parapets as low walls, stair treads as ribs,
// room tiles with gaps, textures (dots, diagonal and longitudinal grooves), braille, title, chamfer.
// See docs/methods.md and docs/tactile-design.md.
import * as G from "./geometry.js";
import * as braille from "./braille/index.js";
import { roomType } from "./settings.js";
import { warning } from "./warnings.js";

export const DEFAULT_NAMES = {
  room: (n) => `Room ${n}`,
  guidePath: "Guide path",
};

/**
 * @param plan    result of extractFloorPlan()
 * @param S       settings (withValues())
 * @param extras  {rooms: {id: {name, type, braille, off}}, derived: [{name, area, door_m, type}],
 *                 guidePaths: [{area} | {line, width_m}], crop, autoRooms}
 *                – areas as JSON polygons in plan metres
 * @param names   localized default names (see DEFAULT_NAMES)
 */
export function buildTactileModel(plan, S, extras = {}, names = DEFAULT_NAMES) {
  const k = 1000 / S.scale; // metres -> model mm
  const mm = (g) => G.affine(g, [k, 0, 0, 0, k, 0]);
  const warnings = [];
  const clip = extras.crop ? mm(G.fromJSON(extras.crop)) : null;
  const cropped = (g) => (clip ? G.intersection(g, clip) : g);
  const mitre = true;

  // --- Walls: dimensionally exact from the IFC, thin parts raised to the minimum width
  let wall = cropped(mm(G.unionAll(plan.walls.map((d) => d.geom))));
  if (S.wall_allowance_mm) wall = G.buffer(wall, S.wall_allowance_mm, mitre);
  wall = G.simplify(wall, 0.02);
  const r = S.min_wall_width_mm / 2 - 0.01;
  for (let i = 0; i < 4; i++) {
    const thin = G.parts(G.difference(wall, G.morphOpen(wall, r))).filter((g) => g.getArea() > 0.3);
    if (!thin.length) break;
    wall = G.unionAll([wall, ...thin.map((g) => G.buffer(g, 0.3, mitre))]);
  }
  // drop small wall fragments and holes under 1 mm²
  wall = G.unionAll(G.parts(G.simplify(wall, 0.02)).filter((p) => p.getArea() >= S.min_wall_fragment_mm2).map((p) => {
    const holes = [];
    for (let i = 0; i < p.getNumInteriorRing(); i++) {
      const ring = G.gf.createLinearRing(p.getInteriorRingN(i).getCoordinates());
      if (G.gf.createPolygon(ring).getArea() > 1.0) holes.push(ring);
    }
    return G.gf.createPolygon(G.gf.createLinearRing(p.getExteriorRing().getCoordinates()), holes);
  }));
  const wallClear = S.separation_mm ? G.buffer(wall, S.separation_mm, mitre) : wall;

  // --- Windows, curtain walls, parapets: low wall
  let windows = cropped(mm(G.unionAll([...plan.windows, ...plan.lowWalls].map((d) => d.geom))));
  windows = G.difference(G.buffer(G.buffer(windows, 1.5), -1.5), wall);
  // openings include the reveal and protrude from the facade: limit every window to the band
  // between the adjacent wall ends (hull of the wall pieces at the window)
  windows = G.unionAll(G.parts(G.simplify(windows, 0.02)).filter((p) => p.getArea() >= 2.0).map((p) => {
    const near = G.parts(G.intersection(wall, G.buffer(p, 0.5)));
    if (near.length < 2) return p;
    const band = G.intersection(p, G.buffer(G.unionAll(near).convexHull(), 0.05));
    return band.getArea() > 0.3 * p.getArea() ? band : p;
  }));
  if (S.window_allowance_mm) windows = G.buffer(windows, S.window_allowance_mm, mitre);
  // drop slivers narrower than 0.8 mm (neither printable nor tactile)
  windows = G.unionAll(G.parts(G.morphOpen(G.difference(windows, wallClear), 0.4)).filter((p) => p.getArea() >= 2.0));

  // --- Stairs: treads (depth < 45 cm) become ribs, landings stay flat
  let candidates = [];
  for (const t of plan.treads) {
    for (const p of G.parts(cropped(mm(t.geom)))) {
      const c = G.minRectangle(p);
      const short = Math.min(Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]), Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1]));
      if (short < S.step_max_depth_mm && p.getArea() > 3.0) candidates.push({ p, z: t.z_rel });
    }
  }
  // flights only: a tread counts when treads on at least 2 other heights lie within 3 mm
  // (single narrow faces are e.g. edges of bridges or landings)
  candidates = candidates.filter((c) => {
    const near = G.buffer(c.p, 3.0);
    return new Set(candidates.filter((q) => q.p.intersects(near)).map((q) => q.z.toFixed(2))).size >= 3;
  });
  const steps = candidates.map((c) => c.p), ribs = [];
  for (const p of steps) {
    const rib = G.difference(G.buffer(p, -S.stair_rib_inset_mm, mitre), wallClear);
    for (const q of G.parts(rib)) if (q.getArea() > 1.0 && (!S.rib_min_width_mm || G.widerThan(q, S.rib_min_width_mm))) ribs.push(q);
  }
  const stairs = G.parts(G.unionAll(ribs));
  const stairArea = steps.length ? G.buffer(G.unionAll(steps), 0.5) : G.gf.createPolygon();

  // --- Rooms
  const edits = extras.rooms || {};
  const gap = S.tile_gap_mm;
  const rooms = [];
  for (const rm of plan.spaces) {
    const a = edits[rm.id] || {};
    if (a.off) continue;
    const name = a.name ?? rm.name ?? "";
    const rt = a.type ? S.room_types.find((t) => t.type === a.type) || roomType(name, S) : roomType(name, S);
    if (rt.type === "none") continue;
    rooms.push({ id: rm.id, name, type: rt.type, texture: rt.texture, braille: a.braille, geom: cropped(mm(rm.geom)), source: "ifc" });
  }
  // rooms without IfcSpace derived from the walls (door gaps up to door_m are closed for separation)
  // storey without spaces in the IFC: derive rooms automatically (empty name -> braille number)
  const derived = [...(extras.derived || [])];
  // (spaces without geometry: only the area outside the existing spaces)
  if (plan.withoutSpaces && extras.autoRooms !== false) {
    const free = plan.spaces.length ? G.difference(plan.area, G.unionAll(plan.spaces.map((s) => s.geom))) : plan.area;
    derived.push({ name: "", area: G.toJSON(free), door_m: 0.9, auto: true });
  }
  // boundary = walls and windows (facade). Building outline = boundary morphologically closed (gaps up
  // to 3 m, e.g. entrances) with holes filled; cells only inside, otherwise areas appear outside the facade
  const boundary = derived.length ? G.unionAll([wall, windows]) : null;
  const outline = boundary ? G.unionAll(G.parts(G.buffer(G.buffer(boundary, 1.5 * k), -1.5 * k)).map((p) =>
    G.gf.createPolygon(G.gf.createLinearRing(p.getExteriorRing().getCoordinates())))) : null;
  for (const dv of derived) {
    const A = G.intersection(mm(G.fromJSON(dv.area)), outline);
    const t = ((dv.door_m ?? 0.9) * k) / 2 + 0.01;
    const inside = G.difference(A, boundary);
    for (const c of G.parts(G.difference(A, G.buffer(boundary, t, mitre)))) {
      const cell = G.intersection(G.buffer(c, t, mitre), inside);
      // at least 1 m wide: narrow corridors (as wide as a door) stay free
      if (cell.getArea() >= (dv.min_mm2 ?? 150) && G.widerThan(cell, (dv.min_width_m ?? 1.0) * k)) {
        const rt = dv.type ? S.room_types.find((x) => x.type === dv.type) || roomType(dv.name, S) : roomType(dv.name, S);
        rooms.push({ id: `derived-${rooms.length}`, name: dv.name || "", type: rt.type, texture: rt.texture, geom: cell, source: "derived" });
      }
    }
  }
  // guide paths (from the PDF or drawn): keep the strips so that the grooves follow each strip
  //   {area}: area (e.g. from the PDF);  {line, width_m}: drawn, one strip per segment
  const strips = [];
  for (const l of extras.guidePaths || []) {
    if (l.area) strips.push(cropped(mm(G.fromJSON(l.area))));
    const pts = l.line || [];
    const b = (l.width_m ?? 1.2) / 2;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      const L = Math.hypot(x2 - x1, y2 - y1);
      if (L < 1e-6) continue;
      // extended by half the width at bends so that the strips join without gaps
      const ux = (x2 - x1) / L, uy = (y2 - y1) / L, nx = -uy * b, ny = ux * b;
      const v0 = i > 0 ? b : 0, v1 = i + 2 < pts.length ? b : 0;
      const a = [x1 - ux * v0, y1 - uy * v0], e = [x2 + ux * v1, y2 + uy * v1];
      strips.push(cropped(mm(G.polygon([[a[0] + nx, a[1] + ny], [e[0] + nx, e[1] + ny], [e[0] - nx, e[1] - ny], [a[0] - nx, a[1] - ny]]))));
    }
  }
  for (let i = strips.length - 1; i >= 0; i--) if (strips[i].isEmpty()) strips.splice(i, 1);
  const guide = G.unionAll(strips);

  const blocked = G.unionAll([G.buffer(wall, gap, mitre), G.buffer(windows, gap, mitre), G.buffer(stairArea, gap)]);
  const rOpen = (S.tile_opening_mm || 0.6) / 2;
  const smooth = (g) => G.morphOpen(g, rOpen);
  const usable = (q) => q.getArea() > S.tile_min_area_mm2 && G.widerThan(q, 2.0);
  const raw = [];
  let occupied = G.gf.createPolygon();
  for (const rm of rooms.sort((a, b) => a.geom.getArea() - b.geom.getArea())) {
    let p = rm.geom, texture = rm.texture, name = rm.name;
    if (!guide.isEmpty() && p.intersects(guide)) {
      if (rm.type === "circulation") {
        // corridor with guide path: the guide path takes precedence, the rest stays a smooth corridor tile
        p = G.difference(p, G.buffer(guide, gap, mitre));
        texture = "smooth";
      } else if (G.difference(p, guide).getArea() > 0.5 * p.getArea()) {
        // guide path crosses the room: the guide path takes precedence (unless it covers most of the room)
        p = G.difference(p, G.buffer(guide, gap, mitre));
      }
    }
    const g = smooth(G.difference(G.difference(p, blocked), G.buffer(occupied, gap)));
    occupied = G.union(occupied, p); // occupy only the area used (without guide path)
    // corridor remainders next to a guide path: narrow strips (< 1 m) are not meaningfully tactile
    const remainder = texture !== rm.texture && rm.type === "circulation";
    for (const q of G.parts(g)) if (usable(q) && (!remainder || G.widerThan(q, k))) raw.push({ ...rm, name, texture, geom: q, area_m2: +(rm.geom.getArea() / (k * k)).toFixed(2), strips: texture === "longitudinal" ? [q] : null });
  }
  if (!guide.isEmpty()) {
    for (const q of G.parts(smooth(G.difference(G.difference(guide, blocked), G.buffer(occupied, gap))))) {
      if (usable(q)) raw.push({ id: null, name: names.guidePath, type: "circulation", texture: "longitudinal", geom: q, area_m2: null, strips: strips.filter((s) => s.intersects(q)), guidePath: true });
    }
  }

  // --- Plate size and shift: origin at the lower left, title strip at the bottom
  const all = G.unionAll([wall, windows, ...stairs, ...raw.map((f) => f.geom)]);
  if (all.isEmpty()) throw new Error("The storey has no content");
  const [bx0, by0, bx1, by1] = G.bounds(all);
  const margin = S.margin_mm, oy = margin + S.title_strip_mm;
  const dx = margin - bx0, dy = oy - by0;
  const T = (g) => G.translate(g, dx, dy);
  const W = bx1 - bx0 + 2 * margin, H = by1 - by0 + margin + oy;

  // --- Braille
  const B = S.braille;
  const dims = { dot: B.dot_spacing_mm, cell: B.cell_spacing_mm, d: B.dot_diameter_mm };
  const table = braille.table(S.braille_table || braille.DEFAULT_TABLE);
  const tableLetters = new Set(braille.letters(table));
  const brailleIssues = []; // labels the table cannot write: {name, text, character}
  function place(texts, geo) {
    const inner = G.buffer(geo, -B.edge_mm, mitre);
    if (inner.isEmpty()) return null;
    const [x0, y0, x1, y1] = G.bounds(inner);
    const [mx, my] = G.interiorPoint(inner);
    for (const text of texts) {
      if (!braille.representable(text, table)) continue;
      const [b, h] = braille.size(text, dims, table);
      if (b > x1 - x0 || h > y1 - y0) continue;
      const cands = [[mx, my]];
      for (let x = x0 + b / 2; x <= x1 - b / 2; x += 1.5) for (let y = y0 + h / 2; y <= y1 - h / 2; y += 1.5) cands.push([x, y]);
      cands.sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my));
      for (const [cx, cy] of cands) {
        const box = G.rect(cx - b / 2, cy - h / 2, cx + b / 2, cy + h / 2);
        if (inner.contains(box)) return { text, pts: braille.dots(text, [cx, cy], dims, table), box };
      }
    }
    return null;
  }
  const brailleTexts = (rm, nr) => {
    if (rm.braille) {
      const own = [].concat(rm.braille);
      for (const text of own) {
        const character = braille.unrepresentable(text, table);
        if (character) brailleIssues.push({ name: rm.name, text, character });
      }
      return own;
    }
    if (!rm.name) return [String(nr)];
    const word = rm.name.split(/\s+/)[0];
    // abbreviation list, case-insensitive ("CORRIDOR" = "Corridor")
    const lookup = (n) => S.abbreviations[n] || Object.entries(S.abbreviations).find(([key]) => key.toLowerCase() === n.toLowerCase())?.[1];
    const t = lookup(rm.name) || lookup(word);
    if (t && t.some((x) => braille.representable(x, table))) return t;
    // letters of the word (digits and punctuation dropped): whole word, otherwise its first 6 or 4
    // letters (not shorter: single letter groups are ambiguous). Forms with a letter the table
    // cannot write are left out and reported (never print a word with a letter dropped); when no
    // form is left, the room number is used.
    const letters = [...word.toLowerCase()].filter((ch) => /\p{L}/u.test(ch)).join("");
    if (!letters) return [String(nr)];
    const forms = [...new Set([letters, letters.slice(0, 6), letters.slice(0, 4)])];
    const ok = forms.filter((f) => [...f].every((ch) => tableLetters.has(ch)));
    if (ok.length < forms.length) brailleIssues.push({ name: rm.name, text: letters, character: [...letters].find((ch) => !tableLetters.has(ch)), shortened: !!ok.length });
    return ok.length ? ok : [String(nr)];
  };

  // --- Textures
  function dotTexture(geo, free) {
    const rr = S.dot_diameter_mm / 2;
    const inner = G.buffer(geo, -(rr + S.texture_margin_mm));
    if (inner.isEmpty()) return [];
    const s = S.dot_pitch_mm;
    const [x0, y0, x1, y1] = G.bounds(inner);
    const pts = [];
    let j = 0;
    for (let y = y0; y <= y1 + 1e-6; y += (s * Math.sqrt(3)) / 2, j++) {
      for (let x = x0 + (j % 2 ? s / 2 : 0); x <= x1 + 1e-6; x += s) {
        if (G.contains(inner, x, y) && !G.circle(x, y, rr).intersects(free)) pts.push([+x.toFixed(3), +y.toFixed(3)]);
      }
    }
    return pts;
  }
  function grooveTexture(geo, angle, free) {
    const inner = G.difference(G.buffer(geo, -S.texture_margin_mm, mitre), free);
    if (inner.isEmpty()) return [];
    const [cx, cy] = G.centroid(inner);
    const [x0, y0, x1, y1] = G.bounds(inner);
    const L = 2 * Math.max(x1 - x0, y1 - y0) + 10;
    const s = S.groove_pitch_mm, b = S.groove_width_mm;
    const out = [];
    const n = Math.floor(L / s) + 1;
    for (let i = -n; i <= n; i++) {
      let st = G.rect(-L, i * s - b / 2, L, i * s + b / 2);
      st = G.rotate(G.translate(st, cx, cy), angle, cx, cy);
      for (const q of G.parts(G.intersection(st, inner))) if (q.getArea() > 0.8) out.push(q);
    }
    return out;
  }
  const direction = (g) => {
    const c = G.minRectangle(g);
    const [a, b] = [[c[0], c[1]], [c[1], c[2]]].sort((u, v) => Math.hypot(v[1][0] - v[0][0], v[1][1] - v[0][1]) - Math.hypot(u[1][0] - u[0][0], u[1][1] - u[0][1]))[0];
    return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
  };

  // --- Finish tiles (numbered from the top left)
  const tiles = [], legend = [], withoutBraille = [];
  let nr = 0;
  raw.sort((a, b) => {
    const [ax, ay] = G.centroid(a.geom), [bx, by] = G.centroid(b.geom);
    return Math.round(by / 20) - Math.round(ay / 20) || ax - bx;
  });
  for (const f of raw) {
    const g = T(f.geom);
    const tile = { id: f.id, name: f.name || names.room(nr + 1), type: f.type, texture: f.texture, area_m2: f.area_m2, geom: g,
      dots: [], grooves: [], braille: [], braille_text: null, guidePath: !!f.guidePath };
    let free = G.gf.createPolygon();
    if (!f.guidePath) {
      // textured rooms: the first abbreviation that still leaves room for at least 6 texture elements
      // (otherwise the one with the most), so that small bathrooms keep their dots
      const texts = brailleTexts(f, ++nr);
      let result = null;
      if (f.texture === "dots" || f.texture === "diagonal") {
        let best = null, n = -1;
        for (const t of texts) {
          const e = place([t], g);
          if (!e) continue;
          const fr = G.buffer(e.box, B.clearance_mm, mitre);
          const count = f.texture === "dots" ? dotTexture(g, fr).length : grooveTexture(g, 45, fr).length;
          if (count >= 6) { best = e; break; }
          if (count > n) { best = e; n = count; }
        }
        result = best;
      } else result = place(texts, g);
      if (result) {
        tile.braille_text = result.text;
        tile.braille = result.pts;
        free = G.buffer(result.box, B.clearance_mm, mitre);
        legend.push({ text: result.text, name: f.name, area_m2: f.area_m2 });
      } else withoutBraille.push({ name: f.name, area_m2: f.area_m2 });
    }
    if (f.texture === "dots") tile.dots = dotTexture(g, free);
    else if (f.texture === "diagonal") tile.grooves = grooveTexture(g, 45, free);
    else if (f.texture === "longitudinal") {
      let rest = g;
      for (const s of (f.strips || [f.geom]).map(T).sort((a, b) => b.getArea() - a.getArea())) {
        const piece = G.intersection(rest, s);
        rest = G.difference(rest, s);
        if (piece.getArea() > 1.0) tile.grooves.push(...grooveTexture(piece, direction(s), free));
      }
    }
    tiles.push(tile);
  }

  // --- Title, chamfer
  let title = [];
  if (S.title) {
    const character = braille.unrepresentable(S.title, table);
    if (character) brailleIssues.push({ name: null, text: S.title, character, title: true });
    else {
      const [b] = braille.size(S.title, dims, table);
      title = braille.dots(S.title, [margin + 3 + b / 2, oy / 2], dims, table);
    }
  }
  const c = S.chamfer_mm;
  const chamfer = c > 0 ? G.polygon([[-1, H + 1], [-1, H - c], [c, H + 1]]) : G.gf.createPolygon();

  // --- Checks
  const wallT = T(wall);
  const thin = G.parts(G.difference(wallT, G.morphOpen(wallT, S.min_wall_width_mm / 2 - 0.01))).filter((g) => g.getArea() > 0.5);
  if (thin.length) warnings.push(warning("walls.thin", { count: thin.length, min_mm: S.min_wall_width_mm }));
  if (plan.skipped && plan.skipped.length) warnings.push(warning("elements.skipped", { count: plan.skipped.length, ids: plan.skipped.slice(0, 5) }));
  if (withoutBraille.length) warnings.push(warning("braille.too_small", { count: withoutBraille.length, tiles: withoutBraille }));

  return {
    name: plan.name, scale: S.scale, plate: [+W.toFixed(3), +H.toFixed(3)],
    walls: G.parts(wallT), windows: G.parts(T(windows)), stairs: stairs.map(T), tiles, title, chamfer,
    legend, warnings, brailleIssues,
    brailleTable: { id: table.meta.id, reviewStatus: table.meta.reviewStatus },
    // plan metres -> model mm (for interface tools): x' = k*x + dx
    mapping: { k, dx, dy },
  };
}
