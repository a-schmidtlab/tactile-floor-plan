# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Public repository with MIT license, third-party notices and pinned, checksum-verified libraries in `app/vendor/` (web-ifc, JSTS, earcut, fflate, PDF.js).
- Repository check (`npm run check:repo`) enforcing the repository layout, model-file and size limits, single authorship, license and notice consistency.
- Contribution guidelines, security policy, code of conduct, issue and pull request templates, continuous integration.
- Specifications and change plans in `openspec/`.
- Calculation core in English (`app/js/core/`): IFC reading, floor plan section, tactile abstraction, print plates, meshes, 3MF/STL/IFC4/DXF export, legend, guide paths from PDF masks, project files, worker session. Behaviour is identical to the predecessor implementation, verified by the golden test on 12 public models (39 storeys).
- Structured warnings with codes instead of German sentences; English default names that the interface can translate.
- Project files `.tfp.json` with format version and IFC header hash; legacy `.tastmodell.json` files are converted.
- Synthetic test models (`tools/make-fixtures.mjs`), checksummed download of public test models (`tools/fetch-fixtures.mjs`), golden files, scenario tests, export validation with IfcOpenShell and ezdxf, English-only check.
- Documentation: methods, architecture, file formats, tested models, tactile design rules.
- Interface: the seven-step wizard in English (default) and German, switchable in the header; language files `app/i18n/`, translation guide.
- Drawing tools usable by keyboard (crosshair, Enter, Backspace) and by typing points; accessible names that contain the visible text (WCAG 2.5.3).
- About dialog with version, license and third-party notices.
- Browser test of the whole wizard in every language with axe-core audits in light and dark scheme (`npm run test:e2e`), run in CI.
- Documentation: user guide with screenshots, accessibility, translating.

### Changed

- Settings and colour scheme saved in the browser by the predecessor are taken over (copied, not removed).
- Export identifiers are English and independent of the interface language: DXF layers (`WALLS`, `TILES_WET`, …), IFC property set `TFP_TactileModel`, IFC layers `TFP …`.
- The default pattern for guide-path layers in PDFs is neutral (`guide|tactile|leitweg|leitlinie`).

### Known issues

- Plan orientation can be biased by up to about 0.1° by triangle diagonals of very thin wall layers.
- A plate cut exactly through the centre of a braille dot is not reported.
