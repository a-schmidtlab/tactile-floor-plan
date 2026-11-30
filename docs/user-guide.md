# User guide

This guide walks through the seven steps of Tactile Floor Plan, from the IFC file to the files for the 3D printer. It is written for people who make tactile models: architects, orientation and mobility trainers, teachers, makers. No CAD knowledge is needed, but you need an IFC export of the building.

The screenshots show the small test apartment that comes with the project (`fixtures/synthetic/apartment.ifc`).

**Your files stay on your computer.** The app runs in the browser; nothing is uploaded.

## Before you start

- **An IFC file** (IFC2x3 or IFC4) of the building, exported from Archicad, Revit, Vectorworks, Allplan, BlenderBIM/Bonsai or a similar tool. Rooms should be modelled as spaces (`IfcSpace`) with names; without spaces, the app derives rooms from the walls. A guide to good IFC exports from common BIM tools follows with the first release.
- **Optional:** a PDF floor plan of the same storey with a separate layer for guide paths.
- **A current browser:** Chrome, Edge, Firefox or Safari.

The interface is available in English and German; switch with the language menu in the header. The choice is remembered.

## The screen

![The app after loading: header with project and help buttons, stepper with seven steps, panel on the left, preview on the right](images/step-storey.png)

- **Header:** open and save projects, language, colour scheme (automatic/light/dark), help, about and licenses.
- **Stepper:** the seven steps with their status: ✓ done, ! a warning, number = still open. You can jump to any step once a model is loaded.
- **Panel (left):** the current step. Notes and warnings of the step appear below its introduction; "What to look out for" has short tips.
- **Preview (right):** the tactile model seen from above, always visible. Zoom with the mouse wheel or `+`/`−`, pan by dragging or with the arrow keys, `0` shows everything. Layers: textures, braille, tile numbers, and "Areas" (the detected storey area and building parts with their own floor level).
- **Status bar:** size of the model, number of tiles and plates, and **Messages** – all notes of all steps in one list, with links to the step.

## Step 1 – Load model

![Step 1: drop zone for the IFC file](images/step-start.png)

Drag the IFC file into the window or click **Choose IFC file …**. Large files (100 MB) take about ten seconds. The card "Loaded model" shows schema, unit, number of elements and storeys.

Notes about the file appear at the top of the step, for example when storey elevations had to be taken from the walls. Without notes the app moves on to step 2 by itself.

The card **Building elements** shows how many walls, windows, doors and stairs were recognised and why: by their IFC class, a classification reference, a layer rule, as part of another element or by a keyword. If proxies or parts were not recognised, their layers are listed – if walls are missing in the preview, switch on or import a rule set under **Rules for building elements**; the model is then read again. See [profiles.md](profiles.md#classification-rules).

The app remembers your settings for each IFC file in this browser. To continue on another computer or to share your work, save a **project file** (header, or step 7) and open it after loading the same IFC file.

## Step 2 – Choose storey

Every storey becomes its own tactile model. Choose the storey; the list shows the number of spaces and the elevation. Storeys without spaces are marked – their tiles are derived from the walls and numbered; give them names in step 4.

**Title in braille:** a short title for the strip at the bottom of the model, for example "eg" or "og 2". The check below the field shows the braille dots (Unicode braille). If a character cannot be written with the braille table, the field is marked.

**Regional profile:** decides the braille table, the braille dimensions, the room names the app recognises, the layer rules and the default printer. On first start the app chooses "Germany" with a German interface and "International – English UEB" otherwise. The notice below the profile says whether the braille table has been reviewed by a braille reader. Under **Profile options** you can choose another braille table or braille dimensions for this project, save the result as your own profile, and export or import profiles to share them. See [profiles.md](profiles.md) and [braille.md](braille.md).

## Step 3 – Align and crop

![Step 3: rotation, scale, section height and crop tools](images/step-align.png)

- **Rotation** (0/90/180/270°): what is "up" in the plan becomes the far edge of the model. The chamfered corner always marks the top left.
- **Scale:** 1:100 ("1 cm = 1 m") is easy to explain. A smaller scale saves print plates but makes rooms, doors and braille areas tighter. If the model needs many plates, the app suggests a scale. The field offers 1:50, 1:96, 1:100, 1:125, 1:192 and 1:200 and accepts any whole number.
- **Section height:** the floor plan is a horizontal cut at this height above the floor (default 1.10 m). Windows and parapets become low walls, doors become gaps.
- **Design variants:** if the model contains Archicad design options, untick the ones you do not want.
- **Crop:** only the marked rectangle goes on the model – for example one flat of a large building.
- **Add area:** includes elements outside the detected storey area (balconies, canopies).
- **Floor level:** for building parts that are cut at the wrong height, enter the floor height above the storey and mark the area.
- **Heights and dimensions:** wall height, minimum wall width, tile gap and more. "Reset to defaults" restores them. See [tactile-design.md](tactile-design.md).

**Marking rectangles and points:** choose the tool, then click two corners in the preview. With the keyboard: focus the preview, move the crosshair with the arrow keys (`Shift` for larger steps), press `Enter` for each point; `Backspace` removes the last point, `Esc` cancels. You can also type a point as `x, y` in metres into the field in the tool hint – the current crosshair position is shown there.

## Step 4 – Check rooms

![Step 4: room table with name, type and braille per room](images/step-rooms.png)

Every room becomes its own tile with a texture and a braille label.

- **Tick:** untick to leave a room out (for example shafts).
- **Name:** change the room name; the IFC name stays visible below.
- **Type:** determines texture and colour – bathroom/WC (dots), kitchen (diagonal grooves), corridor/guide path (longitudinal grooves), living and service rooms (smooth), or "no tile".
- **Braille:** leave empty for the automatic text (whole word, otherwise an abbreviation). The check shows the dots. "too small" means that no text fits into the room; "cannot be represented" that a character has no braille cell. If a room name contains a letter the braille table cannot write, the app uses a shorter form before that letter or the room number, and says so below the field – enter a braille text in that case.

The chips above the table show which textures are used. Keep it to at most 4–5 different textures so that they remain clearly distinguishable.

**Rooms from walls:** for areas without spaces in the IFC, enter a name and mark a rectangle – tiles are created between the walls.

**Advanced: room-type rules and abbreviations.** The list shows the rule sets that turn room names into types, in the order they are tried. Switch sets on or off, move them up or down, add your own rule (a room name or word start and a type), or import and export rule sets. Below, add braille abbreviations: a room name and braille texts from long to short, for example "Lobby" → "lobby, lob". Your changes belong to the project and are saved with it. See [profiles.md](profiles.md#room-type-rules).

> Have every braille text proof-read by a braille reader before the model is used.

## Step 5 – Guide paths (optional)

![Step 5: guide paths imported from a PDF and drawn](images/step-guide-paths.png)

Guide paths show the way through the building as grooves in walking direction. They take precedence over the rooms they cross.

**From a PDF:** set the scale of the PDF, choose the file, tick the layers with the guide paths (likely layers are suggested) and the page, then **Import guide paths**. The app aligns the PDF with the walls of the IFC by itself. If less than 30 % of the walls match, it stops – check storey and scale. A new PDF replaces earlier PDF guide paths; drawn ones stay.

**Drawing:** set the width, choose **Draw guide path** and mark the points (mouse or keyboard as in step 3). Finish with a double click, `Enter` on the last point or **Done**. Every segment gets grooves in its own direction.

## Step 6 – Print plates

![Step 6: print plates with cuts and plate list](images/step-plates.png)

If the model is larger than the print bed, it is split into plates joined with puzzle joints.

- **Printer:** choose a preset, or enter your own bed size and margin (remembered in this browser). The note below says whether the printer prints several materials; the presets and their sources are listed in `app/profiles/printers.json`.
- **Split automatically** places the cuts so that they avoid rooms, braille and stairs, and puts the puzzle joints at free places.
- **+ Vertical / + Horizontal** adds a cut; **No split** removes all.
- **Cuts:** drag a cut in the preview or type its position; choose the direction of the joints. A cut without free place for joints is marked.
- **Plates:** ✓ fits, ! fits with notes (split tile, cut braille, thin remainder), ✗ larger than the print bed. Each plate can be downloaded as 3MF directly.

## Step 7 – Export

![Step 7: export buttons and printing notes](images/step-export.png)

| Download | For |
|---|---|
| 3MF per print plate / whole model | slicers (Bambu Studio, OrcaSlicer, PrusaSlicer): one object with parts and colours |
| STL per print plate / whole model | any slicer; a ZIP with one STL per part |
| IFC model size | continuing in a CAD/BIM tool (base, engravings, labels) |
| IFC original position | checking the model against the source building in your BIM tool |
| DXF | 2D drawings, laser engraving, milling |
| Legend | companion sheet with every braille text, room and texture (text and HTML) |
| Save project | all settings as a `.tfp.json` file |

The file formats are described in [file-formats.md](file-formats.md).

**Printing notes:** open the 3MF, answer "load as a single object with multiple parts" with yes, and assign filaments to the tiles – or print everything in one colour. Without an automatic material system, pause the print at the height of the tiles and change the filament, or print the tiles separately and glue them in. Matte PLA, 0.2 mm layers (textures possibly 0.12 mm), 15 % infill, no supports. Print one plate first and let it be explored by touch.

## Keyboard

| Key | Action |
|---|---|
| `Tab`, `Shift`+`Tab` | through steps, fields and buttons |
| `+`, `−`, `0` (preview focused) | zoom in, zoom out, show all |
| arrow keys (preview focused) | pan, `Shift` for larger steps |
| arrow keys, `Enter`, `Backspace` (drawing tool active) | move the crosshair, set a point, remove the last point |
| `Esc` | cancel the drawing tool, close the message list |
| `Ctrl`+`S` | save the project |

More about using the app with a keyboard and screen reader: [accessibility.md](accessibility.md).

## Problems

- **No storeys found:** the file has no storeys with spaces or walls. Check the IFC export settings.
- **Walls missing:** walls modelled as generic objects may not be recognised; see the classification rules in [methods.md](methods.md#2-classifying-elements).
- **Rooms missing:** spaces are not exported or have no geometry; the app derives rooms from the walls instead.
- **Braille "too small":** the room is too small for any text at this scale. Choose a larger scale, a shorter text or accept the tile without label.
- **Very many plates:** choose a smaller scale or a crop.
