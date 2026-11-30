# Design: Generalize regional profiles

## Context

After `port-core-pipeline`:
- `core/braille/index.js` (engine) and `core/braille/de-basic.js` (table) are already separated.
- `core/settings.js` holds model dimensions, `profiles/room-types/default.json` holds the mixed-language room rules and abbreviations as ported.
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
A table is a JS module exporting data (not code): `meta` (id, name, language tag, standard reference, review status, reviewer, date), `letters`, `signs` (multi-character groups, longest match first), `numbers` (indicator and digit mapping), `capitals` (`ignore` | `indicator`), `punctuation`, `abbreviations` (word → ordered list of shorter forms). The engine performs longest-match transcription, number mode, and reports unrepresentable characters. JS modules rather than JSON so that the single-file build and the worker load them without fetch; a JSON schema documents the shape and a test validates each table.

**Shipped tables:**
- `de-basic`: current table (letters, ä ö ü ß, groups sch ch au eu ei ie äu st, number sign), capitals ignored. Review status: "pending review".
- `en-ueb-g1`: UEB uncontracted: letters, numeric indicator (dots 3456) with a–j digits, capitals ignored for labels (documented choice), no contractions. Review status: "pending review".

**Alternative rejected:** liblouis via WebAssembly — broad coverage, but LGPL-2.1 adds licensing duties for the single-file build, adds ~2 MB, and its many tables would be "available" without review. Revisit later as an optional add-on.

### D2 Dimension presets
Presets are data with a source citation: `din-32976` (current values: dot Ø 1.5, dot spacing 2.5, cell spacing 6.0 mm), and further presets for signage and embossed paper (e.g. ADA/ICC A117.1 signage, Marburg Medium, BANA/Library of Congress). Values for presets other than DIN 32976 are taken from the standard texts during implementation and recorded with edition and clause; no value is written from memory. The minimum printable dot height and diameter stay a model setting.

### D3 Room-type rule sets
Schema: `{id, language, rules: [{type, patterns: [...], texture?}]}`, word-start matching as today, first match wins within the evaluation order: rule sets are concatenated in the order the user lists them; inside a set, order is preserved ("living kitchen" before "kitchen"). The fixed type vocabulary is `wet`, `kitchen`, `circulation`, `living`, `service`, `none`; each type maps to a texture and colour defined in the settings profile. The current mixed list is split into `de`, `en`, `nl`, `no`, `sv` files; the "Germany" profile activates them in an order that reproduces today's matching.

### D4 Classification rule sets
Schema: `{id, name, source: "layer" | "classification", rules: [{match: {pattern | code | prefix}, category}]}`. Evaluation order stays: IFC class → classification references (new) → layer rule sets → inheritance → layer keywords. Classification references are read from `IfcRelAssociatesClassification` (system name + identification). Shipped sets: `din-276` (layer codes, current behavior), `nl-sfb` (layer and classification codes for walls, stairs, windows), `keywords-<lang>`. Uniclass and OmniClass sets are added only after testing against at least one public model that uses them. The default profile omits the classification-reference step, so golden files are unchanged; it is enabled in new profiles after validation on the public models.

### D5 Printer presets
`profiles/printers.json`: `{id, vendor, model, bed_mm: [w, d], usable_margin_mm, multi_material: none|toolchanger|ams|mmu, notes}`. Values are taken from manufacturer data sheets with a URL per entry. The UI keeps "custom" with values stored in `localStorage`.

### D6 Settings profiles and overrides
A settings profile references other profiles by id plus inline dimension values: `{id, name, braille_table, braille_dimensions, room_type_sets: [...], classification_sets: [...], printer, scale, dimensions: {...}, type_styles: {type: {texture, colour}}}`. Project files store the profile id and only the user's overrides, so improving a built-in profile reaches existing projects unless overridden. Profiles are exported/imported as `.tfp-profile.json` and validated against the schema; unknown ids produce a clear error.

### D7 Choosing a profile on first start
First start picks the profile by UI language (`de` → Germany, else International – English UEB) and shows it prominently in step 2 next to the braille title, because braille correctness is the most critical regional choice.

## Risks / Trade-offs

- [Users rely on an unreviewed braille table] → Review status shown at the braille title and in step 4; legend and README repeat the warning; tables get "reviewed" only with a named reviewer in `meta`.
- [Rule set order changes matching silently] → Golden test with the Germany profile; per-set unit tests with ambiguous names ("living kitchen", "entrance hall").
- [Printer data becomes outdated] → Each entry has a source URL; issue template "printer request".
- [Too many options overwhelm users] → Profiles bundle everything; individual sets are under an "Advanced" disclosure.

## Migration Plan

Introduce data files and engine changes behind the default "Germany" profile first (golden files unchanged), then add `en-ueb-g1`, NL-SfB and the English profile, then the UI. Project files of format 1.0 are read as "Germany" profile without overrides.

## Open Questions

- Which external braille readers review `de-basic` and `en-ueb-g1` before the first release; the review status is recorded in table metadata and does not change the specs.
