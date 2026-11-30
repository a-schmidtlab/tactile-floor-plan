// Shared helpers for the Node tests.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { publicModel } from "../tools/fetch-fixtures.mjs";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const GOLDEN_DIR = path.join(ROOT, "fixtures", "golden");
export const SYNTHETIC_DIR = path.join(ROOT, "fixtures", "synthetic");

let webIfc = null;
/** web-ifc for Node (same version as the vendored browser build). */
export async function loadWebIfc() {
  webIfc ??= await import(path.join(ROOT, "node_modules/web-ifc/web-ifc-api-node.js"));
  return webIfc;
}

/** Reads an IFC file with the app's reader, silencing web-ifc's console output. options: see readIfc(). */
export async function readModel(file, options = {}) {
  const { readIfc } = await import("../app/js/core/ifc-reader.js");
  const W = await loadWebIfc();
  const log = console.log;
  console.log = (...a) => { if (!String(a[0]).includes("WEB-IFC")) log(...a); };
  try {
    return await readIfc(W, new Uint8Array(readFileSync(file)), () => {}, null, options);
  } finally {
    console.log = log;
  }
}

/** Path of a public model or null with a skip reason (models are downloaded by tools/fetch-fixtures.mjs). */
export function publicModelOrSkip(file) {
  const p = publicModel(file);
  return p ? { path: p } : { skip: `${file} not available – run "node tools/fetch-fixtures.mjs" to download the public test models` };
}
