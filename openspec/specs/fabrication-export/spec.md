# fabrication-export Specification

## Purpose

Defines the outputs for printing: watertight meshes, the part structure, 3MF, STL and the legend.

## Requirements

### Requirement: Watertight meshes
Every printable part SHALL consist of closed, consistently oriented shells: every edge used exactly twice in opposite directions, no duplicate vertices, no collinear ring points left in side walls, pinch points opened by 0.005 mm. Dots and braille dots SHALL be cylinders.

#### Scenario: Mesh check on all fixtures
- **WHEN** the mesh check runs on every storey of the synthetic and public fixtures
- **THEN** every part passes the edge test

### Requirement: Part structure
Each plate SHALL consist of one part "plate and walls" (base plate, walls, low walls, stair ribs, title braille) and one part per tile (tile, texture, braille). Part names SHALL be human-readable in the UI language and include tile number and room name.

#### Scenario: Part count
- **WHEN** a plate contains 12 tiles
- **THEN** its export contains 13 parts

### Requirement: 3MF export
The system SHALL export 3MF per plate and for the whole model, as one object with one component per part and a colour per part (`basematerials`), so that Bambu Studio, OrcaSlicer and PrusaSlicer load it as one object with assignable parts.

#### Scenario: Slicer import
- **WHEN** an exported 3MF is opened in a supported slicer
- **THEN** it appears as a single object whose parts can each be assigned a filament

### Requirement: STL export
The system SHALL export one binary STL per part, collected in a ZIP file per plate or for the whole model.

#### Scenario: STL bundle
- **WHEN** STL export is chosen for a plate with 5 tiles
- **THEN** a ZIP with 6 binary STL files named after their parts is downloaded

### Requirement: Legend
The system SHALL export a legend as plain text and HTML: title, scale, every braille text with tile number, room name and area, explanation of textures and colours, and the braille review notice.

#### Scenario: Legend content
- **WHEN** the legend is exported
- **THEN** it lists every tile that has braille, in tile-number order
