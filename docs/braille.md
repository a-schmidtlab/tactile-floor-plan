# Braille

This document describes how the app writes braille labels: the braille tables, how a label is chosen, the dimension presets and their sources, the review process, and how to add a table. Settings profiles, which choose a table and a dimension preset, are described in [profiles.md](profiles.md).

> **Braille must be proof-read by a braille reader before a model is used.** None of the shipped tables has been reviewed yet; the app says so at the braille title, in the room step and in the legend.

## Tables

A braille table turns text into braille cells. Tables are data, not code: `app/js/core/braille/<id>.js` exports one object that follows the schema [`braille-table.schema.json`](../app/profiles/schemas/braille-table.schema.json). The engine (`app/js/core/braille/index.js`) does the rest.

| Table | Language | Standard | Review status |
|---|---|---|---|
| `de-basic` | German | Das System der deutschen Brailleschrift, Basisschrift (uncontracted) <!-- lang-ok --> | pending review |
| `en-ueb-g1` | English | The Rules of Unified English Braille, Third Edition 2024 (ICEB), uncontracted (grade 1) | pending review |

Both tables are uncontracted: every letter is written. Contracted braille (German Kurzschrift, UEB grade 2) is out of scope, because contractions need expert review per language. <!-- lang-ok -->

**Capital letters** are written in lower case in both tables. This is a choice of the app for short labels, not a rule of the standards; it is recorded in the table as `capitals: "ignore"`.

### How the engine transcribes

1. The text is converted to lower case (when the table ignores capitals).
2. From left to right, the longest matching sign of the table is taken: in German "sch" before "s", "ch" before "c". <!-- lang-ok -->
3. A digit starts number mode with the number indicator (dots 3456); the digits are written as the letters a–j. Signs listed in `numbers.inside` (in UEB the full stop and comma) keep number mode when a digit follows, so "4.2" is one number.
4. `numbers.letterIndicator`: in UEB the grade 1 indicator (dots 56) is written before a letter a–j that follows a digit, full stop or comma while the mode set by the number indicator lasts; a space or hyphen ends that mode (rules 6.5.1, 6.5.2 and 5.11.1). Example: "3b" → ⠼⠉⠰⠃, "3m" → ⠼⠉⠍.
5. A space is a blank cell.
6. A character without a sign makes the text **not representable**: the engine names the character, and the text is not printed.

### `de-basic`

Letters a–z, ä ö ü ß, the letter groups of the Basisschrift (sch, ch, au, eu, ei, ie, äu, st), the number indicator. <!-- lang-ok -->

Known gap: German braille writes the letter sign (dots 6) before a letter a–j that directly follows a number. The table does not do this yet, because the golden test requires identical labels to the predecessor; labels such as "2a" are therefore ambiguous. Avoid them or enter the braille text by hand.

### `en-ueb-g1`

Letters a–z (rules 1.1.2), numeric mode (section 6), the punctuation `, ; : . ! ? ' - / ( ) &` (section 7, symbols list of section 3 for `&`), the grade 1 indicator after numbers (6.5.2). No contractions. The tests compare the table with 27 examples of section 6 and 5.11 of the rules that use only these signs (`tests/core/profiles.test.mjs`).

Not covered: decimal numbers that start with a point (".7"), capital letter indicators, typeforms, other symbols.

## How a label is chosen

For every room tile the app tries, in this order:

1. The braille text entered by hand in step 4.
2. An **abbreviation list** for the room name or its first word, e.g. "Kitchen" → `kitchen`, `ki`. Abbreviations are language data (`app/profiles/abbreviations/<language>.json`); the profile chooses which lists apply, and your own abbreviations (step 4, "Advanced") are added to the project.
3. The first word of the room name, then its first 6 and 4 letters (shorter forms are not used: single letter groups are ambiguous). Digits and punctuation are dropped. **Forms that contain a letter the table cannot write are left out** and the room is marked in step 4: "Fellesområde" becomes "felles" with `de-basic`, because "å" is not in the table – never "fellesomrde".
4. The tile number, when nothing else is left.

In rooms with a texture, the app uses the longest text that still leaves room for at least six texture elements, so that a small bathroom stays recognisable as a bathroom. If no text fits, the tile has no label and the app warns (`braille.too_small`).

Wherever a braille text is entered or shown, the app shows it as Unicode braille (⠃⠁⠞⠓) so that sighted users can compare it with a reference.

## Dimensions

The table decides *which* dots; the dimension preset decides *where*: dot diameter, dot spacing inside a cell, cell spacing (`app/js/core/braille/presets.js`, schema [`braille-dimensions.schema.json`](../app/profiles/schemas/braille-dimensions.schema.json)). A label is `(cells − 1) × cell spacing + dot spacing + dot diameter` wide.

| Preset | Dot Ø | Dot spacing | Cell spacing | Source | Checked |
|---|---|---|---|---|---|
| `din-32976` | 1.5 mm | 2.5 mm | 6.0 mm | DIN 32976:2007-08, section 3.2 (dimension scheme) | no – values of the predecessor; the standard is not freely available |
| `ada-2010` | 1.5 mm | 2.5 mm | 6.1 mm | 2010 ADA Standards for Accessible Design, 703.3.1, Table 703.3.1 ([access-board.gov](https://www.access-board.gov/ada/chapter/ch07)) | yes |
| `nls-800` | 1.44 mm | 2.34 mm | 6.2 mm | NLS Specification 800 (February 2008), 3.2.2, 3.2.3.1, 3.2.3.2, as published by BANA ([brailleauthority.org](https://www.brailleauthority.org/node/63)) | yes |

**Ranges.** The ADA table gives ranges: dot base diameter 1.5–1.6 mm, dots in a cell 2.3–2.5 mm, corresponding dots in adjacent cells 6.1–7.6 mm, dot height 0.6–0.9 mm. The preset uses the dot spacing at the top and the cell spacing at the bottom of their ranges, which is closest to DIN 32976 and keeps labels short.

**Dot height** is not part of the preset: the printed height is the model setting "braille height" (default 0.7 mm, step 3), because what can be printed and felt depends on the printer and material. For reference, ADA 2010 gives 0.6–0.9 mm and NLS Specification 800 0.48 mm (embossed paper).

`nls-800` describes embossed paper. It is offered for comparison and for models that are read together with paper documents; for printed models a preset for signage is usually the better choice.

Every value can be overridden in a profile (`braille` object, see [profiles.md](profiles.md)).

## Review status

Each table records `reviewStatus` (`pending review` or `reviewed`), `reviewer` and `reviewDate` in its `meta` object. As long as the active table is not reviewed, the app shows a notice at the braille title (step 2), in the room step (step 4) and in the exported legend.

A table becomes `reviewed` only when a braille reader has checked it and is named in `meta.reviewer`. To review a table:

1. Export a legend of a test model with many labels, or run the tests and read the examples in `tests/core/profiles.test.mjs`.
2. Check every sign of the table against the standard.
3. Report problems as an issue (template "Translation or braille review") or confirm the review in a pull request that sets `reviewStatus`, `reviewer` and `reviewDate`.

## Adding a table

1. Copy `app/js/core/braille/en-ueb-g1.js` to `app/js/core/braille/<id>.js` and fill in `meta` (with the standard you follow, edition and sections) and the signs. Keep `reviewStatus: "pending review"`.
2. Register it in `TABLES` in `app/js/core/braille/index.js`.
3. Add tests to `tests/core/profiles.test.mjs`: letters, numbers, a mixed label, an unrepresentable character, and examples taken from the standard text with the section number.
4. Run `npm test`. The test "every table validates against the schema" checks the shape of the table.
5. Add the table and its abbreviation list (`app/profiles/abbreviations/<language>.json`) to a profile, see [profiles.md](profiles.md).

Tables are JavaScript modules rather than JSON so that the worker and the single-file build load them without network requests; they contain data only.
