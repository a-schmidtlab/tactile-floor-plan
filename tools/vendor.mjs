#!/usr/bin/env node
// Copies the pinned third-party libraries from node_modules into app/vendor/ and records
// their SHA-256 checksums in app/vendor/CHECKSUMS.
//
// All libraries are shipped as ES modules so that the same files run in the browser,
// in the Web Worker and in Node. Run after `npm ci`:
//
//   node tools/vendor.mjs
//
// The component list below is also the source of truth for tools/check-repo.mjs
// (which files must exist, which license belongs to which component).

import { createHash } from "node:crypto";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MODULES = path.join(ROOT, "node_modules");
const VENDOR = path.join(ROOT, "app", "vendor");

/**
 * Vendored components. `files` maps target file name (in app/vendor/) to its source:
 * a path relative to the package folder, `{ local }` for a file kept in this repository,
 * or `{ wrap }` for a UMD build that is wrapped into an ES module.
 */
export const COMPONENTS = [
  {
    name: "web-ifc",
    package: "web-ifc",
    license: "MPL-2.0",
    source: "https://github.com/ThatOpen/engine_web-ifc",
    files: {
      "web-ifc-api.js": "web-ifc-api.js",
      "web-ifc.wasm": "web-ifc.wasm",
      "web-ifc.LICENSE.md": "LICENSE.md",
    },
    licenseFiles: ["web-ifc.LICENSE.md"],
  },
  {
    name: "JSTS",
    package: "jsts",
    license: "EDL-1.0 OR EPL-1.0",
    elected: "EDL-1.0",
    source: "https://github.com/bjornharrtell/jsts",
    files: {
      "jsts.mjs": { wrap: "dist/jsts.min.js", global: "jsts" },
      // The npm package ships no license files; these are taken from the
      // upstream repository at the same tag and kept in tools/licenses/jsts/.
      "jsts.LICENSE_EDLv1.txt": { local: "tools/licenses/jsts/LICENSE_EDLv1.txt" },
      "jsts.LICENSE_EPLv1.txt": { local: "tools/licenses/jsts/LICENSE_EPLv1.txt" },
    },
    licenseFiles: ["jsts.LICENSE_EDLv1.txt", "jsts.LICENSE_EPLv1.txt"],
  },
  {
    name: "earcut",
    package: "earcut",
    license: "ISC",
    source: "https://github.com/mapbox/earcut",
    files: {
      "earcut.mjs": "src/earcut.js",
      "earcut.LICENSE": "LICENSE",
    },
    licenseFiles: ["earcut.LICENSE"],
  },
  {
    name: "fflate",
    package: "fflate",
    license: "MIT",
    source: "https://github.com/101arrowz/fflate",
    files: {
      "fflate.mjs": "esm/browser.js",
      "fflate.LICENSE": "LICENSE",
    },
    licenseFiles: ["fflate.LICENSE"],
  },
  {
    name: "PDF.js",
    package: "pdfjs-dist",
    license: "Apache-2.0",
    source: "https://github.com/mozilla/pdf.js",
    files: {
      "pdf.min.mjs": "build/pdf.min.mjs",
      "pdf.worker.min.mjs": "build/pdf.worker.min.mjs",
      "pdfjs.LICENSE": "LICENSE",
    },
    licenseFiles: ["pdfjs.LICENSE"],
  },
];

/** Version of an installed package. */
export function installedVersion(pkg, modules = MODULES) {
  return JSON.parse(readFileSync(path.join(modules, pkg, "package.json"), "utf8")).version;
}

export function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function vendor() {
  mkdirSync(VENDOR, { recursive: true });
  const sums = [];
  for (const c of COMPONENTS) {
    const pkgDir = path.join(MODULES, c.package);
    const version = installedVersion(c.package);
    for (const [target, src] of Object.entries(c.files)) {
      const out = path.join(VENDOR, target);
      if (typeof src === "string") {
        copyFileSync(path.join(pkgDir, src), out);
      } else if (src.local) {
        copyFileSync(path.join(ROOT, src.local), out);
      } else if (src.wrap) {
        // UMD build: evaluating it sets globalThis.<global>; re-export that as default.
        const body = readFileSync(path.join(pkgDir, src.wrap), "utf8");
        writeFileSync(out,
          `// ${c.package} ${version} (${c.license}), wrapped as an ES module by tools/vendor.mjs\n` +
          `${body}\nexport default globalThis.${src.global};\n`);
      }
      sums.push(`${sha256(readFileSync(out))}  ${target}`);
    }
    console.log(`${c.name} ${version}: ${Object.keys(c.files).length} files`);
  }
  sums.sort((a, b) => a.slice(66).localeCompare(b.slice(66)));
  writeFileSync(path.join(VENDOR, "CHECKSUMS"), sums.join("\n") + "\n");
  console.log(`app/vendor/CHECKSUMS: ${sums.length} entries`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) vendor();
