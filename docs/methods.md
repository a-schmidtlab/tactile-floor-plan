# Methods – how the app computes a tactile floor plan

This document describes every step from the IFC file to the printable meshes, with the rules and default values the app uses. It is written for users who want to understand the result and for developers who change the algorithms. The design rules of the tactile model itself (heights, textures, braille) are summarised in [tactile-design.md](tactile-design.md); the code structure is described in [architecture.md](architecture.md).

All computation runs in the browser, in a Web Worker, so that the interface stays responsive:

```
IFC file ─► 1 Read ─► 2 Classify ─► 3 Storeys, units, position
         ─► 4 Orientation ─► 5 Section
         ─► 6–8 Abstraction (walls, windows, stairs, tiles, textures, braille)
         ─► 9 Print plates ─► 11 Meshes ─► Export
PDF (optional) ─► 10 Guide paths
```

All area operations use [JSTS](https://github.com/bjornharrtell/jsts), the JavaScript version of the JTS Topology Suite. Up to the section, the app works in plan metres; from the abstraction on, in model millimetres: x to the right, y up, origin at the lower left of the base plate.

Default values in this document are those of the default settings; most of them can be changed in the app (step 3, "Heights and dimensions").

---

## 1. Reading the IFC file

[web-ifc](https://github.com/ThatOpen/engine_web-ifc) (WebAssembly) reads the file and produces a triangle mesh in world coordinates for every element. web-ifc uses "y up"; the app converts back to IFC axes (X = x, Y = −z, Z = y). Module: `app/js/core/ifc-reader.js`.

The app reads:

- **storeys** (`IfcBuildingStorey`) with their placement,
- **spaces** (`IfcSpace`) with `Name` and `LongName`,
- all **elements** with IFC class and **presentation layer** (`IfcPresentationLayerAssignment`), and for Archicad exports also the **design variant** (property "Varianten-Status"),
- the **relations**:
  - `IfcRelContainedInSpatialStructure`: element → storey or space
  - `IfcRelAggregates`: part → aggregating element, space → storey
  - `IfcRelFillsElement`: window → opening

**Space name.** Authoring tools fill the fields differently: Revit and Archicad often write the room number into `Name` ("101") and the name into `LongName` ("Kitchen"). The app uses the field that contains letters, preferring `LongName`.

Spaces and window openings are not part of web-ifc's mesh stream; the app requests their meshes separately. Spaces without geometry are reported (`model.spaces_without_geometry`).

## 2. Classifying elements

Every element gets one category: *wall*, *window*, *door*, *stair*, *space*, *other* (not used) or none (ignored). Besides the IFC class, rule sets of the active settings profile decide (`app/profiles/classification/`, see [profiles.md](profiles.md#classification-rules)): classification references (`IfcRelAssociatesClassification`), codes or words in layer names, keywords. The rules apply in this order:

1. **IFC class**

   | Class | Category |
   |---|---|
   | `IfcWindow`, `IfcCurtainWall` | window |
   | `IfcDoor` | door |
   | `IfcStair`, `IfcStairFlight` | stair |
   | `IfcSlab`, `IfcBeam`, `IfcCovering`, `IfcRoof`, `IfcRailing`, furniture, building services, annotations and others | ignored |
   | `IfcWall*`, `IfcColumn`, `IfcChimney` | wall |

   In detail: space, window and door classes decide first; then a stair class or a **stair rule**; then an ignored class or an **ignore rule**; then a wall class; then the first **wall, window or door rule**. Classification-reference rules come before layer rules. So a rule can turn a slab on a stair layer into a stair and an `IfcWall` on an ignored layer into nothing, but it cannot turn an `IfcWall` into a window.

2. **Layer rules, for example the DIN 276 cost group** (profile "Germany"). Many German offices name layers by cost group, for example Archicad "2 | 331 | …" or layers starting with the code:

   | Cost group | Category |
   |---|---|
   | 331, 332, 333, 335, 341, 342 | wall |
   | 350 | stair |
   | 351, 352, 360, 076, 000 | ignored |

   The NL-SfB sets read four-digit codes from layer names ("2110_buitenwanden …") or classification references ("21.12"): 21, 22 → wall, 24 → stair, 313, 323 → door, 31 → window.

3. **Inheritance.** Parts without their own meaning inherit the category of their aggregating element: `IfcBuildingElementPart`, `IfcMember`, `IfcPlate`, `IfcBuildingElementProxy`, `IfcElementAssembly`. Examples: wall layers exported with "split complex elements", mullions and panels of a curtain wall, parts of a stair.
4. **Keyword in the layer name**, for parts without an aggregating element: *wall, column, parapet* (and the equivalents of the active keyword sets) → wall; *stair* → stair; *window, glass, curtain, facade* → window. Walls win over stairs, stairs over windows.
5. Everything else is *other* and is not used.

The load step reports per category how many elements were decided by class, classification reference, layer rule, inheritance and keyword, and lists the layers of proxies and parts that no rule matched.

## 3. Storeys, units, position

**Length unit.**
- Read from `IfcUnitAssignment`: SI unit with prefix (MILLI = 0.001) or a conversion-based unit (foot = 0.3048 m).
- web-ifc converts geometry to metres, but not placements. The app reads placements itself and multiplies them with the unit factor.

**Storey elevation.**
- The elevation is the z value of the storey's placement chain. The `Elevation` attribute is not used: exports with a survey point often shift it by the terrain height.
- If the placement is more than 1 m away from the most frequent bottom edge of the storey's own walls, that bottom edge is used and a warning is shown (`storey.elevation_from_walls`). Some tools place every storey at z = 0.

**Storey assignment.**
- Elements contained in a space belong to the storey of the space (Archicad "space containment").
- Spaces without storey are assigned to the highest storey whose elevation is at most 0.5 m above the space's floor (`model.spaces_assigned_by_height`).
- For the section itself, the storey assignment of walls is **not** decisive (see 5). It is unreliable in many models, e.g. when a stair core is modelled as one element over all storeys.

**Origin.** Coordinates are moved to the centre of the model. Exports with a survey point can lie hundreds of metres away from the origin, which makes polygon operations imprecise.

## 4. Orientation

Buildings are often rotated in world coordinates (e.g. aligned to north). The app determines the plan rotation from the walls (`prepareModel` in `section.js`):

1. For all horizontal edges of the wall meshes longer than 5 cm, the angle **modulo 90°** is taken.
2. The angles go into a length-weighted histogram with 0.1° bins.
3. The maximum of the distribution smoothed over ±0.5° is the rough direction.
4. The exact direction is the weighted mean of all edges within ±1° of the maximum. Single oblique edges (stairs, arcs, bay windows) do not shift the result.
5. If the building is then taller than wide (measured on the spaces), it is turned by another 90° so that the long side is horizontal.

The user adds a rotation of 0/90/180/270° and thereby decides what is "up" in the model.

## 5. Section

A floor plan is a horizontal section through the building. The app cuts the triangle meshes **at local floor level + 1.10 m**.

**Section of a mesh** (`sliceMesh`):
1. Every triangle crossing the plane gives a segment; endpoints are snapped to a 0.1 mm grid.
2. The segments are polygonised (JSTS `Polygonizer`).
3. The area is built from the outer rings by the **even-odd rule**: a ring inside an odd number of other rings is a hole.
4. Invalid areas are repaired.

**Spaces.**
- Every space is cut 0.30 m above its own floor.
- **Zones** are left out: spaces that are covered by more than half by smaller spaces (e.g. old zone objects above rooms).

**Local floor level and raised building parts.**
- Some buildings have parts with their own floor level per storey, e.g. an existing building joined to a new one, 2–4 m higher. A section at storey elevation + 1.10 m would miss them.
- The app therefore builds a **raised zone**: the footprint of all spaces whose floor lies more than 0.5 m above their storey elevation, across all storeys.
- Inside the raised zone the floor level is the median floor offset of the storey; elsewhere the storey elevation.
- User-defined floor levels (step 3, "Floor level") take precedence.

**Storey area** – which elements belong to the storey:
- the convex hull of the storey's spaces plus a 3 m margin,
- the **sandwich rule**: areas inside the space hulls of both the storey below **and** the storey above. This captures stairwells and halls without spaces of their own,
- areas added by the user.

Storeys without spaces use the hull of their own walls.

**Elements.**
- Every element whose footprint touches the storey area and that crosses the section plane is cut, **regardless of its storey assignment**.
- **Low elements**: walls that reach from the floor (±15 cm) to below the section plane and are higher than 30 cm are cut at half their height and become low walls (parapets, garden walls).
- **Windows**:
  - The opening (`IfcOpeningElement`) that the window fills is cut, so the window is as thick as the wall.
  - The result is limited to 35 cm around the window, because some openings are modelled far too deep (in one test model through the whole building).
- **Stairs "visible from above"**:
  1. All upward-facing horizontal triangles between floor − 3.5 m and the section plane are united per height into tread areas.
  2. From top to bottom, each tread counts only where it is not covered by a higher one.

  This matches the usual floor plan drawing and includes the flight down to the storey below.
- An element whose geometry cannot be processed is skipped and reported (`elements.skipped`); the storey is still computed.

## 6. Rooms derived from walls

The procedure applies in three cases:
- for areas without `IfcSpace`, on request of the user,
- automatically for storeys without spaces,
- automatically for storeys whose spaces mostly have no geometry – then only outside the existing spaces.

Steps:
1. The **boundary** is walls and windows.
2. The boundary is widened by half a door width (default 0.9 m). This closes the door gaps.
3. The free areas in between are the room cores.
4. Each core is widened by half a door width again and intersected with the boundary-free area, so the room reaches the walls.
5. Only areas inside the **building outline** count: the boundary morphologically closed with 1.5 m radius (gaps up to 3 m such as entrances are closed) with holes filled. Without this step, areas would appear in front of the facade.
6. Areas narrower than 1 m or smaller than 1.5 m² stay free (e.g. narrow corridors as wide as a door).

Derived rooms are named "Room 1", "Room 2", … and labelled with their number in braille. The floor plan is flagged as derived so that the interface can show it.

## 7. Abstraction: walls, windows, stairs

Module: `app/js/core/tactile-model.js`.

**Walls.**
1. The walls are united, simplified to 0.02 mm and converted to model millimetres.
2. **Minimum width**: parts that disappear in a morphological opening with half the minimum width (0.8 mm) as radius are too thin. They are thickened by 0.3 mm, in up to 4 passes. Remaining thin parts are reported (`walls.thin`).
3. Wall fragments under 2 mm² and holes under 1 mm² are removed.

**Windows.**
1. Window areas are closed (buffer +1.5 mm, then −1.5 mm), then the walls are subtracted.
2. Openings include the reveal and often protrude from the facade. Every window is therefore limited to the band between the adjacent wall ends, i.e. the convex hull of the wall pieces at the window.
3. Slivers narrower than 0.8 mm are removed.
4. A distance of 0.05 mm to the walls is kept so that the meshes stay clean.

**Stairs.**
- A tread area is a **step** when the short side of its smallest enclosing rectangle is below 4.5 mm (45 cm at 1:100). Wider areas are landings and stay flat.
- Only **flights** count: a step is kept when steps on at least two other heights lie within 3 mm. Single narrow areas are e.g. edges of bridges.
- Every step becomes a rib with 0.35 mm inset on each side.

## 8. Abstraction: tiles, guide paths, textures, braille

**Tiles.**
- A tile is the room area minus walls, windows and stairs (each plus a 0.8 mm gap) and minus the area already occupied.
- It is then opened morphologically (radius 1 mm) so that no spikes or bridges remain.
- Small rooms come first, so they take precedence where spaces overlap.
- Tiles under 20 mm² or narrower than 2 mm are removed.
- Tiles are numbered from the top left to the bottom right. These numbers appear in the legend and the exports.

**Guide paths.**
- They take precedence over the rooms they cross. Such a room loses the guide path area plus gap, unless the guide path covers most of it.
- A corridor with a guide path keeps only the rest as a smooth tile. Remainders narrower than 1 m are removed.
- Drawn guide paths consist of one strip per line segment, extended by half the width at bends.

**Textures** (texture height 0.8 mm):

| Texture | Construction |
|---|---|
| Dots | hexagonal grid with 4.5 mm pitch inside the tile shrunk by dot radius + 0.8 mm; dot diameter 2.5 mm |
| Diagonal grooves | strips 1.2 mm wide, 3.5 mm pitch, at 45°, intersected with the shrunk tile |
| Longitudinal grooves | per guide-path strip along its long direction (long side of the smallest enclosing rectangle); for corridors without strips along the whole tile |

A margin of 1.5 mm around braille stays free of texture.

**Braille.**
- The braille table comes from the profile: German Basisschrift or English UEB uncontracted (see [braille.md](braille.md)). Capital letters are written in lower case. Characters the table does not contain are reported, never replaced or dropped. <!-- lang-ok -->
- **Text**: the first word of the room name; if it does not fit, an abbreviation from the list (e.g. "Küche" → "kü"); otherwise the first 6 or 4 letters, leaving out forms with a letter the table cannot write; rooms without name (or without a writable form) get their tile number. <!-- lang-ok -->
- **Dimensions**: dot diameter, dot spacing and cell spacing come from the profile's preset (DIN 32976: 1.5, 2.5, 6.0 mm).
- In rooms with texture the app chooses the longest text that still leaves room for at least 6 texture elements, so a small bathroom stays recognisable as a bathroom.
- **Placement**:
  - The text block is placed as close as possible to the interior point of the tile, with 1.2 mm distance to the tile edge.
  - If it does not fit there, it is moved in 1.5 mm steps.
  - If the longest text does not fit at all, the next shorter one is tried. If none fits, the tile has no braille and a warning names it (`braille.too_small`).

**Plate, title, chamfer.**
- The plate encloses everything with a 4 mm margin. At the bottom it has a 12 mm strip for the title in braille.
- The chamfer at the top left is a triangle with 12 mm legs.

## 9. Print plates

Module: `app/js/core/tiling.js`. If the model does not fit the print bed, it is split into a **grid of plates**. Vertical cuts (axis x) form columns, horizontal cuts (axis y) form rows. Each plate is one column ∩ row.

**Puzzle joints** connect the plates at the cuts:
- Dimensions: neck 5 mm, head Ø 9 mm, depth 7 mm, with 0.3 mm clearance all around.
- A joint belongs to the plate it points away from.
- Two joints per cut, three on long cuts.
- Joints are placed only where there is no wall, tile or stair (with 1.2 mm distance).
- If the building fills the plate up to the edge, there are often no such places. Then joints may pass through tiles, but never through walls, stairs or braille. The tile gets a puzzle-shaped gap and the app warns (`plate.joint_through_tile`).
- They keep at least 7.5 mm distance to the cuts of the other axis.
- A cut with no or only one joint produces a warning: the plates must be glued there.

**Where to cut.** For every possible cut position in 1 mm steps the app computes a cost from what the line crosses:

| The line crosses … | Cost |
|---|---|
| braille (closer than 1.5 mm) or a stair | forbidden |
| a room tile | 1000 per mm |
| a corridor or guide-path tile, across | 5 per mm – it divides well across |
| a corridor or guide-path tile, lengthwise (pieces over 3 m) | 1000 per mm – the corridor would fall apart into strips |
| a wall lengthwise over more than 3 mm | 1000 per mm |
| a wall across | 2 |

**Optimisation.**
1. Dynamic programming over cut position and joint direction finds the **fewest** cuts with the **lowest** cost such that every piece including its joints fits the bed width. The joint direction matters because a joint only widens the plate it is attached to.
2. Each cut is then refined within ±1 mm in 0.25 mm steps.
3. This runs for both axes and both bed orientations; the orientation with fewer plates wins, on a tie the one with lower cost.

**Checks per plate:** size and fit on the bed, split tiles, tile slivers under 1.2 mm, cut braille dots, thin wall and stair fragments under 1 mm, disconnected plates, empty plates.

**Scale hint.** Above 4 plates the app estimates the number of plates and names the scale (in steps of 25) at which at most 4 plates and at which 1 plate would suffice (`scale.many_plates`).

## 10. Guide paths from a PDF

Guide paths are usually not part of the IFC model but of the office's drawings. The app can take them from a vector PDF of the same storey (modules `guide-paths-pdf.js` and `guide-paths.js`):

1. **Layers:** [PDF.js](https://mozilla.github.io/pdf.js/) reads the layers of the PDF (*optional content groups*). Layers whose name suggests guide paths are pre-selected; the user chooses freely.
2. **Rendering:** the page is rasterised twice at 5 cm per pixel at building scale:
   - with all layers – dark pixels are walls,
   - with only the selected layers – coloured pixels are guide paths.
3. **Registration** by **cross-correlation**:
   1. The storey's IFC walls are rasterised in four rotations (0/90/180/270°).
   2. For each rotation a **2D FFT** finds the shift at which PDF and IFC walls overlap most – first coarse at 10 cm, then fine within ±2 cells of 5 cm.
   3. The best position wins.
   4. If less than 30 % of the walls overlap, the import stops with a message: probably the storey or the scale is wrong.
4. **Strips:** the guide-path mask is decomposed into horizontal and vertical strips; per pixel the longer run wins. Strips are opened with 15 cm, remainders under 1 m² are removed.
5. The strips are converted to plan metres and treated like drawn guide paths; grooves run along each strip.

## 11. Meshes for printing

Module: `app/js/core/mesh.js`. Every area is extruded into a **closed prism**:
- Top and bottom faces are triangulated with [earcut](https://github.com/mapbox/earcut); the side walls come from the rings.
- Duplicate points are welded.
- Exactly collinear ring points are removed: earcut drops them from the caps, and if they stayed in the side walls, T-junctions would appear.
- At pinch points two parts of a polygon touch in a single point. There the app opens the polygon by 0.005 mm so that every edge has exactly two triangles.

Dots and braille dots are cylinders.

Each printable part is a mesh of several closed shells that the slicer merges:
- "Plate and walls": plate, walls, low walls, stair ribs, title braille
- one per tile: tile, texture, braille

A test checks that every edge occurs exactly twice in opposite directions. Then the meshes are watertight and correctly oriented.

## 12. Robustness of the geometry

IFC models often contain nearly coincident edges, tiny overlaps and invalid solids. The app reacts in stages (`geometry.js`):
- Invalid areas are repaired.
- If a polygon operation fails, the app tries in turn:
  1. reduced precision (1e-6 to 1e-3)
  2. a tiny buffer
  3. part by part
- Cut lines lying exactly on a polygon edge are moved by 0.01 mm for the cost calculation.
- If a single element cannot be cut, it is skipped and reported; the storey is still computed.

## Known limitations

These are inherited from the predecessor implementation and are kept unchanged until they are fixed in their own change (the golden test guarantees identical behaviour until then):

| Limitation | Effect | Possible fix |
|---|---|---|
| Orientation uses all horizontal mesh edges, including triangle diagonals | Very thin wall layers (a few cm, e.g. split complex elements) can bias the detected rotation by up to about 0.1° | ignore edges that are not boundary edges of the wall footprint |
| Braille cut check tests whether a plate contains the dot centre | A cut exactly through a dot centre is not reported, because the 0.3 mm gap leaves the centre outside both plates | test the dot circle against the cut line instead |
| German Basisschrift without letter sign after numbers <!-- lang-ok --> | A label like "2a" is written without dots 6 between number and letter and reads as "21" | add `letterIndicator` to the table `de-basic` and update the golden files |
| Dormers, sloped roofs | The section at 1.10 m shows sloped roofs as walls where they cross the plane | adjust the section height |
| Open-plan layouts | Rooms derived from walls merge areas without separating walls | add areas by hand |
