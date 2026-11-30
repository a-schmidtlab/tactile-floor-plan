# Changelog

All notable changes to this project are documented in this file.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.9.0] – 2026-11-30

> **Beta.** First public version. The app is tested automatically on 12 public building models and in the browser, but not yet on every platform and printer, and **its braille tables have not yet been reviewed by braille readers**: have every label proof-read before a model is used. Please report what works and what does not – issues are welcome. Project and profile files of this version will be readable by later versions.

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
- Regional profiles: "Germany" (behaviour of the predecessor) and "International – English UEB", chosen on first start by interface language and shown in step 2; own profiles saved in the browser and exchanged as `.tfp-profile.json` files. Project files (format 1.1) store the profile id and the project's changes only.
- Braille table English UEB uncontracted (`en-ueb-g1`), checked against examples of The Rules of Unified English Braille 2024; braille tables are data with standard and review status; review notices at the braille title, in the room step and in the legend.
- Braille dimension presets with sources: DIN 32976, ADA 2010 (Table 703.3.1), NLS Specification 800.
- Room-type rule sets per language (de, en, nl, no, sv) and abbreviation lists per language as data files; rule sets can be switched, ordered, extended, imported and exported in step 4; own abbreviations.
- Element classification by rule sets: DIN 276 and NL-SfB layer codes, NL-SfB classification references (`IfcRelAssociatesClassification`), keywords in five languages; report in step 1 with the reason per category and the layers no rule matched; rule sets can be switched and imported.
- Printer presets with manufacturer sources (Bambu Lab, Prusa, Creality, Elegoo, Anycubic), margin and custom printer remembered in the browser; printing notes for printers without an automatic material system.
- Scale presets 1:50, 1:96, 1:100, 1:125, 1:192, 1:200; any whole number is accepted.
- JSON schemas for all data files (`app/profiles/schemas/`); imports report the line of an error.
- Documentation: braille, profiles and rule sets; tool `tools/update-golden.mjs` for reviewed golden updates.
- Single-file build (`npm run build`): the whole app in one HTML file that runs from disk and offline, reproducible (two builds are byte-identical), with SHA-256 checksum, a Content-Security-Policy that forbids every external origin, and a message for browsers that lack a required feature or block workers for files opened from disk.
- Hosted version on GitHub Pages (the same file) and a release workflow on version tags: checks, tests, double build, browser test against the built file from disk and hosted with the network switched off, release files, Pages.
- Browser test of the build: only the document, `blob:` and `data:` are requested during the whole workflow, only `tfp:` entries in local storage, no cookies, an injected external script is blocked.
- Documentation: full README, printing, IFC export guide, troubleshooting with every message of the app, documentation index, releasing.

### Changed

- Settings and colour scheme saved in the browser by the predecessor are taken over (copied, not removed).
- Export identifiers are English and independent of the interface language: DXF layers (`WALLS`, `TILES_WET`, …), IFC property set `TFP_TactileModel`, IFC layers `TFP …`.
- The default pattern for guide-path layers in PDFs is neutral (`guide|tactile|leitweg|leitlinie`).
- Automatic braille labels never drop a letter the braille table cannot write: "Lærerarbeid" was labelled "lrerarbeid", now a shorter form before that letter is used or the room number, and the room is marked in step 4. This changes labels in three storeys of the public test model `ISSUE_068_ARK_NUS_skolebygg.ifc`; the golden files were updated accordingly.
- The legend describes the textures of the active profile and names the braille table.

### Known issues

- Plan orientation can be biased by up to about 0.1° by triangle diagonals of very thin wall layers.
- A plate cut exactly through the centre of a braille dot is not reported.
- German Basisschrift: the letter sign before a letter a–j directly after a number is not written yet ("2a" is ambiguous). <!-- lang-ok -->

[Unreleased]: https://github.com/a-schmidtlab/tactile-floor-plan/compare/v0.9.0...HEAD
[0.9.0]: https://github.com/a-schmidtlab/tactile-floor-plan/releases/tag/v0.9.0
