# plate-tiling Specification

## Purpose

Defines how a model larger than the print bed is split into plates joined by puzzle joints: the grid of cuts, joint placement, the automatic cut proposal, per-plate checks and the scale hint.

## Requirements

### Requirement: Grid of plates
When the model exceeds the usable print bed, the system SHALL split it into a grid: vertical cuts form columns, horizontal cuts form rows, each plate is one column ∩ row. Users SHALL be able to add, move and remove cuts manually.

#### Scenario: Wide storey
- **WHEN** a 620 × 225 mm model is tiled for a 325 × 320 mm bed
- **THEN** the proposal has vertical cuts only and every plate fits the bed

### Requirement: Puzzle joints
Plates SHALL be joined by puzzle joints (neck 5 mm, head Ø 9 mm, depth 7 mm, clearance 0.3 mm), two per cut, three on long cuts, placed where there is no wall, tile or stair (1.2 mm clearance) and at least 7.5 mm from cuts of the other axis.

#### Scenario: Cut through a courtyard
- **WHEN** a cut crosses an empty courtyard area of the base plate
- **THEN** both joints are placed in the courtyard area

### Requirement: Joints through tiles as fallback
If no free place exists, joints SHALL pass through tiles (never through walls, stairs or braille), the tile SHALL get a matching gap, and a warning SHALL name the tiles. A cut with fewer than two joints SHALL produce a warning that the plates must be glued.

#### Scenario: Building fills the plate
- **WHEN** a cut crosses only rooms
- **THEN** joints pass through tiles and a warning names the affected tiles

### Requirement: Automatic cut proposal
The system SHALL propose cuts by minimising first the number of plates, then a cost along the cut line (forbidden: braille within 1.5 mm, stairs; 1000/mm through a room tile or along a wall; 5/mm across a corridor or guide-path tile; 2 per wall crossing), considering joint direction, refining positions by ±1 mm in 0.25 mm steps, and evaluating both bed orientations.

#### Scenario: Cut avoids braille
- **WHEN** a candidate cut line passes within 1.5 mm of a braille label
- **THEN** that line is never chosen

#### Scenario: Corridor preferred
- **WHEN** a cut can pass either across a corridor or through a living room
- **THEN** it passes across the corridor

### Requirement: Per-plate checks
For each plate the system SHALL report size and fit on the bed, split tiles, tile slivers under 1.2 mm, cut braille dots, wall and stair fragments under 1 mm, and disconnected parts.

#### Scenario: Manual cut through braille
- **WHEN** the user moves a cut so that it crosses braille dots of a label
- **THEN** the plate list shows a warning "braille cut" for the plates that contain the centres of the cut dots

### Requirement: Scale hint
When more than 4 plates are needed, the system SHALL estimate and suggest the scale (in steps of 25) at which at most 4 plates, and at which 1 plate, would suffice.

#### Scenario: Large building
- **WHEN** a storey needs 6 plates at 1:100
- **THEN** a hint suggests a scale such as 1:125 for 4 plates and 1:225 for one plate
