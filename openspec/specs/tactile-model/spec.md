# tactile-model Specification

## Purpose

Defines the abstraction of a floor plan into a printable tactile model: scale, walls with minimum width, windows, stair ribs, room tiles, textures by room type, braille labels, base plate, title and orientation chamfer.

## Requirements

### Requirement: Scale and units
The tactile model SHALL be computed in model millimetres at a user-selected scale (default 1:100), x to the right, y up, origin at the lower left of the base plate. All dimensions in this spec are model millimetres and are defaults that the user can change.

#### Scenario: Scale change
- **WHEN** the scale changes from 1:100 to 1:200
- **THEN** plan dimensions halve while heights, braille and texture dimensions stay the same

### Requirement: Walls and minimum width
Walls SHALL be raised 4.0 mm above the base plate. Wall parts thinner than the minimum width (default 1.6 mm) SHALL be thickened in steps of 0.3 mm (at most 4 passes). Wall fragments under 2 mm² and holes under 1 mm² SHALL be removed. Doors SHALL appear as gaps.

#### Scenario: Thin interior wall
- **WHEN** a 10 cm wall is scaled at 1:100 (1.0 mm)
- **THEN** it is printed at least 1.6 mm wide and a warning lists thickened walls

### Requirement: Windows and low walls
Windows and low walls SHALL be raised 2.0 mm, limited to the band between adjacent wall ends, keep a 0.05 mm distance to walls, and drop slivers narrower than 0.8 mm.

#### Scenario: Window in an exterior wall
- **WHEN** a window sits between two wall ends
- **THEN** a 2.0 mm high bar fills the gap between the wall ends and does not protrude beyond the facade

### Requirement: Stairs
A tread whose smallest enclosing rectangle is narrower than 4.5 mm (45 cm at 1:100) SHALL become a rib 1.2 mm high with 0.35 mm inset per side, if treads on at least two further heights lie within 3 mm (a flight). Wider treads are landings and SHALL stay flat.

#### Scenario: Straight flight with landing
- **WHEN** a stair has 8 steps, a landing and 8 steps
- **THEN** the model shows 16 ribs and a flat landing

### Requirement: Room tiles
Each room SHALL become a separate tile 0.6 mm high: room area minus walls, windows and stairs (each plus a 0.8 mm gap) and minus already occupied area, opened with radius 1 mm. Smaller rooms SHALL be placed first. Tiles under 20 mm² or narrower than 2 mm SHALL be dropped and reported. Tiles SHALL be numbered from top left to bottom right.

#### Scenario: Two overlapping spaces
- **WHEN** a small bathroom space overlaps a large apartment zone
- **THEN** the bathroom tile is complete and the apartment tile excludes the bathroom

### Requirement: Textures by room type
Each tile SHALL get the texture of its room type (from the room name via the active room-type rules): dots (Ø 2.5 mm, hexagonal grid 4.5 mm), diagonal grooves (1.2 mm wide, 3.5 mm pitch, 45°), longitudinal grooves (along the walking direction) or smooth; texture height 0.8 mm. No texture SHALL resemble braille. A 1.5 mm texture-free margin SHALL surround braille.

#### Scenario: Bathroom
- **WHEN** a room is named "Bathroom 2"
- **THEN** its tile has the dots texture

#### Scenario: Unknown name
- **WHEN** a room name matches no rule
- **THEN** the tile is smooth and of type living

### Requirement: Braille label placement
Each tile SHALL carry a braille label (dot height 0.7 mm, dot dimensions from the active braille preset) placed as close as possible to the tile's interior point with 1.2 mm distance to its edge, shifted in 1.5 mm steps if needed. Rooms without name SHALL be labelled with their tile number.

#### Scenario: Unnamed room
- **WHEN** a space has no name and becomes tile 14
- **THEN** its label is the number 14 in braille

### Requirement: Braille abbreviation fallback
If the label does not fit, the next shorter abbreviation SHALL be tried; in textured rooms the longest abbreviation that leaves room for at least 6 texture elements SHALL be chosen. If nothing fits, the tile SHALL have no braille and a warning SHALL name it.

#### Scenario: Small bathroom
- **WHEN** a bathroom tile is too small for "bath" with dots around it
- **THEN** the abbreviation "b" is used

### Requirement: Unrepresentable labels
Text that the active braille table cannot represent SHALL be reported, not replaced or approximated.

#### Scenario: Unrepresentable character
- **WHEN** a user enters a label containing a character missing in the braille table
- **THEN** the label is marked "cannot be represented" and is not printed

### Requirement: Base plate, title and orientation
The base plate SHALL enclose the model with a 4 mm margin, be 2.0 mm thick and have a 12 mm title strip at the bottom carrying the braille title. A 12 mm chamfer at the top left corner SHALL mark orientation.

#### Scenario: Title set
- **WHEN** the title "level 2" is entered
- **THEN** it appears in braille centred on the title strip

### Requirement: Omit, do not shrink
Elements too small to be felt or printed SHALL be omitted and reported, never scaled down below their minimum dimensions.

#### Scenario: Tiny storage room
- **WHEN** a room tile would be 1.5 mm wide
- **THEN** it is omitted and listed in the warnings
