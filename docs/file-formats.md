# File formats

Tactile Floor Plan reads IFC and PDF files and writes 3MF, STL, IFC4, DXF, a legend and project files. This document describes what each output contains, so that you can process the files further in slicers, CAD/BIM tools or your own scripts.

Technical identifiers (DXF layers, IFC property names, project file keys) are English and do not depend on the interface language. Human-readable names (part names, object names, legend text) follow the interface language.

## Input

| Format | Used for | Notes |
|---|---|---|
| IFC (STEP, `.ifc`), schema IFC2x3 or IFC4 | building model | read locally with web-ifc; not modified |
| PDF with layers (optional content groups) | guide paths | read locally with PDF.js; the layers with guide paths are selected by the user |
| Project file (`.tfp.json`, legacy `.tastmodell.json`) | settings and corrections | see below |

## 3MF (printing)

- One file contains **one object made of several parts** (components): "Plate and walls" and one part per tile, e.g. "Tile 7 Kitchen".
- Every part has its colour as `basematerials`. Tile colours follow the room type (wet room, kitchen, circulation, living, service).
- Bambu Studio, OrcaSlicer and PrusaSlicer load the file as one object with parts; each part can be assigned a filament (multi-material printing) or all parts can be printed in one material.
- Unit: millimetres. Metadata: title, application name and version.
- Available for the whole model or per print plate.

## STL

One binary STL per part, collected in a ZIP file (whole model or one plate), or single STL files per part. Every STL is a set of closed shells; the slicer merges them.

## IFC4 (CAD/BIM)

IFC is best for further work in Archicad, Revit, BlenderBIM/Bonsai and other BIM tools: they open it directly, insert it as a module or link it.

**Structure:**
- Project → Site → Building → Storey.
- Every printable part is an `IfcBuildingElementProxy` with
  - a triangle mesh (`IfcTriangulatedFaceSet`),
  - a surface colour (`IfcSurfaceStyle`),
  - object type "Plate and walls" or "Tile <type>",
  - presentation layer `TFP Plate and walls` or `TFP Tiles <type>` (type: `wet`, `kitchen`, `circulation`, `living`, `service`).
- Every part has the property set **`TFP_TactileModel`** with `Part` and `RoomType`; tiles additionally carry `Room`, `Braille`, `Texture` and `Area_m2`.

**Two variants:**
- **Model size** (millimetres): the tactile model as printed – for example to add a base, engravings or labels in a CAD tool.
- **Original position**: the tactile model scaled back to building size (inverse mapping, plan rotation reversed, model origin restored, heights above the storey elevation). It overlays the source model, so you can check in your BIM tool whether walls, doors and tiles are right.

The output validates without errors with IfcOpenShell and can be read back by the app (tested in CI).

## DXF (2D)

- Format: DXF R12 (ASCII, readable by practically every CAD program), unit millimetres.
- Content: closed polylines, circles for texture dots and braille dots, texts with room name and braille text. Non-ASCII characters are transliterated (ä → ae, é → e). <!-- lang-ok -->
- Suitable for drawings of the model, laser engraving or milling.

| Layer | Content |
|---|---|
| `PLATE` | outline of the base plate (without chamfer) |
| `WALLS` | walls |
| `WINDOWS` | windows, curtain walls, parapets (low walls) |
| `STAIRS` | stair ribs |
| `TILES_WET`, `TILES_KITCHEN`, `TILES_CIRCULATION`, `TILES_LIVING`, `TILES_SERVICE` | room tiles by type |
| `TEXTURE` | grooves (polylines) and dots (circles) |
| `BRAILLE` | braille dots (circles) |
| `ROOM_NAMES` | room name and braille text per tile |
| `PLATES` | print plate outlines and labels |

The output passes the ezdxf audit without errors (tested in CI).

## Legend

Plain text (`.txt`) and HTML (`.html`) companion sheet: model name and scale, braille title, a table of every braille text with room name and area, the meaning of textures and structures, and the notice to have braille proof-read before use.

## Project file

A project file stores the settings profile with the project's changes and, per storey, everything the user set or corrected – but never the IFC file itself. File extension `.tfp.json`.

```json
{
 "format": "tactile-floor-plan-project",
 "version": "1.1",
 "app_version": "1.0.0",
 "ifc": { "name": "house.ifc", "size": 2570803, "header_sha256": "70cc8ff2…" },
 "profile": { "id": "international-en", "overrides": { "abbreviation_overrides": { "Lobby": ["lobby", "lob"] } } },
 "storeys": {
  "79": {
   "section": {
    "extra_rotation": 0,
    "section_height_m": 1.1,
    "variants_off": [],
    "added_areas": [],
    "floor_levels": [ { "area": [ { "a": [[0, 0], [4, 0], [4, 3], [0, 3]], "l": [] } ], "floor_rel_m": 1.5 } ]
   },
   "settings": { "title": "eg", "scale": 100, "name": "Ground floor", "printer": "custom", "tiling": { "bed_mm": [400, 400], "bed_margin_mm": 5 } },
   "extras": {
    "rooms": { "1234": { "name": "Kitchen", "type": "kitchen", "braille": "ki", "off": false } },
    "derived": [ { "name": "Hall", "area": [ … ], "door_m": 0.9 } ],
    "guidePaths": [ { "line": [[1.0, 2.0], [6.5, 2.0]], "width_m": 1.2 }, { "area": [ … ], "direction": 0, "source": "pdf" } ],
    "crop": null
   },
   "cuts": [ { "axis": "x", "pos": 251.0, "joints": [ { "pos": 40.5, "dir": "right" }, { "pos": 180.0, "dir": "right" } ] } ],
   "layers": { "textures": true, "braille": true, "numbers": false }
  }
 }
}
```

| Key | Meaning |
|---|---|
| `ifc.header_sha256` | SHA-256 of the first 4 KB of the IFC file; identifies the model without storing it |
| `profile` | id of the settings profile and the project's changes to it (a partial profile, see [profiles.md](profiles.md#settings-profile-file)); `definition` contains the whole profile when it is a user profile |
| `section` | section options in plan metres; areas as lists of `{a: outer ring, l: holes}` |
| `settings` | any setting of this storey that differs from the profile (see `app/js/core/settings.js`); model millimetres; `printer` is a printer id or `custom` |
| `extras.rooms` | per IFC space id: renamed, retyped, own braille text, switched off |
| `extras.derived` | rooms derived from walls in user-selected areas |
| `extras.guidePaths` | drawn (`line`, `width_m`) or imported (`area`, `direction`) guide paths |
| `cuts` | print plate cuts in model millimetres; joint direction `right`/`left` (axis x) or `up`/`down` (axis y) |

**Compatibility.** A file with a newer major version is rejected with a message naming both versions; unknown keys of the same major version are ignored with a warning. Files of format 1.0 have no `profile` and are read with the "Germany" profile without changes. Project files of the private predecessor (`.tastmodell.json`, German keys) are converted on loading, read with the "Germany" profile and saved in the current format.

## Profile file

Settings profiles are exchanged as `.tfp-profile.json` files (`"format": "tactile-floor-plan-profile"`); rule sets as plain JSON files. Both are described with examples in [profiles.md](profiles.md), their schemas are in `app/profiles/schemas/`.
