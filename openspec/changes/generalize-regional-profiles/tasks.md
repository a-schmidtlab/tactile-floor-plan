# Tasks: Generalize regional profiles

## 1. Braille

- [x] 1.1 Define the braille table shape (JSON schema in `app/profiles/schemas/braille-table.schema.json`) and refactor the engine to longest-match transcription driven by table data; verify `de-basic` output is unchanged on a list of 500 generated labels plus all abbreviations (compared with the previous engine) and golden files
- [x] 1.2 Add `en-ueb-g1` table with tests for letters, numbers, mixed text, spaces and unrepresentable characters; verify against the examples of The Rules of Unified English Braille, Third Edition 2024 (ICEB) that use only supported signs (27 examples of sections 5.11 and 6, section cited per example). A larger reference list from published material remains for the braille review (see design, Open Questions)
- [x] 1.3 Move abbreviations into language data (`app/profiles/abbreviations/`); make them editable in step 4 and stored as project overrides; verify the "custom abbreviation" scenario in E2E
- [x] 1.4 Add dimension presets with cited sources (`din-32976`, `ada-2010` from the 2010 ADA Standards Table 703.3.1, `nls-800` from NLS Specification 800 as published by BANA); verify each preset has edition and clause recorded and a unit test of label width
- [x] 1.5 Show review status at braille title, room step and legend; verify the "pending review" scenario
- [x] 1.6 Write `docs/braille.md` (tables, review process, adding a table, dimension presets with sources, limits); verify the shipped tables pass schema validation in the tests that the document refers to

## 2. Room-type rules

- [x] 2.1 Split the ported room rules into `app/profiles/room-types/{de,en,nl,no,sv}.json` with schema; verify the Germany profile order reproduces golden files
- [x] 2.2 Add rule-set selection, ordering, own rules, import/export in step 4 (under "Advanced"); verify the invalid-import scenario and override persistence in E2E

## 3. Classification rules

- [x] 3.1 Move DIN 276 and keyword rules into `app/profiles/classification/*.json` with schema; verify golden files unchanged
- [x] 3.2 Read `IfcRelAssociatesClassification` (system, identification) in the IFC reader and evaluate classification-reference rules before layer rules; add a synthetic fixture with Uniclass references (`uniclass-proxies.ifc`, test-only rule set); verify the "Uniclass reference" scenario
- [x] 3.3 Add `nl-sfb` (layer codes) and `nl-sfb-classification` (classification references) sets, validated on the Dutch public model; verify element counts per category in a test
- [x] 3.4 Add the classification report to step 1 (counts by rule source, unmatched and ignored layers) and the choice of rule sets with re-reading of the model; verify the "unknown office layers" scenario on a synthetic fixture (`unknown-layers.ifc`)

## 4. Printers

- [x] 4.1 Create `app/profiles/printers.json` with sourced entries (current presets plus common Prusa, Bambu, Creality, Elegoo, Anycubic models; only sizes that a manufacturer page states) and schema; verify every entry has a source URL
- [x] 4.2 Load presets in step 6, keep custom printer with margin, add single-material printing notes; verify printer scenarios in E2E

## 5. Settings profiles

- [x] 5.1 Implement profile model, overrides, built-in "Germany" and "International – English UEB", project format 1.1 with legacy read as Germany; verify override and legacy scenarios
- [x] 5.2 Add the profile selector in step 2 next to the braille title (first-start choice by interface language), save/export/import of user profiles; verify "share with a colleague" round trip in E2E
- [x] 5.3 Extend scale presets; verify 1:96 computes and tiling uses the new size
- [x] 5.4 Write `docs/profiles.md` (concepts, built-in profiles, schemas, contributing a profile, printer or rule set) and update `docs/tactile-design.md` (design rules and their rationale, per-type textures, dimensions and how to change them); verify all schema links resolve and examples validate

## 6. Integration check

- [x] 6.1 Run golden comparison with "Germany" and a full E2E run on all fixtures in both interface languages (English starts with "International – English UEB"); verify zero golden differences other than the documented label fix and zero console errors
