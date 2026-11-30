// Guide paths from a PDF drawing: register the PDF's wall raster to the IFC walls by
// cross-correlation (4 rotations, coarse 10 cm, fine 5 cm), then decompose the guide-path mask into
// strips and convert them to plan metres. Pure computation (runs in the worker and in Node);
// rendering the PDF to masks happens in guide-paths-pdf.js (browser).
//
// PDF cell = IFC cell + d  =>  p = R⁻¹(P − d·res + o)
import * as G from "./geometry.js";
import { rasterize, crossCorrelate, strips } from "./raster.js";

export const MIN_WALL_OVERLAP = 0.3;

export class RegistrationError extends Error {
  constructor(overlap) {
    super(`The PDF does not match the floor plan (wall overlap ${(100 * overlap).toFixed(0)} %). Check storey and scale.`);
    this.code = "pdf.no_match";
    this.params = { overlap_pct: +(100 * overlap).toFixed(0) };
  }
}

/**
 * @param plan  extractFloorPlan() result (walls in plan metres)
 * @param mask  {wall: Uint8Array, guide: Uint8Array, w, h, res}  masks with row 0 = bottom
 * @param progress  callback (messageKey, fraction, params)
 * @returns {guidePaths: [{area (JSON polygons), direction, source: "pdf"}], rotation, overlap}
 */
export function registerPdfGuidePaths(plan, mask, progress = () => {}) {
  const { res, w, h } = mask;
  const wallPlan = G.unionAll(plan.walls.map((d) => d.geom));
  // coarse: combine PDF mask cells 2×2
  const gw = Math.ceil(w / 2), gh = Math.ceil(h / 2);
  const coarse = new Uint8Array(gw * gh);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (mask.wall[j * w + i]) coarse[(j >> 1) * gw + (i >> 1)] = 1;
  let best = null;
  for (let k = 0; k < 4; k++) {
    const g = G.rotate(wallPlan, 90 * k);
    const [x0, y0, x1, y1] = G.bounds(g);
    const nx = Math.ceil((x1 - x0) / (2 * res)) + 1, ny = Math.ceil((y1 - y0) / (2 * res)) + 1;
    progress("progress.pdf.align", 0.2 + 0.15 * k, { rotation: 90 * k });
    const cc = crossCorrelate(coarse, gw, gh, rasterize(g, x0, y0, nx, ny, 2 * res), nx, ny);
    if (!best || cc.score > best.score) best = { ...cc, k, o: [x0, y0], g };
  }
  // fine: ±2 cells around the coarse position
  const [x0, y0, x1, y1] = G.bounds(best.g);
  const nx = Math.ceil((x1 - x0) / res) + 1, ny = Math.ceil((y1 - y0) / res) + 1;
  const fine = rasterize(best.g, x0, y0, nx, ny, res);
  let total = 0;
  for (const v of fine) total += v;
  let fb = { dx: 2 * best.dx, dy: 2 * best.dy, n: -1 };
  for (let ddy = -2; ddy <= 2; ddy++) for (let ddx = -2; ddx <= 2; ddx++) {
    const dx = 2 * best.dx + ddx, dy = 2 * best.dy + ddy;
    let n = 0;
    for (let y = 0; y < ny; y++) {
      const py = y + dy;
      if (py < 0 || py >= h) continue;
      for (let x = 0; x < nx; x++) {
        const px = x + dx;
        if (px >= 0 && px < w && fine[y * nx + x] && mask.wall[py * w + px]) n++;
      }
    }
    if (n > fb.n) fb = { dx, dy, n };
  }
  const overlap = fb.n / Math.max(1, total);
  if (overlap < MIN_WALL_OVERLAP) throw new RegistrationError(overlap);
  progress("progress.pdf.strips", 0.9);
  const toPlan = (g) => G.rotate(G.translate(G.affine(g, [res, 0, 0, 0, res, 0]), -fb.dx * res + x0, -fb.dy * res + y0), -90 * best.k);
  const guidePaths = [];
  for (const s of strips(mask.guide, w, h)) {
    const g = G.morphOpen(toPlan(s.geom), 0.15);
    for (const p of G.parts(g)) if (p.getArea() >= 1.0) guidePaths.push({ area: G.toJSON(p, 3), direction: s.direction, source: "pdf" });
  }
  return { guidePaths, rotation: 90 * best.k, overlap };
}
