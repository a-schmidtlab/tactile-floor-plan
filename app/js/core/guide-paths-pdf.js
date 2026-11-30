// Guide paths from a vector PDF of the storey (browser only: needs OffscreenCanvas).
// The PDF is rendered twice with PDF.js: all layers (walls dark) and only the selected guide-path
// layers. The worker then registers the wall raster to the IFC walls (guide-paths.js).
import * as pdfjs from "../../vendor/pdf.min.mjs";

// Single-file build: PDF.js uses the embedded worker module (globalThis.pdfjsWorker) on the main thread
if (!globalThis.pdfjsWorker) pdfjs.GlobalWorkerOptions.workerSrc = new URL("../../vendor/pdf.worker.min.mjs", import.meta.url).href;

export const RES_M = 0.05; // raster cell size 5 cm

/** Layer names that suggest guide paths (pre-selected, the user decides). */
export const GUIDE_PATH_PATTERN = /guide|tactile|leitweg|leitlinie/i;

export class PdfLayerError extends Error {
  constructor(layers) {
    super(`No guide-path layer selected or found (layers in the PDF: ${layers.slice(0, 8).join(", ")}${layers.length > 8 ? " …" : ""})`);
    this.code = "pdf.no_layer";
    this.params = { layers };
  }
}

// isEvalSupported: false – the single-file build forbids eval by its Content-Security-Policy
const open = (data) => pdfjs.getDocument({ data: new Uint8Array(data.slice(0)), isEvalSupported: false }).promise;
// PDF.js 6: the configuration is iterable ([id, group]); older versions: getGroups()
const groupsOf = (config) => (config[Symbol.iterator] ? [...config] : Object.entries(config.getGroups?.() || {}));

/** Layers (optional content groups) of the PDF: {pages, layers: [{name, suggested}]}. */
export async function pdfLayers(data, pattern = GUIDE_PATH_PATTERN) {
  const pdf = await open(data);
  const names = [...new Set(groupsOf(await pdf.getOptionalContentConfig()).map(([, g]) => g.name || ""))].filter(Boolean);
  return { pages: pdf.numPages, layers: names.map((name) => ({ name, suggested: pattern.test(name) })) };
}

/**
 * Renders the PDF into wall and guide-path masks and asks the worker to register them.
 * @param data       ArrayBuffer of the PDF
 * @param scale      drawing scale of the PDF (e.g. 100 for 1:100)
 * @param ask        (message, transfer) => Promise<worker answer>
 * @param selection  names of the guide-path layers (default: all matching the pattern)
 * @param pageNumber page of the PDF (default 1)
 */
export async function guidePathsFromPdf(data, scale, ask, selection = null, pageNumber = 1, pattern = GUIDE_PATH_PATTERN) {
  const pdf = await open(data);
  const page = await pdf.getPage(pageNumber);
  const config = await pdf.getOptionalContentConfig();
  const groups = groupsOf(config);
  const guideGroups = groups.filter(([, g]) => (selection ? selection.includes(g.name) : pattern.test(g.name || "")));
  if (!guideGroups.length) throw new PdfLayerError(groups.map(([, g]) => g.name));
  // 1 pt on paper = 0.3528 mm × scale in reality
  const factor = (0.0254 / 72) * scale / RES_M;
  const viewport = page.getViewport({ scale: factor });
  const w = Math.ceil(viewport.width), h = Math.ceil(viewport.height);

  async function render(visible) {
    for (const [id] of groups) config.setVisibility(id, visible(id));
    const c = new OffscreenCanvas(w, h);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
    await page.render({ canvasContext: ctx, canvas: c, viewport, optionalContentConfigPromise: Promise.resolve(config) }).promise;
    return ctx.getImageData(0, 0, w, h).data;
  }
  const all = await render(() => true);
  const guideIds = new Set(guideGroups.map(([id]) => id));
  const guideOnly = await render((id) => guideIds.has(id));
  // masks with row 0 = bottom (y up as in the plan)
  const wall = new Uint8Array(w * h), guide = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const k = ((h - 1 - j) * w + i) * 4, z = j * w + i;
    const [r, g, b] = [all[k], all[k + 1], all[k + 2]];
    if (0.3 * r + 0.59 * g + 0.11 * b < 110) wall[z] = 1;
    const [r2, g2, b2] = [guideOnly[k], guideOnly[k + 1], guideOnly[k + 2]];
    if (r2 + g2 + b2 < 3 * 245) guide[z] = 1;
  }
  return ask({ type: "pdfGuidePaths", wall, guide, w, h, res: RES_M, layers: guideGroups.map(([, g]) => g.name) }, [wall.buffer, guide.buffer]);
}
