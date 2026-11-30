#!/usr/bin/env node
// Single-file build: writes dist/tactile-floor-plan.html (the whole app in one HTML file that runs
// from disk without a server and without network) and dist/tactile-floor-plan.html.sha256.
//
//   node tools/build.mjs [--out dist]
//
// Layout of the file: the interface and the worker are classic script bundles (esbuild, IIFE),
// gzip-compressed and Base64-embedded, as is the web-ifc WebAssembly. A small start script checks
// the browser, unpacks them with DecompressionStream, starts the worker from a blob URL and runs the
// interface. Language files, profiles, license and notices are part of the bundles.
//
// Reproducible: no timestamps except SOURCE_DATE_EPOCH (default: time of the last commit); two
// builds of the same commit are byte-identical (checked in CI). The Content-Security-Policy allows
// only the start script (by hash), blob: and data: URLs – no external origin.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import * as esbuild from "esbuild";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP = path.join(ROOT, "app");
const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : fallback; };
const OUT = path.resolve(ROOT, arg("--out", "dist"));
export const HOSTED_URL = "https://a-schmidtlab.github.io/tactile-floor-plan/";
export const FILE_NAME = "tactile-floor-plan.html";

const pkg = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8"));
const epoch = Number(process.env.SOURCE_DATE_EPOCH || (() => {
  try { return execFileSync("git", ["log", "-1", "--format=%ct"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch (e) { return "0"; }
})());
const date = new Date(epoch * 1000).toISOString().slice(0, 10);

const common = {
  bundle: true, format: "iife", minify: true, write: false, target: "es2022", logLevel: "warning", charset: "utf8",
  legalComments: "none",
  // import.meta.url is only used on the development paths (files next to the page)
  define: { "import.meta.url": JSON.stringify("file:///tactile-floor-plan/js/bundle.js") },
};
const [main, worker] = await Promise.all([
  esbuild.build({ ...common, entryPoints: [path.join(APP, "js/bundle-entry.js")] }),
  esbuild.build({ ...common, entryPoints: [path.join(APP, "js/worker.js")] }),
]);

const gz64 = (buf) => zlib.gzipSync(buf, { level: 9 }).toString("base64");
const data = {
  main: gz64(Buffer.from(main.outputFiles[0].contents)),
  worker: gz64(Buffer.from(worker.outputFiles[0].contents)),
  wasm: gz64(readFileSync(path.join(APP, "vendor/web-ifc.wasm"))),
};
const globals = {
  TFP_VERSION: pkg.version,
  TFP_LICENSES: { license: readFileSync(path.join(ROOT, "LICENSE"), "utf8"), notices: readFileSync(path.join(ROOT, "THIRD_PARTY_NOTICES.md"), "utf8") },
};

// Messages before the app has loaded (no language files yet): English and German.
const BOOT_TEXT = {
  en: {
    missing: "This browser cannot run Tactile Floor Plan: {features} missing. Please use a current Chrome, Edge, Firefox or Safari.",
    blocked: "This browser does not let the app start its background worker for files opened from disk. Please open the hosted version instead – your files are processed on your computer there too:",
    failed: "Tactile Floor Plan could not start: {error}. Please use a current Chrome, Edge, Firefox or Safari, or the hosted version:",
  },
  de: {
    missing: "Dieser Browser kann Tactile Floor Plan nicht ausführen: {features} fehlt. Bitte einen aktuellen Chrome, Edge, Firefox oder Safari verwenden.", // lang-ok: message of the start script
    blocked: "Dieser Browser erlaubt der App für Dateien von der Festplatte keinen Hintergrund-Worker. Bitte die gehostete Version öffnen – auch dort werden Ihre Dateien auf Ihrem Computer verarbeitet:", // lang-ok: message of the start script
    failed: "Tactile Floor Plan konnte nicht starten: {error}. Bitte einen aktuellen Chrome, Edge, Firefox oder Safari verwenden oder die gehostete Version:", // lang-ok: message of the start script
  },
};

// Start script: plain ES2017 so that old browsers can still show the message.
const start = `(function(){
var D=${JSON.stringify(data)},G=${JSON.stringify(globals)},T=${JSON.stringify(BOOT_TEXT)},U=${JSON.stringify(HOSTED_URL)};
var l=((navigator.languages&&navigator.languages[0])||navigator.language||"en").slice(0,2).toLowerCase(),t=T[l]||T.en;
function fail(text,link){var b=document.getElementById("bootError");b.textContent=text+" ";if(link){var a=document.createElement("a");a.href=U;a.textContent=U;b.appendChild(a);}b.hidden=false;document.body.dataset.boot="failed";}
var missing=[];
if(typeof WebAssembly!=="object")missing.push("WebAssembly");
if(typeof Worker!=="function")missing.push("Web Workers");
if(typeof DecompressionStream!=="function")missing.push("DecompressionStream");
if(typeof Blob!=="function"||!window.URL||!URL.createObjectURL)missing.push("Blob URLs");
if(missing.length)return fail(t.missing.replace("{features}",missing.join(", ")));
function raw(b64){var b=Uint8Array.from(atob(b64),function(c){return c.charCodeAt(0);});return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();}
function probe(){return new Promise(function(ok,no){var w;try{w=new Worker(URL.createObjectURL(new Blob(["postMessage(1)"],{type:"text/javascript"})));}catch(e){return no(e);}var to=setTimeout(function(){no(new Error("timeout"));},8000);w.onmessage=function(){clearTimeout(to);w.terminate();ok();};w.onerror=function(e){clearTimeout(to);no(e);};});}
probe().then(function(){return Promise.all([raw(D.main),raw(D.worker),raw(D.wasm)]);},function(){fail(t.blocked,true);throw null;}).then(function(r){
for(var k in G)globalThis[k]=G[k];
globalThis.TFP_WORKER_URL=URL.createObjectURL(new Blob([r[1]],{type:"text/javascript"}));
globalThis.TFP_WASM_BYTES=r[2];
var s=document.createElement("script");s.src=URL.createObjectURL(new Blob([r[0]],{type:"text/javascript"}));document.body.appendChild(s);
}).catch(function(e){if(e)fail(t.failed.replace("{error}",e&&e.message||String(e)),true);});
})();`;

const hash = createHash("sha256").update(start, "utf8").digest("base64");
const csp = [
  "default-src 'none'",
  `script-src 'sha256-${hash}' blob: 'wasm-unsafe-eval'`,
  "worker-src blob:",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data: blob:",
  "connect-src blob: data:",
  "base-uri 'none'",
  "form-action 'none'",
].join("; ");

const html = readFileSync(path.join(APP, "index.html"), "utf8");
const css = readFileSync(path.join(APP, "css/app.css"), "utf8");
const replace = (s, a, b) => { if (!s.includes(a)) throw new Error(`placeholder not found in index.html: ${a}`); return s.replace(a, () => b); };
let out = html;
out = replace(out, '<meta charset="utf-8">', `<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="${csp}">\n<meta name="generator" content="Tactile Floor Plan ${pkg.version} (${date}), ${HOSTED_URL}">`);
out = replace(out, '<link rel="stylesheet" href="css/app.css">', `<style>\n${css}\nbody[data-boot=failed]>:not(#bootError){display:none!important}
#bootError{margin:2rem;padding:1rem 1.25rem;border:2px solid #b3261e;border-radius:8px;font:16px/1.5 system-ui,sans-serif;max-width:40rem}</style>`);
out = replace(out, '<script type="module" src="js/main.js"></script>', `<div id="bootError" role="alert" hidden></div>\n<script>${start}</script>`);

mkdirSync(OUT, { recursive: true });
const file = path.join(OUT, FILE_NAME);
writeFileSync(file, out);
const sha = createHash("sha256").update(out, "utf8").digest("hex");
writeFileSync(`${file}.sha256`, `${sha}  ${FILE_NAME}\n`);
console.log(`${path.relative(ROOT, file)}: ${(Buffer.byteLength(out) / 1e6).toFixed(1)} MB, version ${pkg.version}, ${date}, sha256 ${sha}`);
