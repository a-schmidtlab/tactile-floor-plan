# Troubleshooting

Answers to common problems, then every message of the app with its meaning and what to do. If your problem is not listed, open an issue with the app version (About dialog), your browser, and – if you can share it – a public or simplified IFC file. Never attach a client's model to a public issue.

## The app does not start

| What you see | Cause | What to do |
|---|---|---|
| "This browser cannot run Tactile Floor Plan: WebAssembly missing" (or Web Workers, DecompressionStream, Blob URLs) | the browser is too old or the feature is switched off by a policy | use a current Chrome, Edge, Firefox or Safari (the two latest major versions are supported) |
| "This browser does not let the app start its background worker for files opened from disk" | some browsers (in particular Safari, and managed school or office computers) block workers for files opened from disk | open the hosted version, <https://a-schmidtlab.github.io/tactile-floor-plan/>; it is the same file and also processes everything on your computer |
| A blank page | the file was opened from a mail program or a preview pane that blocks scripts | save the file and open it from disk in the browser |
| The app works, but settings are not remembered | private browsing, or the browser deletes local storage on exit | save a project file (step 7) and open it again after loading the IFC file |

## The model looks wrong

**No storeys are listed.** The IFC file has no `IfcBuildingStorey` with spaces or walls. Check the export settings of your BIM tool ([ifc-export-guide.md](ifc-export-guide.md)); the IFC file must contain the building, not only a site or a single element.

**Walls are missing.** Open the card "Building elements" in step 1. If proxies or parts are listed as "not recognised", their layers tell the app nothing. Switch on a matching rule set under "Rules for building elements" or write your own ([profiles.md](profiles.md#classification-rules)). Very thin walls are thickened and reported: see `walls.thin` below.

**Rooms are missing or merged.** Rooms come from `IfcSpace`. Without spaces the app derives rooms from the walls; open-plan areas then merge. Export spaces from your BIM tool, or use "Rooms from walls" in step 4 to mark areas by hand.

**Rooms have the wrong type or texture.** Change the type in step 4, or add a rule ("Advanced: room-type rules and abbreviations") so that the name is recognised in all storeys.

**The section is at the wrong height.** Building parts with their own floor level (split levels, galleries) need a floor level correction in step 3 ("Floor level"). Sloped roofs appear as walls where they cross the section plane; change the section height.

**The model is rotated.** The app aligns the plan with the dominant wall direction. Choose another rotation in step 3.

## Braille

**"too small"** – no braille text fits into the room. Use an abbreviation (step 4, braille field or "Advanced"), a larger scale, or accept that the room is explained in the legend.

**"cannot be represented"** – a character of the text has no braille cell in the active table (for example "é" in German Basisschrift, "ß" in English UEB). Write the text with other characters, or choose another braille table in step 2. <!-- lang-ok -->

**"… is not in the braille table: the room number is used"** – the room name contains a letter the table cannot write. Enter a braille text by hand.

**Braille must be proof-read** by a braille reader before the model is used; see [braille.md](braille.md#review-status).

## Printing

**Too many plates.** A smaller scale or a crop of the relevant area (step 3) reduces the number; the app suggests a scale. At 1:100 a flat usually fits on one or two plates of a 256 mm bed.

**Plates do not fit together.** Print one plate first and check the puzzle joints; the gap is 0.3 mm. Calibrate the printer's flow and elephant-foot compensation; see [printing.md](printing.md).

**Braille dots are blobs.** Print the top layers slower and cooler, use 0.12 mm layers for the top, or increase the braille height in step 3; see [printing.md](printing.md#braille).

## Guide paths from a PDF

**"No guide-path layer selected or found"** (`pdf.no_layer`) – tick the layer with the guide paths; the PDF needs layers (optional content groups). Export the PDF from your CAD tool with layers.

**"The PDF does not match the floor plan"** (`pdf.no_match`) – less than 30 % of the walls overlap. Check that the PDF shows the same storey, set the scale of the PDF correctly, and use the page with the floor plan.

## Messages of the app

Every message has a code (shown in the log and in exported data). The list follows the steps.

| Code | Meaning | What to do |
|---|---|---|
| `model.unit_assumed_metre` | the IFC file has no readable length unit; metres were assumed | check the size in step 2; if the model is 1000 times too large or small, fix the unit in the export |
| `model.spaces_without_geometry` | some spaces have no 3D shape and were skipped | export spaces with geometry ([ifc-export-guide.md](ifc-export-guide.md#spaces)) |
| `model.spaces_assigned_by_height` | some spaces were not assigned to a storey; the app assigned them by height | check the rooms of each storey |
| `storey.elevation_from_walls` | the storey's placement did not match its walls; the elevation was taken from the walls | usually harmless; check the section in step 3 |
| `walls.thin` | wall parts thinner than the minimum width (1.6 mm in the model) were thickened; the message counts those that are still thin | check the walls in the preview; a larger scale makes thin walls printable |
| `elements.skipped` | elements could not be converted (broken geometry) | check the listed element ids in your BIM tool |
| `braille.too_small` | rooms without braille, because no text fits | see "Braille" above |
| `scale.many_plates` | the model needs more than four plates at this scale | use the suggested scale or a crop |
| `plate.disconnected` | a plate falls apart into separate pieces | move the cuts so that each plate holds together |
| `plate.empty` | a plate contains nothing | remove a cut |
| `plate.tile_split` | a cut splits a room tile | move the cut to a wall |
| `plate.tile_sliver` | a cut leaves a thin strip of a tile | move the cut |
| `plate.braille_cut` | a cut crosses a braille label | move the cut; labels must stay whole |
| `plate.thin_fragment` | a cut leaves a thin piece of wall | move the cut |
| `plate.cut_without_joints` | no free place for puzzle joints on this cut | move the cut so that it crosses walls or the plate edge |
| `plate.cut_one_joint` | only one joint on this cut | the plates may twist; move the cut or glue them |
| `plate.joint_through_tile` | a joint lies in a tile | move the cut or the joint direction |

Errors when opening files:

| Code | Meaning | What to do |
|---|---|---|
| `project.unreadable`, `project.not_a_project` | the file is not a project file of this app | open the `.tfp.json` file saved in step 7 |
| `project.newer_version` | the project was saved by a newer version | update the app |
| `profile.unreadable`, `profile.invalid`, `profile.wrong_kind` | a profile or rule set file has an error; the message names the line | fix the line, see [profiles.md](profiles.md) |
| `profile.unknown_reference`, `profile.unknown_id` | a profile refers to a table, set or printer this version does not have | update the app or remove the reference |
| `session.empty_storey` | the storey has neither spaces nor walls | choose another storey |
