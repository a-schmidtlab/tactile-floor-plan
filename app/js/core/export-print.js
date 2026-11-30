// Export for printing: 3MF (one object with parts and colours, for Bambu Studio, OrcaSlicer and
// PrusaSlicer) and binary STL.
import { zipSync, strToU8 } from "../../vendor/fflate.mjs";

export const APP_NAME = "Tactile Floor Plan";

const xmlEscape = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);

/** Binary STL of one mesh. */
export function stl(mesh) {
  const t = mesh.idx.length / 3;
  const buf = new ArrayBuffer(84 + 50 * t);
  const dv = new DataView(buf);
  const header = `${APP_NAME}: ${mesh.name}`.slice(0, 79);
  for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
  dv.setUint32(80, t, true);
  let o = 84;
  const p = mesh.pos;
  for (let i = 0; i < mesh.idx.length; i += 3) {
    const [a, b, c] = [mesh.idx[i] * 3, mesh.idx[i + 1] * 3, mesh.idx[i + 2] * 3];
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0];
    const l = Math.hypot(nx, ny, nz) || 1;
    for (const w of [nx / l, ny / l, nz / l, p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]]) {
      dv.setFloat32(o, w, true);
      o += 4;
    }
    o += 2;
  }
  return new Uint8Array(buf);
}

/**
 * 3MF with one object made of several parts (components) and one colour per part.
 * @param meshes  [Mesh]
 * @param name    object name (e.g. "Level 2 plate 1")
 * @param options {version, lang}  app version and language tag written into the metadata
 */
export function build3mf(meshes, name, { version = "", lang = "en-US" } = {}) {
  const colours = [...new Set(meshes.map((n) => n.colour))];
  const z = [];
  z.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  z.push(`<model unit="millimeter" xml:lang="${xmlEscape(lang)}" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">`);
  z.push(`<metadata name="Title">${xmlEscape(name)}</metadata>`);
  z.push(`<metadata name="Application">${xmlEscape(`${APP_NAME}${version ? ` ${version}` : ""}`)}</metadata>`);
  z.push(`<resources>`);
  z.push(`<basematerials id="1">${colours.map((f, i) => `<base name="Colour ${i + 1}" displaycolor="${f.toUpperCase()}FF"/>`).join("")}</basematerials>`);
  meshes.forEach((n, i) => {
    const id = i + 2;
    z.push(`<object id="${id}" name="${xmlEscape(n.name)}" type="model" pid="1" pindex="${colours.indexOf(n.colour)}"><mesh><vertices>`);
    const p = n.pos;
    const v = [];
    for (let k = 0; k < p.length; k += 3) v.push(`<vertex x="${+p[k].toFixed(4)}" y="${+p[k + 1].toFixed(4)}" z="${+p[k + 2].toFixed(4)}"/>`);
    z.push(v.join(""));
    z.push(`</vertices><triangles>`);
    const t = [];
    for (let k = 0; k < n.idx.length; k += 3) t.push(`<triangle v1="${n.idx[k]}" v2="${n.idx[k + 1]}" v3="${n.idx[k + 2]}"/>`);
    z.push(t.join(""));
    z.push(`</triangles></mesh></object>`);
  });
  const main = meshes.length + 2;
  z.push(`<object id="${main}" name="${xmlEscape(name)}" type="model"><components>${meshes.map((_, i) => `<component objectid="${i + 2}"/>`).join("")}</components></object>`);
  z.push(`</resources>`);
  z.push(`<build><item objectid="${main}"/></build>`);
  z.push(`</model>`);
  return zipSync({
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),
    "3D/3dmodel.model": strToU8(z.join("\n")),
  }, { level: 6 });
}

/** All parts as STL files in one ZIP archive. */
export function stlZip(meshes, prefix) {
  const files = {};
  meshes.forEach((n, i) => {
    const file = `${prefix} ${String(i).padStart(2, "0")} ${n.name}`.replace(/[\\/:*?"<>|]/g, "_") + ".stl";
    files[file] = stl(n);
  });
  return zipSync(files, { level: 6 });
}
