// Polygon tools built on JSTS (the JavaScript port of the JTS Topology Suite).
// Geometries are JSTS objects; coordinates are metres (plan) or millimetres (model).
//
// IFC models often contain nearly coincident edges, tiny overlaps and invalid solids. Every set
// operation therefore falls back in stages: repaired inputs, coarser precision grids, a tiny
// buffer, and finally part-by-part processing (see docs/methods.md, "Robustness").
import jsts from "../../vendor/jsts.mjs";

const gf = new jsts.geom.GeometryFactory();
const C = (x, y) => new jsts.geom.Coordinate(x, y);
const empty = () => gf.createPolygon();

export { jsts, gf };

/** Polygon from ring coordinates [[x, y], …] and holes. */
export function polygon(outer, holes = []) {
  const ring = (pts) => {
    const cs = pts.map(([x, y]) => C(x, y));
    if (!cs[0].equals2D(cs[cs.length - 1])) cs.push(C(pts[0][0], pts[0][1]));
    return gf.createLinearRing(cs);
  };
  if (outer.length < 3) return empty();
  return gf.createPolygon(ring(outer), holes.filter((h) => h.length >= 3).map(ring));
}

export const rect = (x0, y0, x1, y1) => polygon([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
export const point = (x, y) => gf.createPoint(C(x, y));
export const circle = (x, y, r, segments = 8) => point(x, y).buffer(r, segments);
export const line = (pts) => gf.createLineString(pts.map(([x, y]) => C(x, y)));
export const emptyPolygon = empty;

/** Polygons of an areal geometry as a flat list. */
export function parts(g) {
  if (!g || g.isEmpty()) return [];
  const out = [];
  for (let i = 0; i < g.getNumGeometries(); i++) {
    const p = g.getGeometryN(i);
    if (p.getGeometryType() === "Polygon" && !p.isEmpty()) out.push(p);
    else if (p.getGeometryType() === "MultiPolygon" || p.getGeometryType() === "GeometryCollection") out.push(...parts(p));
  }
  return out;
}

/** Keep only the areal part (drops lines and points produced by overlays). */
export const areal = (g) => unionAll(parts(g));

/** Robust union of a list of geometries. */
export function unionAll(list) {
  const gs = list.filter((g) => g && !g.isEmpty());
  if (!gs.length) return empty();
  const unary = (items) => jsts.operation.union.UnaryUnionOp.union(gf.createGeometryCollection(items));
  try {
    return unary(gs);
  } catch (e) {
    try {
      return unary(gs.map(repair));
    } catch (e2) {
      // rounding noise: snap to a 1e-5 grid and try again
      try {
        return unary(gs.map((g) => repair(reducePrecision(g, 1e-5))));
      } catch (e3) {
        // last stage: one by one with the robust pairwise operation
        return gs.reduce((a, g) => union(a, g), empty());
      }
    }
  }
}

/** Repair invalid polygons (zero buffer). */
export const repair = (g) => (g.isValid() ? g : g.buffer(0));

// Set operations with staged fallbacks (TopologyException)
const robust = (op) => (a, b) => {
  if (!a || a.isEmpty()) return op === "inter" || op === "diff" ? empty() : b || empty();
  if (!b || b.isEmpty()) return op === "inter" ? empty() : a;
  const method = { inter: "intersection", diff: "difference", union: "union", xor: "symDifference" }[op];
  try {
    return areal(a[method](b));
  } catch (e) {
    try {
      return areal(repair(a)[method](repair(b)));
    } catch (e2) {
      // nearly coincident edges: progressively coarser grids (up to 1 mm for metres)
      for (const r of [1e-6, 1e-5, 1e-4, 1e-3]) {
        try {
          return areal(reducePrecision(a, r)[method](reducePrecision(b, r)));
        } catch (e3) {
          /* next grid */
        }
      }
      // move edges apart by eps (1e-5 units, negligible)
      const eps = 1e-5;
      try {
        if (op === "inter") return areal(a.intersection(buffer(b, -eps)));
        if (op === "diff") return areal(a.difference(buffer(b, eps)));
        if (op === "union") return buffer(areal(buffer(a, eps).union(buffer(b, eps))), -eps);
        return union(difference(a, b), difference(b, a));
      } catch (e4) {
        return partwise(op, a, b, eps);
      }
    }
  }
};

/** Last stage: the operation part by part (small geometries are more stable in JSTS); pairs
 *  that still fail are retried with a buffer and otherwise skipped. */
function partwise(op, a, b, eps) {
  const attempt = (f, ...alternatives) => {
    for (const g of [f, ...alternatives]) {
      try { return g(); } catch (e) { /* next */ }
    }
    return null;
  };
  const A = parts(a), B = parts(b);
  if (op === "diff") {
    return unionAll(A.map((p) => {
      let r = p;
      for (const q of B) if (r.getEnvelopeInternal().intersects(q.getEnvelopeInternal())) {
        r = attempt(() => areal(r.difference(q)), () => areal(r.difference(q.buffer(eps)))) ?? r;
      }
      return r;
    }));
  }
  if (op === "inter") {
    const out = [];
    for (const p of A) for (const q of B) if (p.getEnvelopeInternal().intersects(q.getEnvelopeInternal())) {
      const s = attempt(() => areal(p.intersection(q)), () => areal(p.intersection(q.buffer(-eps))));
      if (s) out.push(s);
    }
    return unionAll(out);
  }
  // union or symmetric difference: step by step
  let r = op === "union" ? a : difference(a, b);
  for (const q of op === "union" ? B : parts(difference(b, a))) r = attempt(() => areal(r.union(q)), () => areal(r.union(q.buffer(eps)))) ?? r;
  return r;
}

export const intersection = robust("inter");
export const difference = robust("diff");
export const xor = robust("xor");
export const union = robust("union");

/** Buffer; mitre = sharp corners (mitre join, limit 5). */
export function buffer(g, d, mitre = false, segments = 4) {
  if (!g || g.isEmpty()) return empty();
  const bp = new jsts.operation.buffer.BufferParameters();
  bp.setQuadrantSegments(segments);
  if (mitre) {
    bp.setJoinStyle(jsts.operation.buffer.BufferParameters.JOIN_MITRE);
    bp.setMitreLimit(5);
  }
  return areal(jsts.operation.buffer.BufferOp.bufferOp(g, d, bp));
}

/** Snap to a precision grid (robust topology), e.g. 1e-4 m = 0.1 mm. */
export function reducePrecision(g, grid) {
  const pm = new jsts.geom.PrecisionModel(1 / grid);
  return jsts.precision.GeometryPrecisionReducer.reduce(g, pm);
}

export const simplify = (g, tolerance) => (g.isEmpty() ? g : jsts.simplify.TopologyPreservingSimplifier.simplify(g, tolerance));

/** Segments [[x1, y1, x2, y2], …] to areas by the even-odd rule. */
export function polygonize(segments) {
  if (!segments.length) return empty();
  const lines = segments.map(([a, b, c, d]) => gf.createLineString([C(a, b), C(c, d)]));
  let noded;
  try {
    noded = jsts.operation.union.UnaryUnionOp.union(gf.createMultiLineString(lines));
  } catch (e) {
    return empty();
  }
  const pz = new jsts.operation.polygonize.Polygonizer();
  pz.add(noded);
  // use only the outer rings of the faces: the polygonizer returns faces with holes,
  // the even-odd folding needs simple rings
  const faces = [...pz.getPolygons().toArray()]
    .map((p) => gf.createPolygon(gf.createLinearRing(p.getExteriorRing().getCoordinates())))
    .sort((p, q) => q.getArea() - p.getArea());
  let g = empty();
  for (const p of faces) g = xor(g, p);
  return g;
}

/** Affine transformations. */
export function rotate(g, degrees, ox = 0, oy = 0) {
  if (!degrees) return g;
  const t = jsts.geom.util.AffineTransformation.rotationInstance((degrees * Math.PI) / 180, ox, oy);
  return t.transform(g);
}
export function translate(g, dx, dy) {
  return jsts.geom.util.AffineTransformation.translationInstance(dx, dy).transform(g);
}
/** x' = a*x + b*y + c, y' = d*x + e*y + f */
export function affine(g, [a, b, c, d, e, f]) {
  return new jsts.geom.util.AffineTransformation(a, b, c, d, e, f).transform(g);
}

export const convexHull = (g) => g.convexHull();
export const interiorPoint = (g) => {
  const p = g.getInteriorPoint();
  return [p.getX(), p.getY()];
};
export const centroid = (g) => {
  const p = g.getCentroid();
  return [p.getX(), p.getY()];
};
export function bounds(g) {
  const e = g.getEnvelopeInternal();
  return [e.getMinX(), e.getMinY(), e.getMaxX(), e.getMaxY()];
}

/** Minimum-area enclosing (rotated) rectangle: its corner points. */
export function minRectangle(g) {
  const r = new jsts.algorithm.MinimumDiameter(g).getMinimumRectangle();
  return r.getCoordinates().map((c) => [c.x, c.y]);
}

/** Polygon -> {a: outer ring, l: holes} (without closing point), rounded. */
export function rings(p, decimals = 3) {
  const f = 10 ** decimals;
  const r = (ring) => ring.getCoordinates().slice(0, -1).map((c) => [Math.round(c.x * f) / f, Math.round(c.y * f) / f]);
  const l = [];
  for (let i = 0; i < p.getNumInteriorRing(); i++) l.push(r(p.getInteriorRingN(i)));
  return { a: r(p.getExteriorRing()), l };
}

/** Polygon/MultiPolygon <-> plain JSON (list of {a, l}) for worker messages and project files. */
export const toJSON = (g, decimals = 4) => parts(g).map((p) => rings(p, decimals));
export const fromJSON = (list) => unionAll((list || []).map((d) => polygon(d.a, d.l)));

/** Point in area, distance. */
export const contains = (g, x, y) => g.contains(point(x, y));
export const distance = (g, x, y) => g.distance(point(x, y));

/** The area is at least d wide somewhere (a negative buffer of d/2 is not empty). */
export const widerThan = (g, d) => !buffer(g, -d / 2).isEmpty();

/** Morphological opening (removes narrow protrusions). */
export const morphOpen = (g, r, mitre = true) => buffer(buffer(g, -r, mitre), r, mitre);
