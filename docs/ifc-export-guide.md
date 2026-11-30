# Exporting a good IFC file

This document is for architects and BIM users who export the model the app reads. It lists what the app needs from an IFC file, how to check it, and notes for common tools. How the app interprets the file is described in [methods.md](methods.md).

> **Status.** The requirements below follow from how the app reads IFC files and were checked with the public test models ([tested-models.md](tested-models.md)). The tool notes are general; option names differ between versions and languages of the tools. Please report corrections for your tool in an issue.

## What the app needs

| Needed | Why | If missing |
|---|---|---|
| IFC2x3 or IFC4, with geometry | the floor plan is a section through the 3D geometry | nothing to show |
| `IfcBuildingStorey` per floor, elements assigned to their storey | one tactile model per storey | the storey is missing in step 2 |
| `IfcSpace` per room, **with 3D geometry**, with a name | one tile per room, braille from the name | rooms are derived from walls (step 4) and numbered |
| Walls as `IfcWall`, windows as `IfcWindow`, doors as `IfcDoor`, stairs as `IfcStair`/`IfcStairFlight` | the category decides the representation | proxies need rule sets (see below) |
| A length unit | dimensions | metres are assumed (`model.unit_assumed_metre`) |

Not needed: furniture, building services, annotations, property sets, materials, colours. Leaving them out makes the file smaller and faster.

## Spaces

Rooms are the most important part of a tactile floor plan. Make sure that:

- every room is a space (`IfcSpace`) on its storey, with a **3D body** (not only a 2D boundary);
- the space has a **name** (`LongName` or `Name`); "Kitchen" or "Küche" is better than "R1.04" – the app writes the name in braille and recognises the room type from it. If names are numbers and the long name holds the text, the app takes the field with letters; <!-- lang-ok -->
- spaces are bounded by the walls (no overlaps across walls); small overlaps are tolerated;
- shafts and voids are spaces too, named so that they are recognised ("Shaft", "Void") – or untick them in step 4.

## Elements the IFC class does not decide

Some tools export walls, slabs or stairs as `IfcBuildingElementProxy` or as parts. The app then needs another hint:

- **Aggregation**: parts of a wall (layers of a composite wall exported as `IfcBuildingElementPart`) or of a curtain wall (`IfcMember`, `IfcPlate`) inherit the category of their aggregating element. Keep the aggregation in the export.
- **Classification references** (`IfcRelAssociatesClassification`, e.g. NL-SfB, Uniclass, OmniClass): recognised with a matching rule set.
- **Layer names** with codes (DIN 276 "331", NL-SfB "2110") or words ("Wall", "Wand"): recognised with the rule sets of the profile. <!-- lang-ok -->

Step 1 shows which elements were recognised and lists the layers of proxies that were not; [profiles.md](profiles.md#classification-rules) explains how to add a rule set for your office's layer standard.

## Checking the file

- Open it in a free IFC viewer and look at one storey from above: are walls, windows, doors, stairs and spaces there?
- Load it into the app: step 1 shows schema, unit, number of elements and storeys, and the classification report; step 2 shows the number of spaces per storey.
- Messages in step 1 name problems such as spaces without geometry or storeys whose elevation was taken from the walls ([troubleshooting.md](troubleshooting.md#messages-of-the-app)).

## Notes for common tools

**Archicad.** Zones become `IfcSpace`: place a zone in every room and give it a name. Export with a translator that includes zones and their geometry. Composite walls exported as parts ("split composite elements into parts" or similar) are handled through aggregation. Layer names of the office standard are exported as presentation layers – with DIN 276 codes they are recognised by the "Germany" profile. Design options (renovation filters, variants) appear in step 3 and can be switched off.

**Revit.** Rooms become `IfcSpace`. Make sure rooms are placed and bounded, and that the export includes rooms with their geometry (in the IFC export setup the option for exporting rooms; for view-based exports also the option for rooms in 3D views). Export walls and columns per level if they span several levels, so that each storey has its walls.

**Vectorworks.** Use Space objects for rooms; they are exported as `IfcSpace`. Assign walls and slabs to stories (layers linked to stories), so that elements land on the right `IfcBuildingStorey`.

**Allplan.** Rooms become `IfcSpace`; export with rooms and with the building structure (storeys).

**BlenderBIM / Bonsai.** The model is native IFC: create spaces as `IfcSpace` with a body representation and assign them to the storey.

**FreeCAD (BIM workbench).** Create Space objects for rooms and put walls and spaces into Level (storey) objects before exporting.

## Privacy

The app processes the file on your computer and never uploads it. When you report a problem, do not attach a client's model to a public issue; describe the problem, or reproduce it with a simplified or public model.
