# Design: Generalize regional profiles

## Context

After `port-core-pipeline`:
- `core/braille/index.js` (engine) and `core/braille/de-basic.js` (table) are already separated.
- `core/settings.js` holds model dimensions, `app/js/profiles/room-types-default.js` holds the mixed-language room rules and abbreviations as ported.
- `classifyElement` in `core/ifc-reader.js` contains DIN 276 codes and keywords in code.
- Printer presets live in `ui/plates.js`.

## Goals / Non-Goals

**Goals:**
- All regional assumptions in data files with a documented schema, validated on load.
- Default profile reproduces golden files bit for bit.
- A contributor can add a language or printer with a JSON file and a test, without touching the engine.

**Non-Goals:**
- Server-side profile sharing; profiles travel as files.
- Contracted braille (see proposal).

## Decisions

### D1 Braille table format
A table is a JS module exporting data (not code): `meta` (id, name, language tag, standard reference, review status, reviewer, date), `signs` (letters, punctuation and multi-character groups, longest match first), `numbers` (indicator, digit mapping, signs that stay in number mode, letter indicator after numbers, signs that end that mode), `capitals` (`ignore`). The engine performs longest-match transcription, number mode, and reports unrepresentable characters. Abbreviations (word → ordered list of shorter forms) are language data in `app/profiles/abbreviations/<language>.json`, so that a profile can combine lists (the Germany profile uses German and English names with the German table). JS modules rather than JSON so that the single-file build and the worker load them without fetch; a JSON schema documents the shape and a test validates each table.

**Shipped tables:**
- `de-basic`: current table (letters, ä ö ü ß, groups sch ch au eu ei ie äu st, number sign), capitals ignored. Review status: "pending review".
- `en-ueb-g1`: UEB uncontracted: letters, numeric indicator (dots 3456) with a–j digits, capitals ignored for labels (documented choice), no contractions. Review status: "pending review".

**Alternative rejected:** liblouis via WebAssembly — broad coverage, but LGPL-2.1 adds licensing duties for the single-file build, adds ~2 MB, and its many tables would be "available" without review. Revisit later as an optional add-on.

### D2 Dimension presets
Presets are data with a source citation: `din-32976` (current values: dot Ø 1.5, dot spacing 2.5, cell spacing 6.0 mm; the standard text is not freely available, so the preset is marked as not checked against it), `ada-2010` (2010 ADA Standards, 703.3.1, Table 703.3.1; ranges recorded, values chosen within them closest to DIN 32976) and `nls-800` (NLS Specification 800, 3.2, as published by BANA). Values were read from the published texts during implementation and recorded with edition and clause; no value is written from memory. ICC A117.1 and Marburg Medium were not added, because their texts were not available for checking. The printed dot height stays a model setting.

### D3 Room-type rule sets
Schema: `{id, language, rules: [{type, patterns: [...], texture?}]}`, word-start matching as today, first match wins within the evaluation order: rule sets are concatenated in the order the user lists them; inside a set, order is preserved ("living kitchen" before "kitchen"). The fixed type vocabulary is `wet`, `kitchen`, `circulation`, `living`, `service`, `none`; each type maps to a texture and colour defined in the settings profile. The current mixed list is split into `de`, `en`, `nl`, `no`, `sv` files; the "Germany" profile activates them in an order that reproduces today's matching.

### D4 Classification rule sets
Schema: `{id, name, source: "layer" | "classification" | "keyword", system?, codes?, rules: [{code | prefix | contains | pattern, category}]}`. Evaluation reproduces the ported behaviour exactly: space, window and door classes; stair class, then stair rules; ignored classes, then ignore rules; wall classes; the first wall, window or door rule; inheritance for parts; keywords (wall before stair before window). Within the rules, classification references come before layer rules. Wall classes come before wall/window/door rules so that a rule cannot turn an `IfcWall` into a window (found on the Dutch public model); for DIN 276 the result is the same as before. Classification references are read from `IfcRelAssociatesClassification` (system name + identification). Shipped sets: `din-276` (layer codes, current behavior), `nl-sfb` (four-digit layer codes) and `nl-sfb-classification` (classification references) for walls, stairs, doors and windows, `keywords-<lang>`. Uniclass and OmniClass sets are added only after testing against at least one public model that uses them. The Germany profile omits classification references, so golden files are unchanged; the international profile uses NL-SfB references, validated on `schependomlaan.ifc`.

### D5 Printer presets
`app/profiles/printers.json`: `{id, vendor, model, bed_mm: [w, d], usable_margin_mm, multi_material: none|optional|built-in|unknown, source: {url, checked, how}, notes}`. Bed sizes are taken from manufacturer pages with a URL per entry; where a page refused automated reading, a search-engine excerpt of that page was used and `source.how` says so; models without a verifiable manufacturer value are not listed. `usable_margin_mm` is the app's clearance per side (5 mm), not a manufacturer value. The UI keeps "custom" with values stored in `localStorage`.

### D6 Settings profiles and overrides
A settings profile references other profiles by id plus inline dimension values: `{id, name, braille_table, braille_dimensions, room_type_sets: [...], classification_sets: [...], printer, scale, dimensions: {...}, type_styles: {type: {texture, colour}}}`. Project files store the profile id and only the user's overrides, so improving a built-in profile reaches existing projects unless overridden. Profiles are exported/imported as `.tfp-profile.json` and validated against the schema; unknown ids produce a clear error.

### D7 Choosing a profile on first start
First start picks the profile by UI language (`de` → Germany, else International – English UEB) and shows it prominently in step 2 next to the braille title, because braille correctness is the most critical regional choice. The selector lives only there (not in the header), next to the review notice of the table.

## Risks / Trade-offs

- [Users rely on an unreviewed braille table] → Review status shown at the braille title and in step 4; legend and README repeat the warning; tables get "reviewed" only with a named reviewer in `meta`.
- [Rule set order changes matching silently] → Golden test with the Germany profile; per-set unit tests with ambiguous names ("living kitchen", "entrance hall").
- [Printer data becomes outdated] → Each entry has a source URL; issue template "printer request".
- [Too many options overwhelm users] → Profiles bundle everything; individual sets are under an "Advanced" disclosure.

## Migration Plan

Introduce data files and engine changes behind the default "Germany" profile first (golden files unchanged), then add `en-ueb-g1`, NL-SfB and the English profile, then the UI. Project files of format 1.0 are read as "Germany" profile without overrides.

## Open Questions

- Which external braille readers review `de-basic` and `en-ueb-g1` before the first release; the review status is recorded in table metadata and does not change the specs. The review should also supply a larger reference list of transcriptions than the 27 examples of the UEB rules used in the tests.
