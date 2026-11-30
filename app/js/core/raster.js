// Raster tools for registering a PDF drawing to the IFC floor plan:
// rasterise areas, 2D FFT, cross-correlation, decompose masks into strips.
import * as G from "./geometry.js";

/** Area (JSTS, metres) to a boolean raster (Uint8Array, row 0 = bottom) with cell size res. */
export function rasterize(g, x0, y0, nx, ny, res) {
  const m = new Uint8Array(nx * ny);
  for (const p of G.parts(g)) {
    const rings = [p.getExteriorRing()];
    for (let i = 0; i < p.getNumInteriorRing(); i++) rings.push(p.getInteriorRingN(i));
    const edges = [];
    for (const r of rings) {
      const cs = r.getCoordinates();
      for (let i = 0; i + 1 < cs.length; i++) edges.push([(cs[i].x - x0) / res, (cs[i].y - y0) / res, (cs[i + 1].x - x0) / res, (cs[i + 1].y - y0) / res]);
    }
    const [, py0, , py1] = G.bounds(p);
    const j0 = Math.max(0, Math.floor((py0 - y0) / res)), j1 = Math.min(ny - 1, Math.ceil((py1 - y0) / res));
    for (let j = j0; j <= j1; j++) {
      const y = j + 0.5, xs = [];
      for (const [ax, ay, bx, by] of edges) if ((ay <= y) !== (by <= y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const i0 = Math.max(0, Math.ceil(xs[k] - 0.5)), i1 = Math.min(nx - 1, Math.floor(xs[k + 1] - 0.5));
        for (let i = i0; i <= i1; i++) m[j * nx + i] = 1;
      }
    }
  }
  return m;
}

function fft1(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const w = ((inverse ? 2 : -2) * Math.PI) / len, wr = Math.cos(w), wi = Math.sin(w);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        [cr, ci] = [cr * wr - ci * wi, cr * wi + ci * wr];
      }
    }
  }
  if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}

/** 2D FFT in place (rows, then columns); nx and ny must be powers of two. */
function fft2(re, im, nx, ny, inverse) {
  const r = new Float64Array(nx), i_ = new Float64Array(nx);
  for (let y = 0; y < ny; y++) {
    r.set(re.subarray(y * nx, (y + 1) * nx)); i_.set(im.subarray(y * nx, (y + 1) * nx));
    fft1(r, i_, inverse);
    re.set(r, y * nx); im.set(i_, y * nx);
  }
  const c = new Float64Array(ny), ci = new Float64Array(ny);
  for (let x = 0; x < nx; x++) {
    for (let y = 0; y < ny; y++) { c[y] = re[y * nx + x]; ci[y] = im[y * nx + x]; }
    fft1(c, ci, inverse);
    for (let y = 0; y < ny; y++) { re[y * nx + x] = c[y]; im[y * nx + x] = ci[y]; }
  }
}
const powerOfTwo = (n) => 2 ** Math.ceil(Math.log2(n));

/**
 * Best shift of mask B within mask A (cross-correlation): A[x + d] ≈ B[x].
 * Masks are Uint8Array (row 0 = bottom) of sizes (anx, any) and (bnx, bny).
 * @returns {dx, dy, score}  score = correlation peak / number of set cells in B
 */
export function crossCorrelate(A, anx, any, B, bnx, bny) {
  const nx = powerOfTwo(anx + bnx), ny = powerOfTwo(any + bny);
  const ar = new Float64Array(nx * ny), ai = new Float64Array(nx * ny);
  const br = new Float64Array(nx * ny), bi = new Float64Array(nx * ny);
  for (let y = 0; y < any; y++) for (let x = 0; x < anx; x++) ar[y * nx + x] = A[y * anx + x];
  for (let y = 0; y < bny; y++) for (let x = 0; x < bnx; x++) br[y * nx + x] = B[y * bnx + x];
  fft2(ar, ai, nx, ny, false);
  fft2(br, bi, nx, ny, false);
  for (let k = 0; k < nx * ny; k++) {
    const r = ar[k] * br[k] + ai[k] * bi[k], i = ai[k] * br[k] - ar[k] * bi[k]; // A * conj(B)
    ar[k] = r; ai[k] = i;
  }
  fft2(ar, ai, nx, ny, true);
  let best = -Infinity, bx = 0, by = 0;
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) if (ar[y * nx + x] > best) { best = ar[y * nx + x]; bx = x; by = y; }
  if (bx > nx - bnx) bx -= nx;
  if (by > ny - bny) by -= ny;
  let sumB = 0;
  for (const v of B) sumB += v;
  return { dx: bx, dy: by, score: best / Math.max(1, sumB) };
}

/**
 * Decompose a mask into horizontal and vertical strips (per pixel the longer run wins).
 * @returns [{geom (pixel coordinates, y up), direction: 0 | 90}]
 */
export function strips(M, nx, ny) {
  const h = new Uint16Array(nx * ny), v = new Uint16Array(nx * ny);
  for (let y = 0; y < ny; y++) {
    let x = 0;
    while (x < nx) {
      if (!M[y * nx + x]) { x++; continue; }
      let e = x;
      while (e < nx && M[y * nx + e]) e++;
      for (let i = x; i < e; i++) h[y * nx + i] = e - x;
      x = e;
    }
  }
  for (let x = 0; x < nx; x++) {
    let y = 0;
    while (y < ny) {
      if (!M[y * nx + x]) { y++; continue; }
      let e = y;
      while (e < ny && M[e * nx + x]) e++;
      for (let i = y; i < e; i++) v[i * nx + x] = e - y;
      y = e;
    }
  }
  const out = [];
  for (const [direction, horizontal] of [[0, true], [90, false]]) {
    const rects = [];
    for (let y = 0; y < ny; y++) {
      let x = 0;
      while (x < nx) {
        const k = y * nx + x;
        const ok = M[k] && (horizontal ? h[k] >= v[k] : v[k] > h[k]);
        if (!ok) { x++; continue; }
        let e = x;
        while (e < nx && M[y * nx + e] && (horizontal ? h[y * nx + e] >= v[y * nx + e] : v[y * nx + e] > h[y * nx + e])) e++;
        rects.push(G.rect(x, y, e, y + 1));
        x = e;
      }
    }
    for (const p of G.parts(G.unionAll(rects))) out.push({ geom: p, direction });
  }
  return out;
}
