# ifc-import Specification

## Purpose

Defines how IFC files are read: supported schemas, spatial structure, units and storey elevations, element classification, design variants and the handling of faulty elements.

## Requirements

### Requirement: Supported input
The system SHALL read IFC files in STEP format with schema IFC2x3 or IFC4 (including IFC4 ADD2 TC1) from local disk. Files in other schemas or formats SHALL be rejected with a message naming the detected schema.

#### Scenario: IFC4 file
- **WHEN** a valid IFC4 file is opened
- **THEN** the system reports file name, size, schema, length unit, element count and the list of storeys with their space counts

#### Scenario: Unsupported file
- **WHEN** a file that is not IFC STEP (for example `.ifczip` or IFC4x3) is opened
- **THEN** the system shows an error naming the detected format and does not continue

### Requirement: Spatial structure
The system SHALL read storeys (`IfcBuildingStorey`) with their placement, spaces (`IfcSpace`) with `Name` and `LongName`, all building elements with IFC class and presentation layer, and the relations `IfcRelContainedInSpatialStructure`, `IfcRelAggregates` and `IfcRelFillsElement`.

#### Scenario: Space name selection
- **WHEN** a space has `Name` = "101" and `LongName` = "Kitchen"
- **THEN** the room name is "Kitchen" (the field containing letters is used, `LongName` preferred)

#### Scenario: Element contained in a space
- **WHEN** an element is contained in a space rather than in a storey
- **THEN** it belongs to the storey of that space

#### Scenario: Space without storey
- **WHEN** a space is not assigned to any storey
- **THEN** it is assigned to the highest storey whose elevation is at most 0.5 m above the space's floor

### Requirement: Units and placement
The system SHALL determine the length unit from `IfcUnitAssignment` (SI unit with prefix or conversion-based unit) and apply it to placements. Storey elevation SHALL be taken from the placement chain, not from the `Elevation` attribute. If the placement deviates by more than 1 m from the most frequent bottom edge of the storey's own walls, that bottom edge SHALL be used and a warning issued. Coordinates SHALL be shifted so that the model centre is the origin.

#### Scenario: Millimetre model
- **WHEN** a model uses `.MILLI.` `.METRE.` as length unit
- **THEN** storey elevations and geometry are reported in metres and match the same model exported in metres within 1 mm

#### Scenario: All storeys exported at z = 0
- **WHEN** every storey placement is 0 but walls of upper storeys start at 3 m and 6 m
- **THEN** the wall bottom edges are used as elevations and a warning per affected storey is shown

### Requirement: Element classification
Each element SHALL be assigned one category: wall, window, door, stair, or ignored. Rules SHALL apply in this order: (1) IFC class, (2) the active layer rule set (code patterns in layer names), (3) inheritance from the aggregating parent for generic part classes (`IfcBuildingElementPart`, `IfcMember`, `IfcPlate`, `IfcBuildingElementProxy`, `IfcElementAssembly`), (4) keywords in the layer name. Elements matching no rule SHALL be ignored.

#### Scenario: Class decides
- **WHEN** an element is an `IfcWallStandardCase` on a layer named "Furniture"
- **THEN** it is classified as wall

#### Scenario: Wall layers split into parts
- **WHEN** a wall is exported as `IfcBuildingElementPart` children aggregated under an `IfcWall`
- **THEN** every part is classified as wall

#### Scenario: Curtain wall members
- **WHEN** `IfcMember` and `IfcPlate` elements are aggregated under an `IfcCurtainWall`
- **THEN** they are classified as window

### Requirement: Design variants
Where an element carries a variant status property (as exported by Archicad), the system SHALL expose the list of variants and allow including or excluding each one.

#### Scenario: Two variants
- **WHEN** a model contains elements with variant status "Main model" and "Option B"
- **THEN** both variants are listed and excluding "Option B" removes its elements from the section

### Requirement: Faulty elements do not abort
An element whose geometry cannot be read or processed SHALL be skipped and reported with its IFC id and class; processing of the storey SHALL continue.

#### Scenario: Broken element
- **WHEN** one element of a storey has invalid geometry
- **THEN** the storey is processed and a warning lists the skipped element
