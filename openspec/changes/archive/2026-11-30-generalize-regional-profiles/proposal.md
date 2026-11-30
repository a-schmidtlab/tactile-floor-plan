# Proposal: Generalize regional profiles

## Why

After the port, the tool still assumes a German context: German braille only, room-type keywords for five languages hard-coded in one file, layer rules based on the German DIN 276 cost groups, one printer as default. Users in other countries would get wrong or no braille and unclassified elements. Making these assumptions explicit, selectable and extendable is what turns the port into a universally usable tool.

## What Changes

- **Braille tables** become pluggable data: the engine reads a table (characters, multi-character signs, number rules, capital handling, metadata). Ship **German Basisschrift** (current behavior) and **English UEB uncontracted (grade 1)**. Each table states its standard, language and **review status**; unreviewed tables show a warning.
- **Braille dimension presets** (dot diameter, dot spacing, cell spacing, dot height) selectable independently of the table, each with its source.
- **Abbreviation lists** move from code into the braille table's language data and become editable.
- **Room-type rules**: one JSON rule set per language (de, en, nl, no, sv to start), several active at once, editable in step 4, importable/exportable.
- **Element classification rules**: layer rule sets as data (DIN 276 – Germany, NL-SfB – Netherlands, keyword sets per language) plus, new, **IFC classification references** (`IfcRelAssociatesClassification`, e.g. Uniclass, OmniClass, NL-SfB) as rule input. Default selection reproduces today's behavior.
- **Printer presets** as a data file (bed size, usable area, multi-material capability) with community-maintainable entries; custom printers saved locally.
- **Settings profiles**: a named bundle of braille table, dimension preset, room-type rule sets, classification rule sets, printer, scale and model dimensions; built-in regional profiles ("Germany", "International – English UEB") and user profiles saved/exported as JSON.
- More scale presets (1:50, 1:96, 1:100, 1:125, 1:192, 1:200) for metric and US practice; dimensions remain millimetres.

## Capabilities

### New Capabilities

- `braille-transcription`: braille tables, dimension presets, abbreviations, review status, representability checks.
- `room-type-rules`: language rule sets mapping room names to room types and textures, editing and exchange.
- `element-classification-rules`: layer and classification-reference rule sets for assigning element categories.
- `printer-profiles`: printer presets and custom beds used for tiling.
- `settings-profiles`: named bundles of all of the above plus model dimensions, built-in regional profiles, import/export.

### Modified Capabilities

None at spec level: `ifc-import`, `tactile-model` and `plate-tiling` already refer to "the active rule set / braille table / bed"; this change defines those.

## Out of scope

- Contracted braille (German Kurzschrift, UEB grade 2) and automatic translation via liblouis; contracted forms need expert review per language.
- Braille tables beyond German and English in this change; they are added later by pull request with a named reviewer.
- Imperial units for model dimensions.

## Impact

- New `app/profiles/` folder with JSON data files and schemas (braille tables stay modules in `app/js/core/braille/`); settings UI extended in steps 1, 2, 4 and 6, with the profile selector in step 2 next to the braille title.
- Project files store the profile and its overrides; format minor version increases.
- Golden files must stay identical with the "Germany" profile.
