# Proposal: Publish the first release

## Why

People who asked for the tool are architects, orientation and mobility trainers, schools and makers, most of whom will not clone a repository. They need a file they can download and double-click, or a page they can open, with clear documentation and the assurance that their client's building model never leaves their computer.

## What Changes

- Port the single-file build (`werkzeuge/buendeln.mjs` → `tools/build.mjs`) producing `dist/tactile-floor-plan.html` with all modules, worker, WASM, language files, profiles, license and notices embedded.
- Publish the build as a **GitHub Release** asset with SHA-256 checksum, and as a **hosted version on GitHub Pages** that behaves exactly like the file.
- Enforce and test **offline privacy**: no network requests after the page has loaded, no analytics, no external fonts or CDNs; a strict Content-Security-Policy.
- Versioning with SemVer; version shown in the app and in exported files' metadata; `CHANGELOG.md` per release.
- Complete the English documentation set: full `README.md`, `docs/printing.md`, `docs/ifc-export-guide.md` (how to export good IFC files from common BIM tools), `docs/troubleshooting.md` (FAQ), `docs/index.md` (map of all docs).
- Release workflow on tag push: tests, build, E2E against the built file, checksums, release notes from the changelog, Pages deployment.

## Capabilities

### New Capabilities

- `app-distribution`: single-file build, hosted version, release assets, versioning, supported browsers.
- `offline-privacy`: local-only processing, no network after load, no tracking, CSP.

### Modified Capabilities

None.

## Out of scope

- Desktop wrappers (Electron, Tauri), app stores, PWA installation.
- Telemetry of any kind, including opt-in.
- Translations of the documentation (English only; the UI is English and German).

## Impact

- New workflows `.github/workflows/release.yml` and Pages configuration.
- `dist/` stays git-ignored; built files exist only as release assets and on Pages.
- First public version `v1.0.0` once all five changes are complete.
