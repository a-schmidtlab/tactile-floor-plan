# Printing

This document is for the person who prints the model: how to bring the export into a slicer, which settings work, how to print without a multi-material system, and how to assemble plates. The geometry of the model is described in [tactile-design.md](tactile-design.md).

> **Status of these instructions.** They describe the general procedure in Bambu Studio, OrcaSlicer and PrusaSlicer and the settings the predecessor of this app was printed with. They have not yet been checked step by step against specific slicer versions for this repository; menu names can differ in your version. Please report differences in an issue.

## What you get

| File | Content |
|---|---|
| 3MF per plate (`… plate 1.3mf`, …) | one object per plate, made of parts: "Plate and walls" and one part per room tile, each with its colour |
| 3MF whole model | the same without splitting, for checking or for a large printer |
| STL (ZIP) | one STL per part, for slicers without 3MF support |
| Legend | text and HTML with every braille text and room – print it for the person who hands over the model |

All parts share one coordinate system: imported together they sit exactly in place.

## Slicer: one object with several parts

1. Open the 3MF of a plate.
2. The slicer asks whether to load the file as **a single object with multiple parts** – answer **yes**. (Answering no places the tiles as separate objects next to the plate.)
3. In the object list, every part has its name ("Tile 3 Kitchen"). Assign a filament to each part – or leave everything on one filament.
4. Do not move or scale single parts; scale the whole object only if you deliberately print at another scale (braille dimensions then change too – do not do this for braille).

For STL: import all STLs of a plate at once and confirm the same question; the parts keep their position.

## Recommended settings

| Setting | Value | Why |
|---|---|---|
| Material | matte PLA | matte surfaces feel and look calmer; PLA prints fine details |
| Layer height | 0.2 mm; 0.12 mm for the top millimetres if your slicer supports variable layer height | textures and braille dots are 0.7–0.8 mm high: finer layers make them rounder |
| Infill | 15 % | the plate is thin; more is not needed |
| Supports | none | the model has no overhangs |
| Top surface | slow outer walls and top layers; ironing **off** | ironing flattens braille dots |
| First layer | calibrated, no elephant foot (use the slicer's elephant-foot compensation) | the puzzle joints have 0.3 mm gap |

### Braille

Braille dots are small cylinders (Ø 1.5 mm, 0.7 mm high with the "Germany" profile). They become round and smooth when printed slowly and with good cooling. If dots come out as blobs: reduce speed and temperature for the top layers, enable "slow down for small layers", and print one test plate first. If your printer cannot print them cleanly, raise the braille height slightly in step 3 – but never change the dot spacing for printing reasons; it is part of the braille standard ([braille.md](braille.md#dimensions)).

## Colours

The colour of a tile shows its room type (blue = wet rooms, yellow = kitchen, red = corridors, green = living, grey = service, light grey = plate and walls). Colours help partially sighted users; the model works in one colour as well, because the textures carry the information.

**With a multi-material system** (AMS, MMU, tool changer): assign the filaments per part as above.

**Without** (the export step says so for printers without an automatic material system):

- Print everything in **one colour**.
- Or use a **colour change at a layer height**: in the layer preview of the slicer, add a pause or colour change at the top of the base plate (2.0 mm with default dimensions). Walls, tiles and textures then have the second colour.
- Or print the **tiles separately** in their colours (export STL, slice the tile parts on their own) and glue them into the plate. The gap of 0.8 mm around each tile leaves room for this.

## Assembling plates

Large models are split into plates with puzzle joints. The plates are numbered row by row; step 6 shows the numbers in the preview, and the 3MF file names carry them. The chamfered corner of the model is at the top left.

1. Print plate 1 first and check the fit of a joint with a second plate before printing all.
2. Join the plates on a flat table, joint by joint. They should hold without force; if they are too tight, check the first layer (elephant foot) and the flow of your printer.
3. Glue the joints with a little cyanoacrylate glue for permanent models, or mount the plates on a backing board.

## Before handing over

- Let a braille reader proof-read every label ([braille.md](braille.md#review-status)).
- Try the model with the people it is made for.
- Give the printed legend to the person who explains the model.
