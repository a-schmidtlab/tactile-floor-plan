# Third-party notices

Tactile Floor Plan is licensed under the [MIT License](LICENSE). It bundles the following third-party libraries, unmodified, in `app/vendor/` and in the single-file build. Each library remains under its own license. The full license texts are in `app/vendor/` (paths below) and are shown in the app under **About / Licenses**.

The files in `app/vendor/` are produced by `tools/vendor.mjs` from the npm packages pinned in `package.json`. Their SHA-256 checksums are recorded in `app/vendor/CHECKSUMS` and verified by `npm run check:repo`.

## Bundled components

| Component | npm package | Version | License | Source | License text |
|---|---|---|---|---|---|
| web-ifc | web-ifc | 0.0.78 | MPL-2.0 | https://github.com/ThatOpen/engine_web-ifc | `app/vendor/web-ifc.LICENSE.md` |
| JSTS | jsts | 2.12.1 | EDL-1.0 OR EPL-1.0 (EDL-1.0 elected) | https://github.com/bjornharrtell/jsts | `app/vendor/jsts.LICENSE_EDLv1.txt`, `app/vendor/jsts.LICENSE_EPLv1.txt` |
| earcut | earcut | 3.2.4 | ISC | https://github.com/mapbox/earcut | `app/vendor/earcut.LICENSE` |
| fflate | fflate | 0.8.2 | MIT | https://github.com/101arrowz/fflate | `app/vendor/fflate.LICENSE` |
| PDF.js | pdfjs-dist | 6.4.299 | Apache-2.0 | https://github.com/mozilla/pdf.js | `app/vendor/pdfjs.LICENSE` |

## Notes per component

### web-ifc (MPL-2.0)

The Mozilla Public License 2.0 is a file-level copyleft license. The files `web-ifc-api.js` and `web-ifc.wasm` are distributed exactly as published in the npm package `web-ifc@0.0.78`. Their source code is available at https://github.com/ThatOpen/engine_web-ifc. Any modification of these files would have to be published under MPL-2.0; this project does not modify them.

### JSTS (EDL-1.0 or EPL-1.0)

JSTS is dual-licensed. This project uses it under the **Eclipse Distribution License 1.0** (a BSD-3-Clause-style license). The text of the Eclipse Public License 1.0 is included as well for completeness. The npm package does not contain the license files; they were taken from the JSTS repository at tag `2.12.1`.

`jsts.mjs` is the unmodified file `dist/jsts.min.js` with one comment line added before it and one line after it (`export default globalThis.jsts;`) so that it can be loaded as an ES module.

Copyright (c) 2007, Eclipse Foundation, Inc. and its licensors. All rights reserved.

### earcut (ISC)

Copyright (c) 2026, Mapbox.

### fflate (MIT)

Copyright (c) 2023 Arjun Barrett.

### PDF.js (Apache-2.0)

Copyright Mozilla Foundation and contributors. The `pdfjs-dist` package contains no `NOTICE` file.

## Development tools (not distributed)

The following packages are used only for testing and building and are not part of the app or the single-file build: `esbuild` (MIT), `puppeteer-core` (Apache-2.0), `@puppeteer/browsers` (Apache-2.0), `axe-core` (MPL-2.0, accessibility checks in the browser tests).

## Reference material quoted in tests and documentation

- **The Rules of Unified English Braille, Third Edition 2024**, © 2024 International Council on English Braille, licensed under CC BY-NC-ND 2.5 Australia. `tests/core/profiles.test.mjs` quotes 27 short examples (print text and braille) from sections 5.11 and 6 with their section numbers, to check the table `en-ueb-g1`; the rules themselves are not distributed. Source: https://iceb.org
- **Braille dimensions** of the 2010 ADA Standards for Accessible Design (U.S. Access Board) and of NLS Specification 800 as published by BANA are recorded as numbers with their source in `app/js/core/braille/presets.js` and `docs/braille.md`.
- **Printer bed sizes** in `app/profiles/printers.json` are taken from the manufacturers' pages named in each entry.
