# Profiles and rule sets

The app makes regional assumptions: which braille is written, how rooms are called, how offices name their layers, which printer is used. These assumptions are data files in `app/profiles/`, bundled into **settings profiles**. This document explains the concepts, the shipped data, the file formats with their schemas, and how to contribute.

## Concepts

| Term | What it decides | Files |
|---|---|---|
| Settings profile | everything below plus scale, model dimensions and per-type texture and colour | `app/profiles/settings/*.json` |
| Braille table | which cells a text gets | `app/js/core/braille/*.js`, see [braille.md](braille.md) |
| Braille dimensions | dot diameter, dot and cell spacing | `app/js/core/braille/presets.js`, see [braille.md](braille.md#dimensions) |
| Abbreviations | short braille texts for long room names | `app/profiles/abbreviations/*.json` |
| Room-type rule set | room name → room type | `app/profiles/room-types/*.json` |
| Classification rule set | building element → wall, window, door, stair or ignored | `app/profiles/classification/*.json` |
| Printer preset | print bed size and multi-material capability | `app/profiles/printers.json` |

**Layers of settings.** The values used for a computation come from three layers, each overriding the one before:

1. the **profile** (built-in or your own),
2. the **project's profile overrides**: changes you make in the app on top of the profile (another braille table, own rules, own abbreviations),
3. the **storey settings**: title, scale, print bed, dimensions, room corrections.

Project files store only the profile id and your overrides, so an improved built-in profile reaches existing projects for every value you did not change. Project files without profile information (format 1.0 and files of the predecessor) are read with the "Germany" profile.

**First start.** With a German interface the app starts with "Germany", otherwise with "International – English UEB". The profile is shown in step 2 next to the braille title, because the braille table is the most important regional choice. The last chosen profile is used for new files; each IFC file remembers its own.

## Built-in profiles

| | Germany | International – English UEB |
|---|---|---|
| Braille table | `de-basic` | `en-ueb-g1` |
| Braille dimensions | `din-32976` | `ada-2010` |
| Abbreviations | German, English | English |
| Room-type rule sets (in order) | de, en, nl, no, sv | en, de, nl, no, sv |
| Classification rule sets | DIN 276, keywords de, en | NL-SfB classification references, NL-SfB layers, DIN 276, keywords en, de, nl, no, sv |
| Printer | Bambu Lab H2D, one nozzle (325 × 320 mm) | Bambu Lab P1S (256 × 256 mm) |
| Scale | 1:100 | 1:100 |

"Germany" reproduces the behaviour of the predecessor tool exactly; the golden test (`npm run test:golden`) checks this on all public test models.

## Your own profiles

In step 2 under "Profile options":

- **Save as my profile** stores the current profile with all your changes in this browser under a name.
- **Export profile** writes a `.tfp-profile.json` file; a colleague imports it with **Import profile** and gets identical settings. Your own rule sets are included in the file; built-in ones are referenced by id.
- **Undo changes to the profile** removes the project's overrides.

A project that uses one of your profiles contains the profile, so it opens on another computer too.

## Room-type rules

Every tile has one of six room types. The type decides texture and colour (per profile, `type_styles`):

| Type | Texture (built-in profiles) | Colour |
|---|---|---|
| `wet` | dots | blue |
| `kitchen` | diagonal grooves | yellow |
| `circulation` | longitudinal grooves | red |
| `living` | smooth | green |
| `service` | smooth | grey |
| `none` | no tile | – |

**Matching.** Room names are compared with the patterns case-insensitively **at word starts**: "Hall" matches "Entrance hall" and "Hallway", but not "Townhall". The rule sets are tried in the order of the profile, the rules inside a set from top to bottom; **the first match wins**. That is why "Wohnküche" (`living`) is listed before "Küche" (`kitchen`). Names that match nothing are `living`. <!-- lang-ok -->

In step 4 under "Advanced" you can switch rule sets on and off, change their order, add your own rules ("My rules", always first), and import or export rule sets. A rule set file looks like this ([schema](../app/profiles/schemas/room-type-rules.schema.json)):

```json
{
  "id": "en",
  "name": "English room names",
  "language": "en",
  "rules": [
    { "type": "wet", "patterns": ["Bath", "Bathroom", "Toilet", "WC"] },
    { "type": "living", "patterns": ["Living Kitchen"] },
    { "type": "kitchen", "patterns": ["Kitchen", "Pantry"] }
  ]
}
```

An import with an unknown room type or another error is rejected with the line and the value, for example "Line 7: /rules/1/type unknown value; allowed: wet, kitchen, circulation, living, service, none (office)".

## Classification rules

The IFC class decides most elements (`IfcWall` is a wall). Elements whose class says nothing – proxies (`IfcBuildingElementProxy`), parts, members – are recognised by rule sets of three kinds:

| Source | Matches | Example |
|---|---|---|
| `classification` | `IfcClassificationReference` attached with `IfcRelAssociatesClassification`: system name and code | NL-SfB code "21.12" |
| `layer` | codes or words in the presentation layer name | DIN 276 "2 \| 331 \| Exterior walls" |
| `keyword` | words anywhere in the layer name (last resort) | "wall", "Wand" <!-- lang-ok --> |

**Order** (see [methods.md](methods.md#2-classifying-elements)): space, window and door classes; a stair class, then stair rules; ignored classes, then ignore rules; wall classes; the first wall, window or door rule; for parts and proxies the category of the aggregating element, then keywords (wall before stair before window); otherwise the element is not used. Within the rules, classification references come before layer rules.

Step 1 shows how many elements were recognised by which source, lists the layers of proxies and parts that no rule matched, and the layers ignored by a rule. Under "Rules for building elements" you can switch rule sets on and off or import one; the model is then read again.

A rule set file ([schema](../app/profiles/schemas/classification-rules.schema.json)):

```json
{
  "id": "nl-sfb",
  "name": "NL-SfB codes in layer names (Netherlands)",
  "source": "layer",
  "codes": ["^(\\d{2})\\.?(\\d{2})[_\\s.\\-]"],
  "rules": [
    { "prefix": ["24"], "category": "stair" },
    { "prefix": ["21", "22"], "category": "wall" },
    { "prefix": ["313", "323"], "category": "door" },
    { "prefix": ["31"], "category": "window" }
  ]
}
```

- `codes`: regular expressions applied to the layer name (or, for `classification`, to the code); the capture groups of the first matching expression are joined to the code ("2110_buitenwanden" → "2110").
- `system` (classification only): regular expression for the classification system name, e.g. `"^NL.?SfB"`.
- A rule matches with `code` (equal to one of the values), `prefix` (code starts with one of the values), `contains` (text contains one of the words) or `pattern` (regular expression); several conditions must all hold. Matching is case-insensitive.
- `category`: `wall`, `window`, `door`, `stair` or `ignore`.

Shipped sets: `din-276`, `nl-sfb`, `nl-sfb-classification`, `keywords-de`, `keywords-en`, `keywords-nl`, `keywords-no`, `keywords-sv`. `nl-sfb` and `nl-sfb-classification` were validated on the public model `schependomlaan.ifc`; the test "NL-SfB on the Dutch public model" records the element counts. Sets for other systems (Uniclass, OmniClass, NS 3451) are shipped only after a test against a public model that uses them; until then, write your own set and import it.

## Printers

`app/profiles/printers.json` ([schema](../app/profiles/schemas/printers.schema.json)) lists printers with bed size, multi-material capability and the manufacturer page the size was taken from:

```json
{
  "id": "bambu-lab-p1s",
  "vendor": "Bambu Lab",
  "model": "P1S",
  "bed_mm": [256, 256],
  "usable_margin_mm": 5,
  "multi_material": "unknown",
  "source": { "url": "https://bambulab.com/en-gb/p1", "checked": "2026-11-30", "how": "…" }
}
```

- `usable_margin_mm` is the clearance the app keeps from the bed edge on every side (5 mm for all presets); it is not a manufacturer value. A 256 × 256 mm bed gives plates of at most 246 × 246 mm.
- `multi_material`: `none`, `optional` (an add-on such as an MMU), `built-in`, or `unknown` when the source does not say. For all but `built-in`, the export step shows how to print in colour without an automatic material system.
- `source.how` says whether the value was read on the manufacturer page or, where the page refused automated reading, from a search-engine excerpt of that page.

In step 6 you can also enter your own bed size and margin; the app remembers them in the browser and stores them in the project.

## Scale

The scale field offers 1:50, 1:96, 1:100, 1:125, 1:192 and 1:200 and accepts any whole number. 1:96 and 1:192 correspond to the US architectural scales ⅛″ = 1′ and 1/16″ = 1′. Model dimensions are always millimetres.

## Settings profile file

Built-in profiles and exported profiles have the same shape ([schema](../app/profiles/schemas/settings-profile.schema.json)):

```json
{
  "format": "tactile-floor-plan-profile",
  "version": "1.0",
  "id": "my-office",
  "name": "My office",
  "braille_table": "en-ueb-g1",
  "braille_dimensions": "ada-2010",
  "braille": { "cell_spacing_mm": 6.4 },
  "abbreviations": ["en"],
  "abbreviation_overrides": { "Lobby": ["lobby", "lob"] },
  "room_type_sets": [{ "id": "own-rules", "name": "My rules", "language": "en", "rules": [{ "type": "service", "patterns": ["Studio"] }] }, "en", "de"],
  "classification_sets": ["din-276", "keywords-en"],
  "printer": "bambu-lab-p1s",
  "scale": 100,
  "dimensions": { "wall_height_mm": 5 },
  "type_styles": { "wet": { "texture": "dots", "colour": "#3f8ce6" } },
  "base_colour": "#f2f2f2"
}
```

| Key | Meaning |
|---|---|
| `name` | text, or one text per language (`{"en": …, "de": …}`) |
| `braille` | overrides of the preset's dimensions |
| `abbreviations` | abbreviation lists by language id, or inline lists |
| `room_type_sets`, `classification_sets` | ids of shipped sets or inline sets, in order |
| `printer` | printer id, or `{"bed_mm": [w, d], "usable_margin_mm": m}` |
| `dimensions` | model settings in millimetres (see `app/js/core/settings.js`) |
| `type_styles` | texture and colour per room type |

Unknown ids are rejected on import with the kind and the id.

## Contributing

- **A printer**: add an entry to `app/profiles/printers.json` with the manufacturer page you took the bed size from, run `npm test` (every entry is validated and must have a source URL), and open a pull request – or use the issue template "Printer, room types or layer rules".
- **Room names of a language**: add `app/profiles/room-types/<language>.json`, register it in `app/js/core/profiles.js`, add ambiguous names to the tests ("living kitchen" before "kitchen").
- **A layer or classification system**: add the set, register it in `app/js/core/classification.js`, and add a test against a public model that uses it (see `fixtures/public-models.json`); include element counts per category.
- **A braille table**: see [braille.md](braille.md#adding-a-table).
- **A profile**: add `app/profiles/settings/<id>.json` and register it in `app/js/core/profiles.js`.

Every data file is validated against its schema by the tests.
