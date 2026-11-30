// Preview of the tactile model as SVG (top view, model mm, y up).
// Shown in the interface and written as a file by test and report tools.
import * as G from "./geometry.js";

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Path data of a (multi)polygon with mirrored y (SVG: y down). */
export function pathData(g, H) {
  let d = "";
  for (const p of G.parts(g)) {
    const ring = (cs) => "M" + cs.slice(0, -1).map((c) => `${c.x.toFixed(2)},${(H - c.y).toFixed(2)}`).join("L") + "Z";
    d += ring(p.getExteriorRing().getCoordinates());
    for (let i = 0; i < p.getNumInteriorRing(); i++) d += ring(p.getInteriorRingN(i).getCoordinates());
  }
  return d;
}

export const DEFAULT_LABELS = {
  tileTitle: (nr, tile) => `${nr} ${tile.name}${tile.area_m2 ? ` (${tile.area_m2} m²)` : ""}${tile.braille_text ? ` – braille "${tile.braille_text}"` : ""}`,
  plate: (nr) => `Plate ${nr}`,
};

/**
 * @param m        result of buildTactileModel()
 * @param S        settings (colours, dimensions)
 * @param options  {plates: from tiling.plates(), layers: {tiles, textures, braille, numbers}, className, scale, labels}
 */
export function renderSvg(m, S, options = {}) {
  const [W, H] = m.plate;
  const layers = { tiles: true, textures: true, braille: true, numbers: false, ...options.layers };
  const labels = { ...DEFAULT_LABELS, ...options.labels };
  const C = S.colours;
  const out = [];
  const plate = G.difference(G.rect(0, 0, W, H), m.chamfer);
  out.push(`<path d="${pathData(plate, H)}" fill="#fbfbf8" stroke="#888" stroke-width="0.3"/>`);
  if (layers.tiles) {
    m.tiles.forEach((f, i) => {
      out.push(`<path class="tile" data-nr="${i}" d="${pathData(f.geom, H)}" fill="${C[f.type] || C.living}" fill-opacity="0.75" stroke="#555" stroke-width="0.15" fill-rule="evenodd"><title>${esc(labels.tileTitle(i + 1, f))}</title></path>`);
      if (layers.textures) {
        for (const r of f.grooves) out.push(`<path d="${pathData(r, H)}" fill="#000" fill-opacity="0.35"/>`);
        for (const [x, y] of f.dots) out.push(`<circle cx="${x.toFixed(2)}" cy="${(H - y).toFixed(2)}" r="${S.dot_diameter_mm / 2}" fill="#000" fill-opacity="0.35"/>`);
      }
      if (layers.braille) for (const [x, y] of f.braille) out.push(`<circle cx="${x.toFixed(2)}" cy="${(H - y).toFixed(2)}" r="${S.braille.dot_diameter_mm / 2}" fill="#c00"/>`);
      if (layers.numbers) {
        const [x, y] = G.interiorPoint(f.geom);
        out.push(`<text x="${x.toFixed(1)}" y="${(H - y).toFixed(1)}" font-size="3" text-anchor="middle" fill="#222">${i + 1}</text>`);
      }
    });
  }
  for (const t of m.stairs) out.push(`<path d="${pathData(t, H)}" fill="#a0662a"/>`);
  for (const f of m.windows) out.push(`<path d="${pathData(f, H)}" fill="#6fa8dc" fill-rule="evenodd"/>`);
  for (const w of m.walls) out.push(`<path d="${pathData(w, H)}" fill="#222" fill-rule="evenodd"/>`);
  if (layers.braille) for (const [x, y] of m.title) out.push(`<circle cx="${x}" cy="${(H - y).toFixed(2)}" r="${S.braille.dot_diameter_mm / 2}" fill="#c00"/>`);
  for (const [i, p] of (options.plates || []).entries()) {
    out.push(`<path d="${pathData(p.area, H)}" fill="none" stroke="${p.fits ? "#0a0" : "#e00"}" stroke-width="0.6" stroke-dasharray="3 2"/>`);
    const [x, y] = G.interiorPoint(G.intersection(p.area, G.rect(0, 0, W, H)));
    out.push(`<text x="${x.toFixed(1)}" y="${(H - y).toFixed(1)}" font-size="8" fill="${p.fits ? "#080" : "#c00"}" text-anchor="middle" opacity="0.7">${esc(labels.plate(i + 1))}</text>`);
  }
  const pad = 5;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="${options.className || ""}" viewBox="${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}" width="${(W + 2 * pad) * (options.scale || 1)}mm" height="${(H + 2 * pad) * (options.scale || 1)}mm">\n${out.join("\n")}\n</svg>`;
}
