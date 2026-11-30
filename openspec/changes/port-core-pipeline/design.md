# Design: Port the core pipeline

## Context

The private core is about 2,600 lines of plain ES modules that run unchanged in the browser, in a Web Worker and in Node. It is verified by:

- `schnitt.test.mjs`: JS section vs. a Python reference on the private client model (wall IoU 0.99–1.00),
- `modell.test.mjs`: full chain on the private model,
- `allgemein.test.mjs`: classification rules and two public models (FZK-Haus, a BlenderBIM model) including IFC4/DXF round trip,
- `testmodelle.mjs`: a report over 12 public models (40 storeys, all meshes closed, all plates fit).

Only the last two can run in public. The 12 public models come from the `ThatOpen/engine_web-ifc` test folder and from `buildingSMART/Certification-datasets`; their individual licenses are not uniformly stated.

## Goals / Non-Goals

**Goals:**
- English code that a new contributor can read without a dictionary.
- Proof that the port changed nothing: identical numbers on all public storeys.
- Tests that anyone can run with `npm test`, offline after the first fixture download.

**Non-Goals:**
- Performance work, algorithm improvements, new defaults.
- A TypeScript rewrite or a build step for development.

## Decisions

### D1 Freeze behavior before translating (golden files)
A script `tools/make-golden.mjs` is first run **inside the private repository against the German code** on all public models. Per storey it writes `fixtures/golden/<model>/<storey>.json` with:
- counts (spaces, tiles, braille labels, stair ribs, plates, puzzle joints, warnings by kind),
- areas in mm² rounded to 0.01 (walls, windows, stairs, each tile by number),
- base plate size, cut positions, plate sizes,
- per part: triangle count and a SHA-256 over sorted, rounded vertex coordinates,
- a list of warning codes (texts are not compared; they change language).

The English port must reproduce these exactly; tolerance 0.01 mm² for areas only where floating-point order of operations changed. The golden files contain only derived numbers, no model geometry, and are committed.

### D2 Module layout and naming

| Private file | Public file | Notes |
|---|---|---|
| `ifc.js` | `core/ifc-reader.js` | `kategorie` → `classifyElement` |
| `schnitt.js` | `core/section.js` | |
| `geo.js` | `core/geometry.js` | JSTS wrappers with fallback stages |
| `abstraktion.js` | `core/tactile-model.js` | |
| `braille.js` | `core/braille/index.js` + `core/braille/de-basic.js` | table split prepares `generalize-regional-profiles` |
| `mosaik.js` | `core/tiling.js` | "Mosaik" → plates/tiling |
| `netz.js` | `core/mesh.js` | |
| `export.js` | `core/export-print.js` | 3MF, STL |
| `export_cad.js` | `core/export-cad.js` | IFC4, DXF |
| `pdf_leitwege.js`, `raster.js` | `core/guide-paths-pdf.js`, `core/raster.js` | FFT registration |
| `parameter.js` | `core/settings.js` + `profiles/` | defaults and room-type data split |
| `worker.js` | `worker.js` | message types renamed, see D4 |

Glossary used everywhere (code, docs, UI): *Geschoss* → storey, *Raum* → space (IFC) / room (UI), *Fliese* → tile, *Leitweg* → guide path, *Druckplatte/Mosaik* → plate/tiling, *Nase* → puzzle joint, *Fuge* → gap, *Fase* → orientation chamfer, *Bestand* → raised zone, *Bodenhöhe* → floor level, *Schnitthöhe* → section height, *Brüstung/niedrige Wand* → low wall, *Noppen* → dots texture, *Längs-/Diagonalrillen* → longitudinal/diagonal grooves.

### D3 Translate in small, verified steps
One module per commit, leaf modules first (`geometry`, `braille`, `mesh`, `raster`, then `ifc-reader`, `section`, `tactile-model`, `tiling`, exports, worker). After each commit the golden comparison runs. A commit never mixes translation and behavior change.

### D4 Export identifiers
Technical identifiers become English and stay **independent of UI language** so that downstream tools can rely on them:
- DXF layers: `PLATE`, `WALLS`, `WINDOWS`, `STAIRS`, `TILES_WET`, `TILES_KITCHEN`, `TILES_CIRCULATION`, `TILES_LIVING`, `TILES_SERVICE`, `TEXTURE`, `BRAILLE`, `ROOM_NAMES`, `PLATES`.
- IFC property set `TFP_TactileModel` with `Room`, `Braille`, `Texture`, `Area_m2`; layers `TFP Plate and walls`, `TFP Tiles <type>`.
- Room type keys: `wet`, `kitchen`, `circulation`, `living`, `service`, `none`.
Human-readable names (3MF part names, IFC object names, legend text) follow the UI language.

### D5 Fixtures
- `tools/make-fixtures.mjs` writes small IFC4 and IFC2x3 STEP files from code: a two-room apartment with door, window, stair; a storey without `IfcSpace`; a millimetre-unit model; a model rotated by 30° with a survey-point offset; a model with an Archicad-style DIN 276 layer structure and split wall parts; a model with an aggregated curtain wall. They are tiny (< 50 kB), deterministic and committed under `fixtures/synthetic/`.
- `fixtures/public-models.json` lists URL, SHA-256, source, license note for each public model. `tools/fetch-fixtures.mjs` downloads into `fixtures/public/` (git-ignored); tests skip with a clear message when a file is missing. CI caches the folder by manifest hash.

### D6 Legacy project files
Project files of the private tool are recognized by their keys and converted (German setting keys → English keys, room-type values → new keys). Conversion is a pure function with its own tests.

## Risks / Trade-offs

- [Golden files hide a bug that already existed] → Accepted: parity first, fixes later as separate changes with updated golden files and changelog entry.
- [A public model disappears upstream] → Checksummed manifest; CI reports "fixture unavailable" separately from test failure; synthetic fixtures still cover all branches.
- [Unclear license of public models] → They are never redistributed, only downloaded by the user/CI from the original source; `docs/tested-models.md` links to sources.
- [Translation changes evaluation order and floating-point results] → One module per step with golden comparison; any difference is investigated before continuing.

## Migration Plan

1. In the private repo: add `make-golden.mjs`, generate golden files, copy them (numbers only) into the public repo.
2. Port modules in the order of D3; keep the private repo untouched otherwise.
3. Rollback: each step is a single commit and can be reverted.
