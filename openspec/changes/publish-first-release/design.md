# Design: Publish the first release

## Context

The private build (`werkzeuge/buendeln.mjs`) bundles the ES modules with esbuild, gzips and Base64-embeds WASM, worker and pdf.js worker, and produces a 2.2 MB HTML file that runs from `file://` in Chrome, Edge and Firefox. It was committed to the repository. The private README is German and refers to the client project.

## Goals / Non-Goals

**Goals:**
- One download, double-click, works offline on Windows, macOS, Linux.
- Hosted version for people who cannot download files (managed school laptops), with identical privacy guarantees.
- Documentation that lets a first-time user print a correct model without asking anyone.

**Non-Goals:**
- Automatic updates or update checks (would need network).
- Signing the HTML file (no practical mechanism); checksums instead.

## Decisions

### D1 Build output and reproducibility
`tools/build.mjs` writes `dist/tactile-floor-plan.html` and `dist/tactile-floor-plan.html.sha256`. Build inputs are pinned (`package-lock.json`, vendored files with checksums); `SOURCE_DATE_EPOCH` is honoured so that two builds of the same commit are byte-identical. CI builds twice and compares.

### D2 Hosted version = the same file
Pages serves the release's `tactile-floor-plan.html` as `index.html` plus nothing else. **Alternative rejected:** serving the unbundled `app/` folder — different loading paths would need separate testing.

### D3 Privacy enforcement
- A `<meta http-equiv="Content-Security-Policy">` with `default-src 'none'`; scripts, styles, workers, WASM and images only from `self`, `blob:` and `data:`; `connect-src` limited to `blob:` and `data:`; no external origins.
- No fonts, images or scripts from external origins; the About dialog links to the repository as a plain link only.
- E2E test records all network requests with the browser's request interception while running the full workflow: the only allowed requests are the initial document (Pages) and `blob:`/`data:` URLs.
- The `README` and the app's start screen state: "Your files are processed on this computer and never uploaded."

### D4 Versioning
SemVer. `package.json` version is the single source; the build injects it into the About dialog, IFC export (`IfcApplication` version), 3MF metadata and project files. Breaking changes to project-file format or export identifiers require a major version.

### D5 Release workflow
On tag `v*`: `check:repo` → unit and golden tests → build twice (reproducibility) → E2E against `file://` build in both languages → create release with HTML, checksum and notes from `CHANGELOG.md` → deploy Pages. Releases are created by the schmidtlab account's token; no bot co-authorship in commits.

### D6 Documentation set

| File | Audience | Content |
|---|---|---|
| `README.md` | everyone | what it does, picture of a printed model, download/open links, privacy statement, 5-minute quick start, features, supported inputs/outputs, limitations, braille review warning, docs map, license |
| `docs/user-guide.md` | users | the seven steps (from `port-guided-interface`) |
| `docs/tactile-design.md` | users, O&M trainers | design rules (from `generalize-regional-profiles`) |
| `docs/printing.md` | makers | slicer import (Bambu Studio, OrcaSlicer, PrusaSlicer), filament per part, layer height, first-layer tips for braille dots, assembling plates, single-material printers |
| `docs/ifc-export-guide.md` | architects | export settings for Archicad, Revit, Vectorworks, Allplan, BlenderBIM/Bonsai, FreeCAD: spaces, layers, classification, split elements, units; common pitfalls |
| `docs/troubleshooting.md` | everyone | FAQ: no storeys, walls missing, rooms missing, braille "too small", too many plates, PDF registration fails, browser issues |
| `docs/methods.md`, `docs/file-formats.md`, `docs/architecture.md`, `docs/profiles.md`, `docs/braille.md`, `docs/translating.md`, `docs/tested-models.md`, `docs/accessibility.md` | developers / advanced | from earlier changes |
| `docs/index.md` | everyone | map of all documents |

Images in docs are generated from synthetic fixtures or public models (screenshots from CI), never from private projects.

## Risks / Trade-offs

- [Browsers restrict `file://` workers or WASM in future versions] → E2E against `file://` in CI on current Chrome and Firefox; hosted version as fallback; documented in troubleshooting.
- [Users print unreviewed braille] → Warning in README, start screen, braille step and legend.
- [Pages URL suggests a cloud service] → Start screen and README state local processing; CSP and E2E network test make it verifiable.

## Migration Plan

1. Merge all earlier changes, update `CHANGELOG.md`, bump to `1.0.0`.
2. Push tag `v1.0.0`; the workflow publishes release and Pages.
3. Rollback: delete the release and redeploy Pages from the previous tag; the repository itself is unaffected.

## Open Questions

- Photo of a printed model for the README: taken from a print of a public test model (not a client building) once printed.
