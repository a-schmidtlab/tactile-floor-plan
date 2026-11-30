# Tasks: Generalize regional profiles

## 1. Braille

- [ ] 1.1 Define the braille table shape (JSON schema in `docs/schemas/braille-table.schema.json`) and refactor the engine to longest-match transcription driven by table data; verify `de-basic` output is unchanged on the 500-word list and golden files
- [ ] 1.2 Add `en-ueb-g1` table with tests for letters, numbers, mixed text, spaces and unrepresentable characters; verify against a reference list of 200 transcriptions taken from published UEB material (source cited in the test)
- [ ] 1.3 Move abbreviations into table language data; make them editable in step 4 and stored as overrides; verify the "custom abbreviation" scenario in E2E
- [ ] 1.4 Add dimension presets with cited sources (`din-32976` plus presets researched from standard texts per design D2); verify each preset has edition and clause recorded and a unit test of label width
- [ ] 1.5 Show review status at braille title, room step and legend; verify the "pending review" scenario
- [ ] 1.6 Write `docs/braille.md` (tables, review process, adding a table, dimension presets with sources, limits); verify a test table added by following the document passes schema validation

## 2. Room-type rules

- [ ] 2.1 Split the ported room rules into `profiles/room-types/{de,en,nl,no,sv}.json` with schema; verify the Germany profile order reproduces golden files
- [ ] 2.2 Add rule-set selection, ordering, editing, import/export in step 4 (under "Advanced"); verify the invalid-import scenario and override persistence in E2E

## 3. Classification rules

- [ ] 3.1 Move DIN 276 and keyword rules into `profiles/classification/*.json` with schema; verify golden files unchanged
- [ ] 3.2 Read `IfcRelAssociatesClassification` (system, identification) in the IFC reader and evaluate classification-reference rules before layer rules; add a synthetic fixture with Uniclass references; verify the "Uniclass reference" scenario
- [ ] 3.3 Add `nl-sfb` set, validated on the Dutch public model; verify element counts per category in a test
- [ ] 3.4 Add the classification report to step 1 (counts by rule source, ignored layers); verify the "unknown office layers" scenario on a synthetic fixture

## 4. Printers

- [ ] 4.1 Create `profiles/printers.json` with sourced entries (current presets plus common Prusa, Bambu, Creality, Elegoo, Anycubic models) and schema; verify every entry has a source URL
- [ ] 4.2 Load presets in step 6, keep custom printer, add single-material printing notes; verify printer scenarios in E2E

## 5. Settings profiles

- [ ] 5.1 Implement profile model, overrides, built-in "Germany" and "International – English UEB", project format 1.1 with legacy read as Germany; verify override and legacy scenarios
- [ ] 5.2 Add header profile selector, first-start choice shown in step 2, save/export/import of user profiles; verify "share with a colleague" round trip in E2E
- [ ] 5.3 Extend scale presets; verify 1:96 computes and tiling uses the new size
- [ ] 5.4 Write `docs/profiles.md` (concepts, built-in profiles, schemas, contributing a profile, printer or rule set) and `docs/tactile-design.md` (design rules and their rationale, per-type textures, dimensions and how to change them); verify all schema links resolve and examples validate

## 6. Integration check

- [ ] 6.1 Run golden comparison with "Germany" and a full E2E run with "International – English UEB" on all fixtures; verify zero golden differences and zero console errors
